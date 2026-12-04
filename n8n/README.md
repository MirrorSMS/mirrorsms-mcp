# n8n-nodes-mirrorsms

This is an n8n community node package for [MirrorSMS](https://mirrorsms.com). It lets your n8n workflows read the SMS messages that arrive on your phone, pick out verification codes (OTP / 2FA), and start a workflow when a new SMS arrives.

MirrorSMS syncs the SMS messages your phone receives to the cloud and forwards them to email, Telegram, webhooks and AI assistants. Install the MirrorSMS app on the phone that receives the messages first.

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/sustainable-use-license/) workflow automation platform.

- [Installation](#installation)
- [Credentials](#credentials)
- [Nodes and operations](#nodes-and-operations)
- [Example workflows](#example-workflows)
- [Compatibility](#compatibility)
- [Resources](#resources)

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation.

In short: in n8n, open **Settings > Community Nodes**, select **Install**, enter `n8n-nodes-mirrorsms` and confirm.

## Credentials

The nodes use a read-only MirrorSMS API key.

1. Sign in to the MirrorSMS console and open the API page: <https://mirrorsms.com/app#/api>.
2. Create an API key. It starts with `sfk_`. Copy it, because it is shown only once.
3. In n8n, create a new **MirrorSMS API** credential and paste the key into **API Key**.
4. Leave **Base URL** as `https://mirrorsms.com`.

n8n checks the credential by listing your devices. API keys are read-only: they can read messages and devices but cannot change your account. You can delete a key in the console at any time.

The Free plan allows a limited number of API reads per day. When the limit is reached the API answers with HTTP 429 and the node shows the error message. See <https://mirrorsms.com/docs/api> for details.

## Nodes and operations

### MirrorSMS

| Resource | Operation | What it does |
| --- | --- | --- |
| Message | **Get Latest Code** | Returns the most recent message that contains a verification code. Options: **Within Minutes** (1-1440, default 10) and **Sender** (case-insensitive "contains" match). |
| Message | **Get Many** | Returns recent messages, newest first, one item per message. Options: **Limit** (1-100) and the filters **Sender**, **Body Contains**, **Within Minutes** and **After Message ID**. |
| Message | **Wait for Message** | Waits until a new matching message arrives, for up to **Timeout** seconds (1-50). Filters: **Sender**, **Body Contains**, **Only With Code** and **After Message ID**. |
| Device | **Get Many** | Lists the phones connected to your account, with their message counts and when they were last seen. |

A message item looks like this:

```json
{
  "message_id": 1234,
  "sender": "+15550100",
  "code": "482913",
  "body": "Your Acme code is 482913",
  "received_at": "2026-12-04T09:30:00.000Z",
  "arrived_at": "2026-12-04T09:30:02.000Z",
  "device": "My iPhone",
  "sim": null
}
```

`code` is the verification code MirrorSMS found in the text, or `null`.

**Get Latest Code** and **Wait for Message** always return one item. It has `found` (`true` or `false`), `latest_message_id` (the newest message ID in your account) and, when a message was found, the message fields above. If a message arrived but is hidden because your plan's monthly limit is used up, the item has `locked: true` and a `quota_notice`.

Without **After Message ID**, **Wait for Message** also accepts a matching message that arrived up to 60 seconds before the node started, so a code that came in just before is not missed.

Tip: to wait for a code that is sent by an earlier step, first run **Get Many** with **Limit** 1 (or **Get Latest Code**), then pass its `latest_message_id` as **After Message ID** to **Wait for Message**. That way a message that arrives between the two steps is not missed.

The MirrorSMS node can also be used as a tool by the n8n AI Agent.

### MirrorSMS Trigger

Starts the workflow when a new SMS arrives. It is a polling trigger: n8n checks for new messages on the schedule you choose in **Poll Times** (for example every minute).

- **Only With Code**: only trigger on messages that contain a verification code.
- **Filters > Sender** and **Filters > Body Contains**: case-insensitive "contains" matches.

When the workflow is activated, the trigger remembers the newest message in your account and only fires for messages that arrive after that. Each new message becomes one item, oldest first. When you select **Fetch Test Event** in the editor, the trigger returns the most recent matching message so you can map its fields.

## Example workflows

**Forward verification codes to Slack**

1. **MirrorSMS Trigger** with **Only With Code** on.
2. **Slack > Send Message** with the text `Code from {{ $json.sender }}: {{ $json.code }}`.

**Sign up to a website in a browser automation and enter the SMS code**

1. **MirrorSMS > Message > Get Many** with **Limit** 1, to note `latest_message_id`.
2. Your browser automation step that requests the code.
3. **MirrorSMS > Message > Wait for Message** with **Only With Code** on, **Sender** set to the service name, and **After Message ID** set to `{{ $('MirrorSMS').item.json.latest_message_id }}`.
4. Use `{{ $json.code }}` in the next step. Check `{{ $json.found }}` with an **If** node to handle a timeout.

**Daily SMS digest**

1. **Schedule Trigger** once a day.
2. **MirrorSMS > Message > Get Many** with **Within Minutes** 1440 and **Limit** 100.
3. **Send Email** with the messages.

## Compatibility

Built with `@n8n/node-cli` and tested with n8n 2.x. Requires n8n 1.0 or newer.

## Resources

- [MirrorSMS](https://mirrorsms.com)
- [MirrorSMS REST API documentation](https://mirrorsms.com/docs/api)
- [MirrorSMS privacy policy](https://mirrorsms.com/privacy)
- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)
- [Issues](https://github.com/MirrorSMS/mirrorsms-mcp/issues)

## License

[MIT](LICENSE)
