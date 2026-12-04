"""Config flow for MirrorSMS."""

from __future__ import annotations

from collections.abc import Mapping
import hashlib
import logging
from typing import Any

import voluptuous as vol

from homeassistant.config_entries import (
    ConfigEntry,
    ConfigFlow,
    ConfigFlowResult,
    OptionsFlow,
)
from homeassistant.const import CONF_API_KEY
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.selector import (
    NumberSelector,
    NumberSelectorConfig,
    NumberSelectorMode,
    TextSelector,
    TextSelectorConfig,
    TextSelectorType,
)

from .api import (
    MirrorSmsAuthError,
    MirrorSmsClient,
    MirrorSmsConnectionError,
    MirrorSmsError,
    normalize_base_url,
)
from .const import (
    CONF_BASE_URL,
    CONF_SCAN_INTERVAL,
    DEFAULT_BASE_URL,
    DEFAULT_SCAN_INTERVAL,
    DOMAIN,
    MAX_SCAN_INTERVAL,
    MIN_SCAN_INTERVAL,
)

_LOGGER = logging.getLogger(__name__)

PLACEHOLDERS = {
    "api_keys_url": "https://mirrorsms.com/app#/api",
    "default_url": DEFAULT_BASE_URL,
}


def _unique_id(api_key: str) -> str:
    """Stable id per API key, without storing the key itself in the registry."""
    return hashlib.sha256(api_key.strip().encode()).hexdigest()[:16]


async def _validate(hass: HomeAssistant, api_key: str, base_url: str) -> dict[str, str]:
    """Return form errors (empty dict if the key works)."""
    client = MirrorSmsClient(async_get_clientsession(hass), api_key, base_url)
    try:
        await client.async_get_devices()
    except MirrorSmsAuthError:
        return {"base": "invalid_auth"}
    except MirrorSmsConnectionError:
        return {"base": "cannot_connect"}
    except MirrorSmsError:
        return {"base": "unknown"}
    except Exception:
        _LOGGER.exception("Unexpected error validating the MirrorSMS API key")
        return {"base": "unknown"}
    return {}


class MirrorSmsConfigFlow(ConfigFlow, domain=DOMAIN):
    """Handle a config flow for MirrorSMS."""

    VERSION = 1

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Ask for the API key (and optionally a custom server URL)."""
        errors: dict[str, str] = {}
        if user_input is not None:
            api_key = user_input[CONF_API_KEY].strip()
            base_url = normalize_base_url(user_input.get(CONF_BASE_URL))
            await self.async_set_unique_id(_unique_id(api_key))
            self._abort_if_unique_id_configured()
            errors = await _validate(self.hass, api_key, base_url)
            if not errors:
                return self.async_create_entry(
                    title="MirrorSMS",
                    data={CONF_API_KEY: api_key, CONF_BASE_URL: base_url},
                )

        schema = vol.Schema(
            {
                vol.Required(CONF_API_KEY): TextSelector(
                    TextSelectorConfig(type=TextSelectorType.PASSWORD)
                ),
                vol.Optional(CONF_BASE_URL, default=DEFAULT_BASE_URL): TextSelector(
                    TextSelectorConfig(type=TextSelectorType.URL)
                ),
            }
        )
        return self.async_show_form(
            step_id="user",
            data_schema=self.add_suggested_values_to_schema(schema, user_input),
            errors=errors,
            description_placeholders=PLACEHOLDERS,
        )

    async def async_step_reauth(
        self, entry_data: Mapping[str, Any]
    ) -> ConfigFlowResult:
        """The stored key stopped working (deleted or revoked)."""
        return await self.async_step_reauth_confirm()

    async def async_step_reauth_confirm(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Ask for a new API key."""
        errors: dict[str, str] = {}
        entry = self._get_reauth_entry()
        if user_input is not None:
            api_key = user_input[CONF_API_KEY].strip()
            errors = await _validate(
                self.hass, api_key, entry.data.get(CONF_BASE_URL, DEFAULT_BASE_URL)
            )
            if not errors:
                return self.async_update_reload_and_abort(
                    entry,
                    unique_id=_unique_id(api_key),
                    data_updates={CONF_API_KEY: api_key},
                )
        return self.async_show_form(
            step_id="reauth_confirm",
            data_schema=vol.Schema(
                {
                    vol.Required(CONF_API_KEY): TextSelector(
                        TextSelectorConfig(type=TextSelectorType.PASSWORD)
                    )
                }
            ),
            errors=errors,
            description_placeholders={**PLACEHOLDERS, "name": entry.title},
        )

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> MirrorSmsOptionsFlow:
        """Return the options flow."""
        return MirrorSmsOptionsFlow()


class MirrorSmsOptionsFlow(OptionsFlow):
    """Polling interval."""

    async def async_step_init(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Manage the options."""
        if user_input is not None:
            return self.async_create_entry(
                data={CONF_SCAN_INTERVAL: int(user_input[CONF_SCAN_INTERVAL])}
            )
        current = self.config_entry.options.get(
            CONF_SCAN_INTERVAL, DEFAULT_SCAN_INTERVAL
        )
        return self.async_show_form(
            step_id="init",
            data_schema=vol.Schema(
                {
                    vol.Required(CONF_SCAN_INTERVAL, default=current): NumberSelector(
                        NumberSelectorConfig(
                            min=MIN_SCAN_INTERVAL,
                            max=MAX_SCAN_INTERVAL,
                            step=1,
                            unit_of_measurement="s",
                            mode=NumberSelectorMode.BOX,
                        )
                    )
                }
            ),
            description_placeholders=PLACEHOLDERS,
        )
