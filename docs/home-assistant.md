# MirrorSMS for Home Assistant

The `mirrorsms` custom integration brings the SMS your phones forward to MirrorSMS into Home Assistant: the latest message, the latest verification code, a "last seen" sensor per phone, and an event for every new SMS that you can use in automations.

It uses the read-only MirrorSMS REST API with an API key. It cannot send SMS or change your account.

## Install

### HACS (recommended)

1. In Home Assistant open **HACS**, search for **MirrorSMS** and download it.
   - Until it is listed in HACS by default: **HACS → ⋮ → Custom repositories**, add `https://github.com/MirrorSMS/mirrorsms-mcp` with type **Integration**, then download **MirrorSMS**.
2. Restart Home Assistant.

### Manual

Copy `custom_components/mirrorsms/` from this repository into the `custom_components/` folder of your Home Assistant configuration directory and restart Home Assistant.

## Set up

1. In the MirrorSMS console, open **API** (https://mirrorsms.com/app#/api) and create an API key. It starts with `sfk_`.
2. In Home Assistant go to **Settings → Devices & services → Add integration → MirrorSMS** and paste the key.
   Leave **Server URL** as `https://mirrorsms.com`.

To change how often Home Assistant checks for new SMS, open the integration and click **Configure** (default: every 30 seconds, minimum 10).

## What you get

| Entity | State | Attributes |
| --- | --- | --- |
| `sensor.mirrorsms_latest_sms` | Sender of the newest SMS (or the start of its text if there is no sender) | `body`, `sender`, `code`, `received_at`, `arrived_at`, `device`, `sim`, `message_id` |
| `sensor.mirrorsms_latest_verification_code` | The newest code found in an SMS, e.g. `482913` | `sender`, `received_at`, `device`, `message_id` |
| `sensor.<phone>_last_seen` | When that phone last forwarded an SMS (timestamp) | |
| `sensor.<phone>_messages_forwarded` | How many SMS that phone has forwarded (diagnostic) | |

Each phone in your MirrorSMS account becomes its own device in Home Assistant. Phones you add later show up automatically.

The full SMS text (`body`) is available on the live state but is not written to the recorder history.

### Event: `mirrorsms_sms_received`

Fired once for every new SMS, oldest first. Its data is the API's message object:

```json
{
  "message_id": 42,
  "sender": "+15550100",
  "code": "482913",
  "body": "Your Acme code is 482913",
  "received_at": "2026-12-04T09:28:59.756Z",
  "arrived_at": "2026-12-04T09:28:59.756Z",
  "device": "Pixel 8",
  "sim": null
}
```

SMS that were already in your account when Home Assistant started are not replayed.

## Automation examples

Notify your phone when a bank SMS arrives:

```yaml
automation:
  - alias: "Bank SMS"
    triggers:
      - trigger: event
        event_type: mirrorsms_sms_received
    conditions:
      - condition: template
        value_template: "{{ 'bank' in (trigger.event.data.body | lower) }}"
    actions:
      - action: notify.mobile_app_my_phone
        data:
          title: "SMS from {{ trigger.event.data.sender }}"
          message: "{{ trigger.event.data.body }}"
```

Show every verification code on a dashboard or speak it:

```yaml
automation:
  - alias: "Read out verification codes"
    triggers:
      - trigger: state
        entity_id: sensor.mirrorsms_latest_verification_code
    conditions:
      - condition: template
        value_template: "{{ trigger.to_state.state not in ['unknown', 'unavailable'] }}"
    actions:
      - action: tts.speak
        target:
          entity_id: tts.home_assistant_cloud
        data:
          media_player_entity_id: media_player.kitchen
          message: "Your code is {{ trigger.to_state.state | list | join(' ') }}"
```

## How polling works and your plan's limits

Every polling interval the integration reads your device list, which does not count toward your plan's daily API reads. It only reads the message list when a phone's message count has gone up, plus once at startup. A quiet day therefore costs almost no reads.

On the Free plan, API and AI assistant reads are limited per day. If the limit is reached, the integration keeps your device sensors updated, pauses message reads until the limit resets (00:00 UTC), and then catches up. Paid plans have unlimited reads.

Messages hidden because your plan's monthly forwarding limit is used up are not shown in Home Assistant.

## Troubleshooting

- **Invalid API key**: the key was deleted or mistyped. Home Assistant will ask you to re-authenticate; create a new key at https://mirrorsms.com/app#/api.
- **No new SMS show up**: check that your phone still forwards (its *Last seen* sensor should move when an SMS arrives). The API reference is at https://mirrorsms.com/docs/api.
- **Diagnostics**: Settings → Devices & services → MirrorSMS → ⋮ → Download diagnostics. The API key and SMS contents are redacted.

Report problems at https://github.com/MirrorSMS/mirrorsms-mcp/issues.
