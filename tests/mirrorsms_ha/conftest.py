"""Fixtures for MirrorSMS tests."""

from __future__ import annotations

from pathlib import Path
import sys

import pytest

# Make `custom_components` (at the repository root) importable.
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))


@pytest.fixture(autouse=True)
def auto_enable_custom_integrations(enable_custom_integrations):
    """Let Home Assistant load custom_components/mirrorsms."""
    return


def make_message(
    message_id: int, body: str, code: str | None = None, sender: str = "+15550100"
) -> dict:
    """Build an API Message object."""
    return {
        "message_id": message_id,
        "sender": sender,
        "code": code,
        "body": body,
        "received_at": "2026-12-04T09:28:59.756Z",
        "arrived_at": "2026-12-04T09:28:59.756Z",
        "device": "Test iPhone",
        "sim": None,
    }


def make_device(message_count: int, device_id: int = 1) -> dict:
    """Build an API device object."""
    return {
        "id": device_id,
        "name": "Test iPhone",
        "platform": "ios",
        "created_at": "2026-12-04T09:28:53.282Z",
        "last_seen_at": "2026-12-04T09:28:59.756Z",
        "message_count": message_count,
    }
