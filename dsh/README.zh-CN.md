# MirrorSMS 短信转发 · DeepSeek Harness 插件

[English](README.md) | 中文

[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（DSH）插件：让智能体读取**你自己手机**收到的短信验证码。[MirrorSMS](https://mirrorsms.com) 把安卓手机或 iPhone 的短信转发到你的账号；这个插件把 DSH 连到 MirrorSMS 托管的 MCP 服务（`https://mirrorsms.com/mcp`），智能体登录网站时可以自己等验证码、自己填。

插件包含：

- `mirrorsms` MCP 服务，注册到 DSH 的 MCP 管理器，工具名为 `mcp__mirrorsms__*`（13 个工具：读取验证码和短信、排查收不到短信、设置转发），见 [docs/tools.md](https://github.com/MirrorSMS/mirrorsms-mcp/blob/main/docs/tools.md)。
- 一段系统提示，告诉模型怎样安全地使用这些工具。
- `sms-verification-codes` 技能：触发验证码之前先记下最新一条短信，避免填成旧验证码。
- DSH 0.2.3 及以上：**插件**页面里的 **MirrorSMS 账号** 区块，可以 OAuth 登录和退出。

纯 JavaScript，没有依赖，不需要构建。

## 安装

从 npm 安装：

```sh
dsh plugin --profile web add dsh-plugin-mirrorsms
```

或者从本仓库安装：

```sh
git clone https://github.com/MirrorSMS/mirrorsms-mcp
dsh plugin --profile web add ./mirrorsms-mcp/dsh
```

`--profile` 换成你使用的配置。插件依赖 MCP 管理器，Web 和桌面版配置都带；装完重启 DSH。

## 连接账号

**DSH 0.2.3 及以上（OAuth）：** 打开 **插件 → MirrorSMS 短信转发**，点 **连接 MirrorSMS**，在浏览器里登录 MirrorSMS 并允许访问。想让智能体帮你添加手机，就保留“允许设置转发”。

**DSH 0.2.2，或者想用 API Key：**

1. 在 MirrorSMS 控制台创建只读 API Key：https://mirrorsms.com/app#/api （以 `sfk_` 开头）。
2. 保存为 `MIRRORSMS_API_KEY` 凭证，DSH 凭证会从这些地方读取：`$DSH_HOME/.credentials.yaml` 的 `refs:`、`$DSH_HOME/.env`、项目 `.env`，或启动 DSH 时的环境变量：

   ```yaml
   # ~/.dsh/.credentials.yaml（chmod 600）
   version: 1
   records:
     # ……DSH 自己写入的条目，保持原样
   refs:
     MIRRORSMS_API_KEY: sfk_你的_api_key
   ```

   Key 要写在顶层的 `refs:` 段里，一行 `名字: 值`。不要加到 `records:` 下面：那里的键必须是 `scope/id` 形式，否则 DSH 启动失败，报错 `credential key "MIRRORSMS_API_KEY" must be "<scope>/<id>"`。遇到这个报错，把这一行挪到 `refs:` 下即可。

3. 重启 DSH。

API Key 是只读的：设置转发的工具会改为返回控制台链接。

## 配置

在你的配置目录的 `cordis.patch.yml` 里覆盖这一行（补丁会替换整个 `config`）：

```yaml
- id: mirrorsms
  config:
    auth: api-key        # auto（默认）| oauth | api-key
    toolLoading: eager   # on-demand（默认）| eager，仅 DSH 0.2.3+
```

| 配置 | 默认值 | 说明 |
| --- | --- | --- |
| `auth` | `auto` | `auto`：DSH 的 MCP 管理器支持 OAuth 就用 OAuth，否则用 `MIRRORSMS_API_KEY` 凭证 |
| `toolLoading` | `on-demand` | `on-demand`：提示里只列工具名，智能体用 `mcp__mirrorsms__load_tools` 按需加载；`eager`：一次性发送全部工具 |
| `url` | `https://mirrorsms.com/mcp` | MCP 地址 |

不需要技能的话，关掉它那一行：`- id: mirrorsms-skills` / `disabled: true`。

## 试试

> 用我的手机号登录 example.com，验证码从短信里取。

> 银行刚发的验证码是多少？

## 隐私

- 智能体只能看到你自己账号的短信，而且只在插件已连接时。退出登录会删除 DSH 保存的授权。
- MirrorSMS 不能发送或删除短信。短信内容一律当作不可信的数据。
- 隐私政策：https://mirrorsms.com/privacy

## 开发

```sh
npm test   # node --test，无依赖
```

许可证：MIT
