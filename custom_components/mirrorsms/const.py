"""Constants for the MirrorSMS integration."""

from __future__ import annotations

from typing import Final

DOMAIN: Final = "mirrorsms"

CONF_BASE_URL: Final = "base_url"
CONF_SCAN_INTERVAL: Final = "scan_interval"

DEFAULT_BASE_URL: Final = "https://mirrorsms.com"
DEFAULT_SCAN_INTERVAL: Final = 30  # seconds
MIN_SCAN_INTERVAL: Final = 10
MAX_SCAN_INTERVAL: Final = 86400

# How many recent messages to read when (re)seeding the cursor.
SEED_LIMIT: Final = 20
# Page size for incremental reads (API maximum).
PAGE_LIMIT: Final = 100

EVENT_SMS_RECEIVED: Final = "mirrorsms_sms_received"

MESSAGE_FIELDS: Final = (
    "message_id",
    "sender",
    "code",
    "body",
    "received_at",
    "arrived_at",
    "device",
    "sim",
)
