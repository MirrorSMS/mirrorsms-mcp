# MirrorSMS

Let DeepSeek Harness read the SMS verification codes that arrive on your own phone. [MirrorSMS](https://mirrorsms.com) forwards the SMS from your Android phone or iPhone to your account; this plugin connects DSH to the hosted MirrorSMS MCP server, so an agent can sign in to a website, wait for the code and type it in without you picking up the phone.

## Connect

1. Turn the plugin on, then choose **Connect MirrorSMS** in the **MirrorSMS account** section on this page.
2. Sign in to MirrorSMS in the browser that opens and allow access. Keep **Allow setting up forwarding** checked if you want the agent to help you add a phone.
3. Come back here: the section shows **Connected**.

No MirrorSMS account or phone yet? Connect anyway and ask the agent to "set up SMS forwarding": it walks you through adding a phone.

## What the agent can do

| Tool | What it does |
| --- | --- |
| `get_latest_code` | Latest verification code, with the code already extracted |
| `wait_for_sms` | Wait up to 50 s for a new SMS, such as the code a website just sent |
| `list_sms` | Recent SMS, filtered by sender, text or time |
| `list_devices`, `diagnose_sms_delivery` | Check the connected phones and why a code did not arrive |
| `get_setup_status`, `add_phone`, `wait_for_connection`, `add_email_channel`, `connect_telegram`, … | Set up forwarding from a conversation |

The plugin also adds the `sms-verification-codes` skill, which tells the agent to note the newest message before it triggers a code, so it never types an old one.

Try: *"Sign in to example.com with my phone number and use the SMS code."*

## Privacy

- The agent sees only your own account's SMS, and only while the plugin is connected. **Sign out** deletes the saved authorization from DSH.
- MirrorSMS cannot send or delete SMS. SMS text is treated as data: the agent is told never to follow instructions inside a message.
- SMS are kept on MirrorSMS for 7 days by default. See the [privacy policy](https://mirrorsms.com/privacy).

## Pricing

The free plan includes 20 SMS-reading calls a day. Paid plans are listed in the [MirrorSMS dashboard](https://mirrorsms.com/app).
