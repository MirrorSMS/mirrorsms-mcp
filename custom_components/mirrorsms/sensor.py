"""Sensors for MirrorSMS."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from homeassistant.components.sensor import (
    SensorDeviceClass,
    SensorEntity,
    SensorStateClass,
)
from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.device_registry import DeviceEntryType, DeviceInfo
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity
from homeassistant.util import dt as dt_util

from .const import DOMAIN, MESSAGE_FIELDS
from .coordinator import MirrorSmsConfigEntry, MirrorSmsCoordinator

PARALLEL_UPDATES = 0
MAX_STATE_LENGTH = 255


async def async_setup_entry(
    hass: HomeAssistant,
    entry: MirrorSmsConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Set up sensors; phones added later get their sensors automatically."""
    coordinator = entry.runtime_data
    async_add_entities([LatestSmsSensor(coordinator), LatestCodeSensor(coordinator)])

    known: set[int] = set()

    @callback
    def _add_new_devices() -> None:
        new_ids = set(coordinator.data.devices) - known
        if not new_ids:
            return
        known.update(new_ids)
        entities: list[SensorEntity] = []
        for device_id in sorted(new_ids):
            entities.append(DeviceLastSeenSensor(coordinator, device_id))
            entities.append(DeviceMessageCountSensor(coordinator, device_id))
        async_add_entities(entities)

    _add_new_devices()
    entry.async_on_unload(coordinator.async_add_listener(_add_new_devices))


def _parse_time(value: Any) -> datetime | None:
    return dt_util.parse_datetime(value) if isinstance(value, str) else None


class MirrorSmsAccountEntity(CoordinatorEntity[MirrorSmsCoordinator]):
    """Entity on the account-level (service) device."""

    _attr_has_entity_name = True

    def __init__(self, coordinator: MirrorSmsCoordinator, key: str) -> None:
        """Initialize."""
        super().__init__(coordinator)
        entry_id = coordinator.config_entry.entry_id
        self._attr_translation_key = key
        self._attr_unique_id = f"{entry_id}_{key}"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, entry_id)},
            name="MirrorSMS",
            manufacturer="MirrorSMS",
            entry_type=DeviceEntryType.SERVICE,
            configuration_url="https://mirrorsms.com/app",
        )


class LatestSmsSensor(MirrorSmsAccountEntity, SensorEntity):
    """The newest SMS. State = sender (or the start of the text)."""

    # The full text stays on the live state but is not written to history.
    _unrecorded_attributes = frozenset({"body"})

    def __init__(self, coordinator: MirrorSmsCoordinator) -> None:
        """Initialize."""
        super().__init__(coordinator, "latest_sms")

    @property
    def native_value(self) -> str | None:
        """Return the sender, or the truncated body if there is no sender."""
        msg = self.coordinator.data.latest_message
        if not msg:
            return None
        value = msg.get("sender") or msg.get("body") or ""
        return str(value)[:MAX_STATE_LENGTH] or None

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        """Return the whole message."""
        msg = self.coordinator.data.latest_message or {}
        return {key: msg.get(key) for key in MESSAGE_FIELDS}


class LatestCodeSensor(MirrorSmsAccountEntity, SensorEntity):
    """The newest verification code found in an SMS."""

    def __init__(self, coordinator: MirrorSmsCoordinator) -> None:
        """Initialize."""
        super().__init__(coordinator, "latest_code")

    @property
    def native_value(self) -> str | None:
        """Return the code."""
        msg = self.coordinator.data.latest_code_message
        return str(msg["code"]) if msg and msg.get("code") else None

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        """Return where the code came from."""
        msg = self.coordinator.data.latest_code_message or {}
        return {
            key: msg.get(key)
            for key in ("sender", "received_at", "device", "message_id")
        }


class MirrorSmsPhoneEntity(CoordinatorEntity[MirrorSmsCoordinator]):
    """Entity on a phone (one HA device per MirrorSMS device)."""

    _attr_has_entity_name = True

    def __init__(
        self, coordinator: MirrorSmsCoordinator, device_id: int, key: str
    ) -> None:
        """Initialize."""
        super().__init__(coordinator)
        self._device_id = device_id
        entry_id = coordinator.config_entry.entry_id
        device = coordinator.data.devices.get(device_id, {})
        self._attr_translation_key = key
        self._attr_unique_id = f"{entry_id}_device_{device_id}_{key}"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, f"{entry_id}_device_{device_id}")},
            name=device.get("name") or f"Phone {device_id}",
            manufacturer="MirrorSMS",
            model={"ios": "iPhone", "android": "Android"}.get(
                str(device.get("platform")).lower(), device.get("platform")
            ),
            via_device=(DOMAIN, entry_id),
        )

    @property
    def _device(self) -> dict[str, Any] | None:
        return self.coordinator.data.devices.get(self._device_id)

    @property
    def available(self) -> bool:
        """Unavailable once the phone is removed from the account."""
        return super().available and self._device is not None


class DeviceLastSeenSensor(MirrorSmsPhoneEntity, SensorEntity):
    """When the phone last forwarded an SMS."""

    _attr_device_class = SensorDeviceClass.TIMESTAMP

    def __init__(self, coordinator: MirrorSmsCoordinator, device_id: int) -> None:
        """Initialize."""
        super().__init__(coordinator, device_id, "last_seen")

    @property
    def native_value(self) -> datetime | None:
        """Return last_seen_at."""
        return _parse_time((self._device or {}).get("last_seen_at"))


class DeviceMessageCountSensor(MirrorSmsPhoneEntity, SensorEntity):
    """How many SMS this phone has forwarded."""

    _attr_entity_category = EntityCategory.DIAGNOSTIC
    _attr_state_class = SensorStateClass.TOTAL_INCREASING

    def __init__(self, coordinator: MirrorSmsCoordinator, device_id: int) -> None:
        """Initialize."""
        super().__init__(coordinator, device_id, "message_count")

    @property
    def native_value(self) -> int | None:
        """Return message_count."""
        value = (self._device or {}).get("message_count")
        return int(value) if value is not None else None
