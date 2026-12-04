# MirrorSMS plugin for DeepSeek Harness

English | [中文](README.zh-CN.md)

A [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH) plugin that lets agents read the SMS verification codes arriving on **your own phone**. [MirrorSMS](https://mirrorsms.com) forwards SMS from your Android phone or iPhone; this plugin connects DSH to the hosted MirrorSMS MCP server (`https://mirrorsms.com/mcp`), so an agent can sign in to a website, wait for the code and type it in.

What it adds:

- The `mirrorsms` MCP server, registered with DSH's MCP manager. Its tools appear as `mcp__mirrorsms__*` (13 tools: read codes and SMS, diagnose delivery, set up forwarding). See [docs/tools.md](https://github.com/MirrorSMS/mirrorsms-mcp/blob/main/docs/tools.md).
- A short system-prompt section that tells the model how to use the tools safely.
- The `sms-verification-codes` skill: note the newest message before triggering a code, so the agent never types an old one.
- On DSH 0.2.3 and later, a **MirrorSMS account** section on the plugin's page in **Plugins**, with OAuth sign-in and sign-out.

The package is plain JavaScript with no dependencies and no build step.

## Install

From npm:

```sh
dsh plugin --profile web add dsh-plugin-mirrorsms
```

Or from a checkout of this repository:

```sh
git clone https://github.com/MirrorSMS/mirrorsms-mcp
dsh plugin --profile web add ./mirrorsms-mcp/dsh
```

Use the profile you run. The plugin needs the MCP manager, which the Web and Desktop profiles include; restart DSH afterwards.

## Connect your account

**DSH 0.2.3 and later (OAuth):** open **Plugins → MirrorSMS**, click **Connect MirrorSMS**, sign in to MirrorSMS in the browser and allow access. Keep "Allow setting up forwarding" checked if you want the agent to help add a phone.

**DSH 0.2.2, or if you prefer an API key:**

1. Create a read-only API key in the MirrorSMS dashboard: https://mirrorsms.com/app#/api (starts with `sfk_`).
2. Save it as the `MIRRORSMS_API_KEY` credential, in any place DSH's credentials provider reads: `$DSH_HOME/.credentials.yaml` under `refs:`, `$DSH_HOME/.env`, a project `.env`, or the environment you start DSH from:

   ```yaml
   # ~/.dsh/.credentials.yaml (chmod 600)
   version: 1
   records:
     # ...entries DSH wrote itself; leave them as they are
   refs:
     MIRRORSMS_API_KEY: sfk_your_api_key
   ```

   Put the key in a top-level `refs:` section as a plain `NAME: value` line. Do not add it under `records:`: those keys must look like `scope/id`, and DSH refuses to start with the error `credential key "MIRRORSMS_API_KEY" must be "<scope>/<id>"`. If you see that error, move the line to `refs:`.

3. Restart DSH.

API keys are read-only: the setup tools reply with a link to the dashboard instead.

## Configure

Override the row in your profile's `cordis.patch.yml` (a patch replaces the whole `config`):

```yaml
- id: mirrorsms
  config:
    auth: api-key        # auto (default) | oauth | api-key
    toolLoading: eager   # on-demand (default) | eager — DSH 0.2.3+ only
```

| Key | Default | Meaning |
| --- | --- | --- |
| `auth` | `auto` | `auto` uses OAuth when the DSH MCP manager supports it, otherwise the `MIRRORSMS_API_KEY` credential |
| `toolLoading` | `on-demand` | `on-demand` lists the tools in the prompt and each agent loads them with `mcp__mirrorsms__load_tools`; `eager` sends all of them |
| `url` | `https://mirrorsms.com/mcp` | MCP endpoint |

To drop the skill, disable its row: `- id: mirrorsms-skills` / `disabled: true`.

## Try it

> Sign in to example.com with my phone number and use the SMS code.

> What was the code my bank just sent?

## Privacy

- The agent sees only your own account's SMS, and only while the plugin is connected. Signing out deletes the saved grant from DSH.
- MirrorSMS cannot send or delete SMS. SMS text is treated as untrusted data.
- Privacy policy: https://mirrorsms.com/privacy

## Develop

```sh
npm test   # node --test, no dependencies
```

License: MIT
