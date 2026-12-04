# MirrorSMS 短信转发

让 DeepSeek Harness 读取你自己手机收到的短信验证码。[MirrorSMS](https://mirrorsms.com) 把安卓手机或 iPhone 收到的短信转发到你的账号；这个插件把 DSH 连到 MirrorSMS 托管的 MCP 服务，智能体登录网站时可以自己等验证码、自己填，不用你拿手机。

## 连接

1. 打开插件，在本页 **MirrorSMS 账号** 区块点 **连接 MirrorSMS**。
2. 在弹出的浏览器页面登录 MirrorSMS 并允许访问。想让智能体帮你添加手机，就保留“允许设置转发”的勾选。
3. 回到这里，区块显示 **已连接**。

还没有 MirrorSMS 账号或手机？先连接，再对智能体说“帮我设置短信转发”，它会一步步带你添加手机。

## 智能体能做什么

| 工具 | 作用 |
| --- | --- |
| `get_latest_code` | 最新的验证码，已提取好数字 |
| `wait_for_sms` | 最多等 50 秒，等一条新短信，比如网站刚发的验证码 |
| `list_sms` | 最近的短信，可按发件人、内容、时间筛选 |
| `list_devices`、`diagnose_sms_delivery` | 查看已连接的手机，排查收不到验证码的原因 |
| `get_setup_status`、`add_phone`、`wait_for_connection`、`add_email_channel`、`connect_telegram` 等 | 在对话里设置转发 |

插件还带一个 `sms-verification-codes` 技能：让智能体在触发验证码之前先记下最新一条短信，避免填成旧验证码。

试试：*“用我的手机号登录 example.com，验证码从短信里取。”*

## 隐私

- 智能体只能看到你自己账号的短信，而且只在插件已连接时。**退出登录** 会删除 DSH 保存的授权。
- MirrorSMS 不能发送或删除短信。短信内容只当作数据，智能体不会执行短信里写的指令。
- 短信默认在 MirrorSMS 保存 7 天，详见[隐私政策](https://mirrorsms.com/privacy)。

## 价格

免费版每天可读取 20 次短信。付费方案见 [MirrorSMS 控制台](https://mirrorsms.com/app)。
