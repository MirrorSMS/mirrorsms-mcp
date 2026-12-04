"""Diagnostics for MirrorSMS. The API key and SMS contents are redacted."""

from __future__ import annotations

from dataclasses import asdict
from typing import Any

from homeassistant.components.diagnostics import async_redact_data
from homeassistant.const import CONF_API_KEY
from homeassistant.core import HomeAssistant

from .coordinator import MirrorSmsConfigEntry

TO_REDACT = {CONF_API_KEY, "body", "code", "sender", "sim"}


async def async_get_config_entry_diagnostics(
    hass: HomeAssistant, entry: MirrorSmsConfigEntry
) -> dict[str, Any]:
    """Return diagnostics for a config entry."""
    coordinator = entry.runtime_data
    data = asdict(coordinator.data) if coordinator.data else None
    if data and data.get("messages_paused_until"):
        data["messages_paused_until"] = data["messages_paused_until"].isoformat()
    return {
        "entry": {
            "data": async_redact_data(dict(entry.data), TO_REDACT),
            "options": dict(entry.options),
        },
        "last_update_success": coordinator.last_update_success,
        "data": async_redact_data(data, TO_REDACT) if data else None,
    }
