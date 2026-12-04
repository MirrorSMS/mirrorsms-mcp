"""DataUpdateCoordinator for MirrorSMS.

Quota-friendly polling: every interval we read /api/v1/devices, which does not
count against the plan's daily read quota. /api/v1/messages (metered) is only
read when the devices' total message_count changed, plus once at startup to
seed the cursor. Messages newer than the cursor fire `mirrorsms_sms_received`;
nothing that already existed at startup is replayed.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timedelta
import logging
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ConfigEntryAuthFailed
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed
from homeassistant.util import dt as dt_util

from .api import (
    MirrorSmsAuthError,
    MirrorSmsClient,
    MirrorSmsError,
    MirrorSmsRateLimitError,
)
from .const import DOMAIN, EVENT_SMS_RECEIVED, MESSAGE_FIELDS, PAGE_LIMIT, SEED_LIMIT

_LOGGER = logging.getLogger(__name__)

type MirrorSmsConfigEntry = ConfigEntry[MirrorSmsCoordinator]


@dataclass
class MirrorSmsData:
    """Snapshot exposed to entities."""

    devices: dict[int, dict[str, Any]] = field(default_factory=dict)
    latest_message: dict[str, Any] | None = None
    latest_code_message: dict[str, Any] | None = None
    latest_message_id: int | None = None
    quota_notice: str | None = None
    messages_paused_until: datetime | None = None


def message_event_data(message: dict[str, Any]) -> dict[str, Any]:
    """Event payload: the API's Message object, nothing else."""
    return {key: message.get(key) for key in MESSAGE_FIELDS}


class MirrorSmsCoordinator(DataUpdateCoordinator[MirrorSmsData]):
    """Polls MirrorSMS and fires an event per new SMS."""

    config_entry: MirrorSmsConfigEntry

    def __init__(
        self,
        hass: HomeAssistant,
        entry: MirrorSmsConfigEntry,
        client: MirrorSmsClient,
        scan_interval: int,
    ) -> None:
        """Initialize."""
        super().__init__(
            hass,
            _LOGGER,
            config_entry=entry,
            name=DOMAIN,
            update_interval=timedelta(seconds=scan_interval),
        )
        self.client = client
        # Highest message id already handled; None until the first successful read.
        self._cursor: int | None = None
        # sum(message_count) over devices at the last successful messages read.
        self._seen_count: int | None = None
        self._paused_until: datetime | None = None
        self._state = MirrorSmsData()

    async def _async_update_data(self) -> MirrorSmsData:
        try:
            devices = await self.client.async_get_devices()
        except MirrorSmsAuthError as err:
            raise ConfigEntryAuthFailed(str(err)) from err
        except MirrorSmsError as err:
            raise UpdateFailed(str(err)) from err

        state = self._state
        state.devices = {
            int(d["id"]): d for d in devices if isinstance(d, dict) and "id" in d
        }
        total = sum(int(d.get("message_count") or 0) for d in state.devices.values())

        now = dt_util.utcnow()
        if self._paused_until and now < self._paused_until:
            return self._snapshot()
        self._paused_until = None
        state.messages_paused_until = None

        if self._cursor is not None and total == self._seen_count:
            return self._snapshot()  # nothing new arrived, save a metered read

        try:
            if self._cursor is None:
                await self._seed()
            else:
                await self._read_new()
        except MirrorSmsAuthError as err:
            raise ConfigEntryAuthFailed(str(err)) from err
        except MirrorSmsRateLimitError as err:
            wait = err.retry_after or (3600 if err.daily_limit else 60)
            self._paused_until = now + timedelta(seconds=wait)
            state.messages_paused_until = self._paused_until
            state.quota_notice = str(err)
            _LOGGER.warning(
                "MirrorSMS message reads paused until %s: %s",
                self._paused_until.isoformat(),
                err,
            )
            return self._snapshot()
        except MirrorSmsError as err:
            raise UpdateFailed(str(err)) from err

        self._seen_count = total
        return self._snapshot()

    def _snapshot(self) -> MirrorSmsData:
        s = self._state
        return MirrorSmsData(
            devices=dict(s.devices),
            latest_message=s.latest_message,
            latest_code_message=s.latest_code_message,
            latest_message_id=s.latest_message_id,
            quota_notice=s.quota_notice,
            messages_paused_until=s.messages_paused_until,
        )

    async def _seed(self) -> None:
        """First read: remember where we are, fire nothing."""
        data = await self.client.async_get_messages(limit=SEED_LIMIT)
        messages = [m for m in data["messages"] if isinstance(m, dict)]
        state = self._state
        state.quota_notice = data.get("quota_notice")
        state.latest_message_id = _as_int(data.get("latest_message_id"))
        ids = [_as_int(m.get("message_id")) or 0 for m in messages]
        # Cursor = newest id we were shown. Not latest_message_id: a message that
        # lands between the server's two queries would otherwise be skipped.
        # Locked (over-quota) messages above the cursor are never returned anyway.
        self._cursor = max([0, *ids])
        if messages:
            state.latest_message = messages[0]
        state.latest_code_message = next((m for m in messages if m.get("code")), None)

    async def _read_new(self) -> None:
        """Read messages after the cursor and fire one event per message."""
        data = await self.client.async_get_messages(
            limit=PAGE_LIMIT, after_id=self._cursor
        )
        messages = [m for m in data["messages"] if isinstance(m, dict)]
        state = self._state
        state.quota_notice = data.get("quota_notice")
        state.latest_message_id = _as_int(data.get("latest_message_id"))
        if len(messages) >= PAGE_LIMIT:
            _LOGGER.warning(
                "More than %s new SMS since the last poll; older ones were skipped",
                PAGE_LIMIT,
            )
        new = sorted(
            (
                m
                for m in messages
                if (_as_int(m.get("message_id")) or 0) > (self._cursor or 0)
            ),
            key=lambda m: _as_int(m.get("message_id")) or 0,
        )
        for message in new:  # oldest first
            self.hass.bus.async_fire(EVENT_SMS_RECEIVED, message_event_data(message))
            state.latest_message = message
            if message.get("code"):
                state.latest_code_message = message
        ids = [_as_int(m.get("message_id")) or 0 for m in new]
        self._cursor = max([self._cursor or 0, *ids])


def _as_int(value: Any) -> int | None:
    try:
        return int(value) if value is not None else None
    except (TypeError, ValueError):
        return None
