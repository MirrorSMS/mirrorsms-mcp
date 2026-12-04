import { createAction, Property } from '@activepieces/pieces-framework';
import { mirrorSmsAuth } from '../auth';
import { mirrorSmsApi, mirrorSmsUtils } from '../common';

export const listMessagesAction = createAction({
  auth: mirrorSmsAuth,
  name: 'list_messages',
  classification: 'SEARCH',
  displayName: 'List Messages',
  description: 'Lists recent SMS messages synced from your phones, newest first.',
  audience: 'both',
  aiMetadata: {
    description:
      'List recent SMS messages synced to MirrorSMS, newest first, optionally filtered by sender, text, age or a starting message ID. Use to look through recent texts; to get just the newest verification code use Get Latest Code instead. Read-only and safe to retry.',
    idempotent: true,
  },
  props: {
    limit: Property.Number({
      displayName: 'Limit',
      description: 'How many messages to return (1-100).',
      required: false,
      defaultValue: 20,
    }),
    sender: Property.ShortText({
      displayName: 'Sender',
      description: 'Only messages from this sender (phone number or name, partial match).',
      required: false,
    }),
    contains: Property.ShortText({
      displayName: 'Text Contains',
      description: 'Only messages whose text contains this value.',
      required: false,
    }),
    within_minutes: Property.Number({
      displayName: 'Within the Last (Minutes)',
      description: 'Only messages received in the last N minutes. Leave empty for no time limit.',
      required: false,
    }),
    after_id: Property.Number({
      displayName: 'After Message ID',
      description: 'Only messages newer than this message ID.',
      required: false,
    }),
  },
  async run(context) {
    const { propsValue } = context;
    const response = await mirrorSmsApi.listMessages({
      apiKey: context.auth.secret_text,
      limit: mirrorSmsUtils.requireIntegerInRange({
        value: propsValue.limit,
        min: 1,
        max: 100,
        fieldName: 'Limit',
      }),
      afterId: mirrorSmsUtils.requireIntegerInRange({
        value: propsValue.after_id,
        min: 0,
        max: Number.MAX_SAFE_INTEGER,
        fieldName: 'After Message ID',
      }),
      withinMinutes: mirrorSmsUtils.requireIntegerInRange({
        value: propsValue.within_minutes,
        min: 1,
        max: 129600,
        fieldName: 'Within the Last (Minutes)',
      }),
      sender: mirrorSmsUtils.emptyToUndefined(propsValue.sender),
      contains: mirrorSmsUtils.emptyToUndefined(propsValue.contains),
    });
    return response.messages ?? [];
  },
});
