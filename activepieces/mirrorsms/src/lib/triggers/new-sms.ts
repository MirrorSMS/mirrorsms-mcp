import {
  AppConnectionValueForAuthProperty,
  createTrigger,
  Property,
  StaticPropsValue,
  TriggerStrategy,
} from '@activepieces/pieces-framework';
import { DedupeStrategy, Polling, pollingHelper } from '@activepieces/pieces-common';
import { mirrorSmsAuth } from '../auth';
import { mirrorSmsApi, mirrorSmsUtils, sampleMessage } from '../common';

const props = {
  only_with_code: Property.Checkbox({
    displayName: 'Only Messages With a Code',
    description: 'Only trigger for messages that contain a verification code.',
    required: false,
    defaultValue: false,
  }),
  sender: Property.ShortText({
    displayName: 'Sender',
    description: 'Only trigger for messages from this sender (phone number or name, partial match).',
    required: false,
  }),
  contains: Property.ShortText({
    displayName: 'Text Contains',
    description: 'Only trigger for messages whose text contains this value.',
    required: false,
  }),
};

const polling: Polling<
  AppConnectionValueForAuthProperty<typeof mirrorSmsAuth>,
  StaticPropsValue<typeof props>
> = {
  strategy: DedupeStrategy.LAST_ITEM,
  items: async ({ auth, propsValue, lastItemId }) => {
    const response = await mirrorSmsApi.listMessages({
      apiKey: auth.secret_text,
      limit: 100,
      afterId: typeof lastItemId === 'number' ? lastItemId : undefined,
      sender: mirrorSmsUtils.emptyToUndefined(propsValue.sender),
      contains: mirrorSmsUtils.emptyToUndefined(propsValue.contains),
    });
    return (response.messages ?? [])
      .filter((message) => !propsValue.only_with_code || Boolean(message.code))
      .sort((a, b) => b.message_id - a.message_id)
      .map((message) => ({ id: message.message_id, data: message }));
  },
};

export const newSmsTrigger = createTrigger({
  auth: mirrorSmsAuth,
  name: 'new_sms',
  classification: 'READ',
  displayName: 'New SMS',
  description: 'Triggers when a new SMS is synced from one of your phones.',
  aiMetadata: {
    description:
      'Fires once per new SMS synced to MirrorSMS from a linked phone, optionally only for messages with a verification code, from a given sender, or containing given text. Each run receives one message with its extracted code.',
  },
  type: TriggerStrategy.POLLING,
  props,
  sampleData: sampleMessage,
  async test(context) {
    return await pollingHelper.test(polling, context);
  },
  async onEnable(context) {
    await pollingHelper.onEnable(polling, context);
  },
  async onDisable(context) {
    await pollingHelper.onDisable(polling, context);
  },
  async run(context) {
    return await pollingHelper.poll(polling, context);
  },
});
