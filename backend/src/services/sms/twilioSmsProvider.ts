import twilio from 'twilio';
import type { SmsMessage, SmsProvider, SmsSendResult } from './types.js';

export interface TwilioConfig {
  accountSid: string;
  authToken: string;
  fromNumber: string;
}

/** Statuses Twilio may return synchronously that mean the message will not be delivered. */
const REJECTED_STATUSES = new Set(['failed', 'undelivered', 'canceled']);

export class TwilioSmsProvider implements SmsProvider {
  readonly name = 'twilio' as const;
  readonly #client: ReturnType<typeof twilio>;
  readonly #from: string;

  constructor(config: TwilioConfig) {
    this.#client = twilio(config.accountSid, config.authToken);
    this.#from = config.fromNumber;
  }

  async send({ to, body }: SmsMessage): Promise<SmsSendResult> {
    const message = await this.#client.messages.create({ to, from: this.#from, body });
    if (REJECTED_STATUSES.has(message.status)) {
      throw new Error(`Twilio rejected message (status ${message.status})`);
    }
    return { providerMessageId: message.sid };
  }
}
