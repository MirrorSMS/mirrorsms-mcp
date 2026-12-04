import { createPiece, PieceCategory } from '@activepieces/pieces-framework';
import { createCustomApiCallAction } from '@activepieces/pieces-common';
import { mirrorSmsAuth } from './lib/auth';
import { MIRRORSMS_BASE_URL } from './lib/common';
import { getLatestCodeAction } from './lib/actions/get-latest-code';
import { listMessagesAction } from './lib/actions/list-messages';
import { waitForMessageAction } from './lib/actions/wait-for-message';
import { listDevicesAction } from './lib/actions/list-devices';
import { newSmsTrigger } from './lib/triggers/new-sms';

export const mirrorsms = createPiece({
  displayName: 'MirrorSMS',
  description:
    'Sync SMS from your phone to the cloud and read verification codes (OTP) in your automations.',
  auth: mirrorSmsAuth,
  minimumSupportedRelease: '0.36.1',
  logoUrl: 'https://mirrorsms.com/assets/icon-512.png',
  categories: [PieceCategory.COMMUNICATION, PieceCategory.DEVELOPER_TOOLS],
  authors: ['MirrorSMS'],
  actions: [
    getLatestCodeAction,
    listMessagesAction,
    waitForMessageAction,
    listDevicesAction,
    createCustomApiCallAction({
      auth: mirrorSmsAuth,
      baseUrl: () => `${MIRRORSMS_BASE_URL}/api/v1`,
      authMapping: async (auth) => ({
        Authorization: `Bearer ${auth.secret_text}`,
      }),
    }),
  ],
  triggers: [newSmsTrigger],
});
