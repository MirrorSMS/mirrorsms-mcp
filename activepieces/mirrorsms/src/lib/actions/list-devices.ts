import { createAction } from '@activepieces/pieces-framework';
import { mirrorSmsAuth } from '../auth';
import { mirrorSmsApi } from '../common';

export const listDevicesAction = createAction({
  auth: mirrorSmsAuth,
  name: 'list_devices',
  classification: 'SEARCH',
  displayName: 'List Devices',
  description: 'Lists the phones connected to your MirrorSMS account.',
  audience: 'both',
  aiMetadata: {
    description:
      'List the phones linked to the MirrorSMS account with their name, platform, last-seen time and message count. Use to check that a phone is online and syncing before waiting for an SMS. Read-only and safe to retry.',
    idempotent: true,
  },
  props: {},
  async run(context) {
    return mirrorSmsApi.listDevices({ apiKey: context.auth.secret_text });
  },
});
