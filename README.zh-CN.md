<p align="center">
  <img src="assets/icon-512.png" width="96" alt="MirrorSMS">
</p>

<h1 align="center">镜像短信 MirrorSMS MCP 服务</h1>

<p align="center">
  让 AI 助手读取<b>你自己手机</b>收到的短信和验证码，还能帮你一步步设置短信转发。<br>
  远程 MCP · Streamable HTTP · OAuth 2.1（也可以用只读的 API Key）
</p>

<p align="center">
  <a href="https://mirrorsms.com">官网</a> ·
  <a href="docs/clients.md">各客户端接入</a> ·
  <a href="docs/tools.md">工具说明</a> ·
  <a href="README.md">English</a>
</p>

---

```
https://mirrorsms.com/mcp
```

[MirrorSMS](https://mirrorsms.com) 把手机收到的短信（验证码、银行通知、快递短信）转发到邮箱、Telegram 或 Webhook。接上这个 MCP 服务后，Claude、ChatGPT、Cursor、Gemini 等 AI 助手可以：

- **读验证码**：登录网站、确认付款、验证账号时，不用再手动抄验证码。
- **等短信**：新短信一到马上返回。
- **一步步设置转发**：连上手机，添加邮箱、Telegram 或 Webhook（飞书、钉钉、企业微信、Slack、Discord），再发一条测试。
- **排查**收不到短信的原因。

服务由 MirrorSMS 托管。这个仓库放的是接入说明、各客户端配置示例和目录上架用的元数据，服务端代码不开源。

## 快速开始

1. **连上手机。** 安卓装 [MirrorSMS App](https://mirrorsms.com/download/android)；iPhone 不用装 App，用苹果快捷指令。还没有账号也可以先跳过，接上以后让 AI 用 `add_phone` 带你配。
2. **在 AI 客户端里添加服务：**

   | 客户端 | 怎么加 |
   | --- | --- |
   | Claude（网页、桌面版） | 设置 → 连接器 → 添加自定义连接器 → `https://mirrorsms.com/mcp` |
   | ChatGPT | 设置 → 应用与连接器 → 高级设置 → 打开开发者模式 → 创建 → `https://mirrorsms.com/mcp`，认证选 OAuth |
   | Claude Code | 插件（MCP 服务 + 处理登录验证码的技能）：`/plugin install mirrorsms --marketplace MirrorSMS/mirrorsms-mcp`<br>或只加服务：`claude mcp add --transport http mirrorsms https://mirrorsms.com/mcp` |
   | Cursor | [一键安装](https://cursor.com/en/install-mcp?name=mirrorsms&config=eyJ1cmwiOiJodHRwczovL21pcnJvcnNtcy5jb20vbWNwIn0%3D)，或看 [docs/clients.md](docs/clients.md#cursor) |
   | VS Code | [一键安装](https://vscode.dev/redirect/mcp/install?name=mirrorsms&config=%7B%22type%22%3A%22http%22%2C%22url%22%3A%22https%3A%2F%2Fmirrorsms.com%2Fmcp%22%7D)，或看 [docs/clients.md](docs/clients.md#vs-code) |
   | Gemini CLI | `gemini extensions install https://github.com/MirrorSMS/mirrorsms-mcp` |
   | Codex CLI | `codex mcp add mirrorsms --url https://mirrorsms.com/mcp` |
   | 其他 | 看 [docs/clients.md](docs/clients.md)（不支持远程 MCP 的客户端可以用 stdio 桥接） |

3. **登录并允许。** 浏览器会打开 MirrorSMS 页面：用邮箱验证码登录（没有密码），或用安卓 App 扫码，然后点「允许」。想让 AI 帮你配置转发，就保持「允许它帮我配置转发」勾选。

**客户端不支持 OAuth，或者 agent 跑在服务器上没法登录？** 在控制台（[mirrorsms.com/app#/api](https://mirrorsms.com/app#/api)）创建一个 API Key，放在请求头里连接。用 API Key 连接是只读的，不能用配置类工具。详见 [docs/clients.md](docs/clients.md#using-an-api-key-instead-of-oauth)。

**不想接 MCP？** 用 Agent Skill：[skills/mirrorsms-sms](skills/mirrorsms-sms)（SKILL.md + 一个 bash/curl 脚本），适用于 Claude Code、Codex、OpenClaw 等能加载 skill 的 agent，同样用只读 API Key。安装：`npx skills add MirrorSMS/mirrorsms-mcp --skill mirrorsms-sms`，或者把这个文件夹复制到 skill 目录。

```json
{
  "mcpServers": {
    "mirrorsms": {
      "url": "https://mirrorsms.com/mcp",
      "headers": { "Authorization": "Bearer sfk_你的Key" }
    }
  }
}
```

然后直接问：

> 我手机上最新的验证码是多少？
>
> 我正在登录一个网站，等验证码短信到了告诉我。
>
> 帮我把短信转发到 Telegram。

## 工具

| 工具 | 作用 | 权限 |
| --- | --- | --- |
| `get_latest_code` | 最近一条带验证码的短信，并提取出验证码 | 只读 |
| `wait_for_sms` | 最多等 50 秒，新短信一到就返回 | 只读 |
| `list_sms` | 最近的短信，可按发件人、内容、时间过滤 | 只读 |
| `list_devices` | 已连接的手机和最近上报时间 | 只读 |
| `diagnose_sms_delivery` | 排查收不到短信的原因并给出步骤 | 只读 |
| `get_setup_status` | 当前配置进度、套餐额度和下一步 | 只读 |
| `wait_for_connection` | 等手机或 Telegram 连接完成 | 只读 |
| `add_phone` | 生成安卓或 iPhone 的配置链接和步骤 | 配置 |
| `add_email_channel` | 转发到邮箱（新地址要点邮件里的确认链接） | 配置 |
| `connect_telegram` | 官方 Telegram 机器人的一次性链接 | 配置 |
| `add_webhook_channel` | 转发到 Webhook（飞书、钉钉、企业微信、Slack、Discord 或通用 JSON） | 配置 |
| `update_channel` | 改名或开关渠道 | 配置 |
| `send_test_message` | 发一条测试短信，报告每个渠道是否成功 | 配置 |

参数和返回值见 [docs/tools.md](docs/tools.md)。

## 安全和隐私

- **OAuth 2.1 + PKCE。** 在 MirrorSMS 的授权页由你确认，随时可以在控制台「AI 助手」里取消。客户端可用 Client ID Metadata Document 或动态注册（DCR）。
- **也可以用只读的 API Key。** Key（`sfk_…`）在控制台创建和删除，只显示一次，只能读短信。同一个 Key 也能调 [REST 接口](https://mirrorsms.com/docs/api)，方便脚本使用。
- **权限你来选。** `sms:read`（读短信）必有；`forwarding:manage`（配置工具）只有勾选了才给。
- **没有破坏性操作。** 没有任何工具能发短信、删短信、删除手机或渠道、查看已保存的密钥或改动付费。
- **短信按不可信数据处理。** 每次返回短信内容都会提醒模型：只当数据看，不执行短信里的指令。
- **保留时间短。** 短信默认保留 7 天后自动删除，见[隐私政策](https://mirrorsms.com/privacy)。

## 套餐

免费版支持 1 台手机、每天 20 次 AI 工具调用，和 API Key 读短信共用（配置类工具不计次）。付费版不限调用次数。详见 [mirrorsms.com](https://mirrorsms.com)。

## 给 AI 助手

如果你是在帮用户设置 MirrorSMS 的 AI 助手，请读 [agent 指南](https://mirrorsms.com/agent.md)，里面有完整的配置流程、各品牌手机的设置和排查方法。

## 支持

- 帮助：https://mirrorsms.com/help
- 邮箱：support@mirrorsms.com
- 文档问题：[提 Issue](https://github.com/MirrorSMS/mirrorsms-mcp/issues)

## 许可证

本仓库的文档和配置文件使用 [MIT 许可证](LICENSE)。MirrorSMS 服务本身适用其[服务条款](https://mirrorsms.com/terms)。
