import { createAction, Property } from '@activepieces/pieces-framework';
import { mirrorSmsAuth } from '../auth';
import { mirrorSmsApi, mirrorSmsUtils } from '../common';

export const waitForMessageAction = createAction({
  auth: mirrorSmsAuth,
  name: 'wait_for_message',
  classification: 'READ',
  displayName: 'Wait for Message',
  description: 'Waits up to 50 seconds for a new SMS to arrive and returns it.',
  audience: 'both',
  aiMetadata: {
    description:
      'Block for up to 50 seconds until a new SMS arrives on the linked phone (optionally only one with a verification code, from a sender, or containing text) and return it; found is false on timeout. Use right after triggering a login or signup that sends a code. Read-only and safe to retry.',
    idempotent: true,
  },
  props: {
    timeout: Property.Number({
      displayName: 'Timeout (Seconds)',
      description: 'How long to wait for a new message (1-50 seconds).',
      required: true,
      defaultValue: 30,
    }),
    only_with_code: Property.Checkbox({
      displayName: 'Only Messages With a Code',
      description: 'Ignore messages that do not contain a verification code.',
      required: false,
      defaultValue: true,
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
    after_id: Property.Number({
      displayName: 'After Message ID',
      description:
        'Only messages newer than this message ID. Leave empty to wait for messages that arrive from now on.',
      required: false,
    }),
  },
  async run(context) {
    const { propsValue } = context;
    const response = await mirrorSmsApi.waitForMessage({
      apiKey: context.auth.secret_text,
      timeoutSeconds:
        mirrorSmsUtils.requireIntegerInRange({
          value: propsValue.timeout,
          min: 1,
          max: 50,
          fieldName: 'Timeout (Seconds)',
        }) ?? 30,
      afterId: mirrorSmsUtils.requireIntegerInRange({
        value: propsValue.after_id,
        min: 0,
        max: Number.MAX_SAFE_INTEGER,
        fieldName: 'After Message ID',
      }),
      sender: mirrorSmsUtils.emptyToUndefined(propsValue.sender),
      contains: mirrorSmsUtils.emptyToUndefined(propsValue.contains),
      onlyWithCode: propsValue.only_with_code ?? true,
    });
    return mirrorSmsUtils.flattenResult(response);
  },
});
