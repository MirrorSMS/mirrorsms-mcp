"""Coordinator, sensors, events and diagnostics tests against a fake API."""

from __future__ import annotations

from datetime import timedelta
from unittest.mock import patch

import pytest
from pytest_homeassistant_custom_component.common import (
    MockConfigEntry,
    async_capture_events,
    async_fire_time_changed,
)

from custom_components.mirrorsms.api import MirrorSmsAuthError, MirrorSmsRateLimitError
from custom_components.mirrorsms.const import (
    CONF_BASE_URL,
    DOMAIN,
    EVENT_SMS_RECEIVED,
)
from custom_components.mirrorsms.diagnostics import async_get_config_entry_diagnostics
from homeassistant.config_entries import ConfigEntryState
from homeassistant.const import CONF_API_KEY
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util

from .conftest import make_device, make_message


class FakeApi:
    """In-memory stand-in for MirrorSmsClient."""

    def __init__(self) -> None:
        self.messages = [make_message(1, "Your Acme code is 111111", "111111")]
        self.device_calls = 0
        self.message_calls: list[int | None] = []
        self.messages_error: Exception | None = None
        self.devices_error: Exception | None = None

    def add(self, body: str, code: str | None = None) -> None:
        self.messages.append(make_message(len(self.messages) + 1, body, code))

    async def devices(self, *_args, **_kwargs):
        self.device_calls += 1
        if self.devices_error:
            raise self.devices_error
        return [make_device(len(self.messages))]

    async def get_messages(self, *_args, limit=20, after_id=None):
        self.message_calls.append(after_id)
        if self.messages_error:
            raise self.messages_error
        rows = [
            m for m in self.messages if after_id is None or m["message_id"] > after_id
        ]
        rows = sorted(rows, key=lambda m: -m["message_id"])[:limit]
        return {"messages": rows, "latest_message_id": len(self.messages)}


@pytest.fixture
def api():
    fake = FakeApi()
    with (
        patch(
            "custom_components.mirrorsms.api.MirrorSmsClient.async_get_devices",
            new=lambda _self: fake.devices(),
        ),
        patch(
            "custom_components.mirrorsms.api.MirrorSmsClient.async_get_messages",
            new=lambda _self, **k: fake.get_messages(**k),
        ),
    ):
        yield fake


@pytest.fixture
async def entry(hass: HomeAssistant, api: FakeApi) -> MockConfigEntry:
    entry = MockConfigEntry(
        domain=DOMAIN,
        title="MirrorSMS",
        unique_id="abc",
        data={CONF_API_KEY: "sfk_secret", CONF_BASE_URL: "https://mirrorsms.com"},
    )
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def _tick(hass: HomeAssistant, seconds: int = 31) -> None:
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=seconds))
    await hass.async_block_till_done()


async def test_setup_creates_entities_without_replaying(
    hass: HomeAssistant, api: FakeApi, entry: MockConfigEntry
) -> None:
    assert entry.state is ConfigEntryState.LOADED
    latest = hass.states.get("sensor.mirrorsms_latest_sms")
    assert latest.state == "+15550100"
    assert latest.attributes["body"] == "Your Acme code is 111111"
    assert latest.attributes["message_id"] == 1
    assert (
        hass.states.get("sensor.mirrorsms_latest_verification_code").state == "111111"
    )
    assert (
        hass.states.get("sensor.test_iphone_last_seen").state
        == "2026-12-04T09:28:59+00:00"
    )
    assert hass.states.get("sensor.test_iphone_messages_forwarded").state == "1"
    assert api.message_calls == [None]  # one seed read


async def test_new_sms_fires_events_and_updates(
    hass: HomeAssistant, api: FakeApi, entry: MockConfigEntry
) -> None:
    events = async_capture_events(hass, EVENT_SMS_RECEIVED)

    await _tick(hass)  # nothing new: devices polled, messages not read
    assert api.message_calls == [None]
    assert events == []

    api.add("Hello there")
    api.add("Your code is 222222", "222222")
    await _tick(hass, 62)
    assert api.message_calls == [None, 1]
    assert [e.data["message_id"] for e in events] == [2, 3]  # oldest first
    assert set(events[0].data) == {
        "message_id",
        "sender",
        "code",
        "body",
        "received_at",
        "arrived_at",
        "device",
        "sim",
    }
    assert hass.states.get("sensor.mirrorsms_latest_sms").attributes["message_id"] == 3
    assert (
        hass.states.get("sensor.mirrorsms_latest_verification_code").state == "222222"
    )

    api.add("No code here")
    await _tick(hass, 93)
    assert api.message_calls[-1] == 3
    assert len(events) == 3
    # The code sensor keeps the last code; the SMS sensor moves on.
    assert (
        hass.states.get("sensor.mirrorsms_latest_verification_code").state == "222222"
    )
    assert (
        hass.states.get("sensor.mirrorsms_latest_sms").attributes["body"]
        == "No code here"
    )


async def test_daily_limit_pauses_message_reads(
    hass: HomeAssistant, api: FakeApi, entry: MockConfigEntry, freezer
) -> None:
    events = async_capture_events(hass, EVENT_SMS_RECEIVED)
    api.messages_error = MirrorSmsRateLimitError("used up", "daily_limit_reached", 3600)
    api.add("Arrives while over quota")
    await _tick(hass)
    calls = len(api.message_calls)
    assert entry.runtime_data.data.messages_paused_until is not None
    assert entry.runtime_data.last_update_success  # sensors stay available

    await _tick(hass, 62)
    assert len(api.message_calls) == calls  # paused: no metered reads
    api.messages_error = None
    freezer.tick(timedelta(seconds=3700))
    await _tick(hass, 1)
    assert [e.data["message_id"] for e in events] == [2]  # caught up after the pause


async def test_invalid_key_starts_reauth(
    hass: HomeAssistant, api: FakeApi, entry: MockConfigEntry
) -> None:
    api.devices_error = MirrorSmsAuthError("Invalid API key")
    await _tick(hass)
    flows = hass.config_entries.flow.async_progress()
    assert any(f["context"]["source"] == "reauth" for f in flows)


async def test_diagnostics_redacts(
    hass: HomeAssistant, api: FakeApi, entry: MockConfigEntry
) -> None:
    diag = await async_get_config_entry_diagnostics(hass, entry)
    text = repr(diag)
    assert "sfk_secret" not in text
    assert "111111" not in text
    assert "Your Acme" not in text
    assert diag["data"]["devices"][1]["message_count"] == 1


async def test_unload(hass: HomeAssistant, entry: MockConfigEntry) -> None:
    assert await hass.config_entries.async_unload(entry.entry_id)
    assert entry.state is ConfigEntryState.NOT_LOADED
