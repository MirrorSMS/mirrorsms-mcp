import { PieceAuth } from '@activepieces/pieces-framework';
import { mirrorSmsApi } from './common';

export const mirrorSmsAuth = PieceAuth.SecretText({
  displayName: 'API Key',
  description: `To get your MirrorSMS API key:
1. Sign in at https://mirrorsms.com/app
2. Open the **API** page (https://mirrorsms.com/app#/api)
3. Click **Create API key** and copy the key (it starts with \`sfk_\`)

API keys are read-only: they can read synced SMS messages and devices but cannot change your account.`,
  required: true,
  validate: async ({ auth }) => {
    try {
      await mirrorSmsApi.listDevices({ apiKey: auth });
      return { valid: true };
    } catch (error) {
      return {
        valid: false,
        error: error instanceof Error ? error.message : 'Invalid API key.',
      };
    }
  },
});
