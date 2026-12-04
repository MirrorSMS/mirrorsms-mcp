"""Config and options flow tests."""

from __future__ import annotations

from unittest.mock import patch

from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.mirrorsms.api import MirrorSmsAuthError, MirrorSmsConnectionError
from custom_components.mirrorsms.const import CONF_BASE_URL, CONF_SCAN_INTERVAL, DOMAIN
from homeassistant import config_entries
from homeassistant.const import CONF_API_KEY
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType

DEVICES = "custom_components.mirrorsms.api.MirrorSmsClient.async_get_devices"
SETUP = "custom_components.mirrorsms.async_setup_entry"


async def test_user_flow_success(hass: HomeAssistant) -> None:
    result = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": config_entries.SOURCE_USER}
    )
    assert result["type"] is FlowResultType.FORM
    with patch(DEVICES, return_value=[]), patch(SETUP, return_value=True):
        result = await hass.config_entries.flow.async_configure(
            result["flow_id"],
            {CONF_API_KEY: " sfk_test ", CONF_BASE_URL: "http://localhost:3124/"},
        )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert result["data"] == {
        CONF_API_KEY: "sfk_test",
        CONF_BASE_URL: "http://localhost:3124",
    }


async def test_user_flow_errors_then_recover(hass: HomeAssistant) -> None:
    result = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": config_entries.SOURCE_USER}
    )
    for exc, error in (
        (MirrorSmsAuthError("bad"), "invalid_auth"),
        (MirrorSmsConnectionError("down"), "cannot_connect"),
        (RuntimeError("boom"), "unknown"),
    ):
        with patch(DEVICES, side_effect=exc):
            result = await hass.config_entries.flow.async_configure(
                result["flow_id"], {CONF_API_KEY: "sfk_bad"}
            )
        assert result["type"] is FlowResultType.FORM
        assert result["errors"] == {"base": error}

    with patch(DEVICES, return_value=[]), patch(SETUP, return_value=True):
        result = await hass.config_entries.flow.async_configure(
            result["flow_id"], {CONF_API_KEY: "sfk_good"}
        )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert result["data"][CONF_BASE_URL] == "https://mirrorsms.com"


async def test_duplicate_key_aborts(hass: HomeAssistant) -> None:
    for expected in (FlowResultType.CREATE_ENTRY, FlowResultType.ABORT):
        result = await hass.config_entries.flow.async_init(
            DOMAIN, context={"source": config_entries.SOURCE_USER}
        )
        with patch(DEVICES, return_value=[]), patch(SETUP, return_value=True):
            result = await hass.config_entries.flow.async_configure(
                result["flow_id"], {CONF_API_KEY: "sfk_same"}
            )
        assert result["type"] is expected


async def test_reauth(hass: HomeAssistant) -> None:
    entry = MockConfigEntry(
        domain=DOMAIN,
        unique_id="old",
        data={CONF_API_KEY: "sfk_old", CONF_BASE_URL: "https://mirrorsms.com"},
    )
    entry.add_to_hass(hass)
    result = await entry.start_reauth_flow(hass)
    assert result["step_id"] == "reauth_confirm"
    with patch(DEVICES, return_value=[]), patch(SETUP, return_value=True):
        result = await hass.config_entries.flow.async_configure(
            result["flow_id"], {CONF_API_KEY: "sfk_new"}
        )
    assert result["type"] is FlowResultType.ABORT
    assert result["reason"] == "reauth_successful"
    assert entry.data[CONF_API_KEY] == "sfk_new"


async def test_options_flow(hass: HomeAssistant) -> None:
    entry = MockConfigEntry(
        domain=DOMAIN,
        data={CONF_API_KEY: "sfk_x", CONF_BASE_URL: "https://mirrorsms.com"},
    )
    entry.add_to_hass(hass)
    result = await hass.config_entries.options.async_init(entry.entry_id)
    assert result["type"] is FlowResultType.FORM
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], {CONF_SCAN_INTERVAL: 120}
    )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert entry.options == {CONF_SCAN_INTERVAL: 120}
