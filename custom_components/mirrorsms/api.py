"""Minimal async client for the MirrorSMS read-only REST API."""

from __future__ import annotations

from typing import Any

import aiohttp

from .const import DEFAULT_BASE_URL

REQUEST_TIMEOUT = 20


class MirrorSmsError(Exception):
    """Base error for the MirrorSMS API."""


class MirrorSmsConnectionError(MirrorSmsError):
    """The server could not be reached or answered with something unexpected."""


class MirrorSmsAuthError(MirrorSmsError):
    """The API key is missing, invalid or was deleted (HTTP 401/403)."""


class MirrorSmsRateLimitError(MirrorSmsError):
    """HTTP 429: per-minute rate limit or the plan's daily read quota is used up."""

    def __init__(self, message: str, code: str | None, retry_after: int | None) -> None:
        """Store the error code and the Retry-After value in seconds."""
        super().__init__(message)
        self.code = code
        self.retry_after = retry_after

    @property
    def daily_limit(self) -> bool:
        """True when the plan's daily quota (not the per-minute limit) is used up."""
        return self.code == "daily_limit_reached"


def normalize_base_url(base_url: str | None) -> str:
    """Strip whitespace and trailing slashes; fall back to the default."""
    url = (base_url or "").strip().rstrip("/")
    return url or DEFAULT_BASE_URL


class MirrorSmsClient:
    """Talks to https://mirrorsms.com/api/v1 with a Bearer API key (sfk_...)."""

    def __init__(
        self, session: aiohttp.ClientSession, api_key: str, base_url: str | None = None
    ) -> None:
        """Initialize the client."""
        self._session = session
        self._api_key = api_key.strip()
        self._base_url = normalize_base_url(base_url)

    async def _get(
        self, path: str, params: dict[str, Any] | None = None
    ) -> dict[str, Any]:
        query = {k: str(v) for k, v in (params or {}).items() if v is not None}
        try:
            async with self._session.get(
                f"{self._base_url}{path}",
                params=query,
                headers={
                    "Authorization": f"Bearer {self._api_key}",
                    "Accept": "application/json",
                },
                timeout=aiohttp.ClientTimeout(total=REQUEST_TIMEOUT),
            ) as resp:
                try:
                    data = await resp.json(content_type=None)
                except (ValueError, aiohttp.ContentTypeError):
                    data = None
                message = _error_message(data) or f"HTTP {resp.status}"
                if resp.status in (401, 403):
                    raise MirrorSmsAuthError(message)
                if resp.status == 429:
                    raise MirrorSmsRateLimitError(
                        message,
                        _error_code(data),
                        _int_or_none(resp.headers.get("Retry-After")),
                    )
                if resp.status >= 400 or not isinstance(data, dict):
                    raise MirrorSmsConnectionError(message)
                return data
        except (TimeoutError, aiohttp.ClientError) as err:
            raise MirrorSmsConnectionError(
                f"Error talking to {self._base_url}: {err!r}"
            ) from err

    async def async_get_devices(self) -> list[dict[str, Any]]:
        """GET /api/v1/devices (does not count against the daily read quota)."""
        data = await self._get("/api/v1/devices")
        devices = data.get("devices")
        if not isinstance(devices, list):
            raise MirrorSmsConnectionError("Unexpected response from /api/v1/devices")
        return devices

    async def async_get_messages(
        self, *, limit: int = 20, after_id: int | None = None
    ) -> dict[str, Any]:
        """GET /api/v1/messages, newest first. Returns the raw response dict."""
        data = await self._get(
            "/api/v1/messages", {"limit": limit, "after_id": after_id}
        )
        if not isinstance(data.get("messages"), list):
            raise MirrorSmsConnectionError("Unexpected response from /api/v1/messages")
        return data


def _error_message(data: Any) -> str | None:
    if not isinstance(data, dict):
        return None
    err = data.get("error")
    if isinstance(err, dict):
        return err.get("message") or err.get("code")
    return data.get("message") or (err if isinstance(err, str) else None)


def _error_code(data: Any) -> str | None:
    if not isinstance(data, dict):
        return None
    err = data.get("error")
    if isinstance(err, dict):
        return err.get("code")
    return err if isinstance(err, str) else None


def _int_or_none(value: str | None) -> int | None:
    try:
        return int(value) if value is not None else None
    except ValueError:
        return None
