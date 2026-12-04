/** The Plugins page text that names MirrorSMS; the shared account copy comes from `dsh-mcp-account`. */

/** MirrorSMS account text, English required, Chinese added; other languages fall back to English. */
export const COPY = {
  title: {
    en: 'MirrorSMS account',
    zh: 'MirrorSMS 账号',
  },
  connect: {
    en: 'Connect MirrorSMS',
    zh: '连接 MirrorSMS',
  },
  activation: {
    title: {
      en: 'Connect your MirrorSMS account',
      zh: '连接 MirrorSMS 账号',
    },
    body: {
      en: 'The MirrorSMS plugin is on. Connect your MirrorSMS account so conversations can read the verification codes your phone receives.',
      zh: 'MirrorSMS 插件已开启。连接你的 MirrorSMS 账号后，对话中就能读取手机收到的验证码。',
    },
  },
  detail: {
    disconnected: {
      en: 'Connect your MirrorSMS account to read verification codes and recent SMS from your own phone, and to set up forwarding, right from a conversation.',
      zh: '连接 MirrorSMS 账号后，可以在对话中读取自己手机收到的验证码和最近短信，也可以设置短信转发。',
    },
    waitingBrowser: {
      en: 'The MirrorSMS authorization page is open. Sign in and allow access there, then come back here to see the result.',
      zh: '已打开 MirrorSMS 授权页面。在那里登录并允许访问后，回到这里查看结果。',
    },
    authorizing: {
      en: 'Finishing authorization with MirrorSMS.',
      zh: '正在与 MirrorSMS 完成授权。',
    },
    connecting: {
      en: 'Connecting to MirrorSMS.',
      zh: '正在连接 MirrorSMS。',
    },
    connected: {
      en: 'Conversations can read the SMS your phone forwards to MirrorSMS.',
      zh: '对话中可以读取手机转发到 MirrorSMS 的短信。',
    },
    rejected: {
      en: 'MirrorSMS no longer accepts this authorization. Connect again.',
      zh: 'MirrorSMS 不再接受这次授权，请重新连接。',
    },
    scope: {
      en: 'MirrorSMS needs more permissions. Connect again and keep the requested permissions checked.',
      zh: 'MirrorSMS 需要更多权限。请重新连接，并保留授权页面上勾选的权限。',
    },
  },
  signOut: {
    title: {
      en: 'Sign out of MirrorSMS?',
      zh: '退出 MirrorSMS 账号？',
    },
    body: {
      en: 'DSH deletes its saved MirrorSMS authorization and can no longer read your SMS. Your messages and phones stay in your MirrorSMS account.',
      zh: 'DSH 会删除保存的 MirrorSMS 授权，之后无法再读取你的短信。短信和手机仍保留在你的 MirrorSMS 账号中。',
    },
  },
  notice: {
    connected: {
      en: 'MirrorSMS is connected.',
      zh: 'MirrorSMS 已连接。',
    },
    signedOut: {
      en: 'Signed out of MirrorSMS.',
      zh: '已退出 MirrorSMS。',
    },
  },
}
