import { createAction, Property } from '@activepieces/pieces-framework';
import { mirrorSmsAuth } from '../auth';
import { mirrorSmsApi, mirrorSmsUtils } from '../common';

export const getLatestCodeAction = createAction({
  auth: mirrorSmsAuth,
  name: 'get_latest_code',
  classification: 'READ',
  displayName: 'Get Latest Code',
  description: 'Gets the most recent verification code (OTP) received by SMS.',
  audience: 'both',
  aiMetadata: {
    description:
      'Return the newest SMS that contains a verification code (OTP) received within the given window, with the extracted code. Use when the code should already have arrived; if it is still on its way use Wait for Message instead. Read-only and safe to retry.',
    idempotent: true,
  },
  props: {
    within_minutes: Property.Number({
      displayName: 'Within the Last (Minutes)',
      description: 'Only look at codes received in the last N minutes (1-1440).',
      required: false,
      defaultValue: 10,
    }),
    sender: Property.ShortText({
      displayName: 'Sender',
      description: 'Only codes from this sender (phone number or name, partial match).',
      required: false,
    }),
  },
  async run(context) {
    const { propsValue } = context;
    const response = await mirrorSmsApi.getLatestCode({
      apiKey: context.auth.secret_text,
      withinMinutes: mirrorSmsUtils.requireIntegerInRange({
        value: propsValue.within_minutes,
        min: 1,
        max: 1440,
        fieldName: 'Within the Last (Minutes)',
      }),
      sender: mirrorSmsUtils.emptyToUndefined(propsValue.sender),
    });
    return mirrorSmsUtils.flattenResult(response);
  },
});
