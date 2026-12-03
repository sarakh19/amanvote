import { randomUUID } from 'node:crypto';
import { maskPhone } from '../../utils/phone.js';
import type { SmsMessage, SmsProvider, SmsSendResult } from './types.js';

const OUTBOX_LIMIT = 100;

/**
 * Development/test provider: never sends a real SMS and never logs message bodies.
 * Refuses to run in production (env validation also rejects SMS_PROVIDER=mock there).
 * When NODE_ENV=test, messages are kept in process memory only, so automated tests can read codes.
 */
export class MockSmsProvider implements SmsProvider {
  readonly name = 'mock' as const;
  readonly #keepOutbox: boolean;
  readonly #outbox: SmsMessage[] = [];

  constructor(nodeEnv: 'development' | 'test' | 'production') {
    if (nodeEnv === 'production') {
      throw new Error('Mock SMS provider is not allowed in production');
    }
    this.#keepOutbox = nodeEnv === 'test';
  }

  async send(message: SmsMessage): Promise<SmsSendResult> {
    if (this.#keepOutbox) {
      this.#outbox.push({ ...message });
      if (this.#outbox.length > OUTBOX_LIMIT) this.#outbox.shift();
    }
    console.info(`[sms:mock] message accepted for ${maskPhone(message.to)} (body withheld)`);
    return { providerMessageId: `mock-${randomUUID()}` };
  }

  /** Test-only view of accepted messages (empty outside NODE_ENV=test). */
  outbox(): readonly SmsMessage[] {
    return this.#outbox;
  }
}
