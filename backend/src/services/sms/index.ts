import { getEnv } from '../../config/env.js';
import { MockSmsProvider } from './mockSmsProvider.js';
import { TwilioSmsProvider } from './twilioSmsProvider.js';
import type { SmsProvider } from './types.js';

export type { SmsMessage, SmsProvider, SmsSendResult } from './types.js';
export { MockSmsProvider } from './mockSmsProvider.js';

let provider: SmsProvider | undefined;

/** Provider chosen by SMS_PROVIDER. No fallback: an unusable configuration fails loudly. */
export function getSmsProvider(): SmsProvider {
  if (!provider) {
    const env = getEnv();
    if (env.SMS_PROVIDER === 'twilio') {
      // env validation guarantees these are present when SMS_PROVIDER=twilio.
      provider = new TwilioSmsProvider({
        accountSid: env.TWILIO_ACCOUNT_SID ?? '',
        authToken: env.TWILIO_AUTH_TOKEN ?? '',
        fromNumber: env.TWILIO_FROM_NUMBER ?? '',
      });
    } else {
      provider = new MockSmsProvider(env.NODE_ENV);
    }
  }
  return provider;
}

/** Test hook: replace the provider (only when NODE_ENV=test). */
export function setSmsProviderForTesting(replacement: SmsProvider | undefined): void {
  if (getEnv().NODE_ENV !== 'test') throw new Error('setSmsProviderForTesting is test-only');
  provider = replacement;
}
