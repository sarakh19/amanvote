export interface SmsMessage {
  /** E.164 recipient. */
  to: string;
  /** May contain credentials or codes: never log or persist it. */
  body: string;
}

export interface SmsSendResult {
  providerMessageId: string | null;
}

export interface SmsProvider {
  readonly name: 'mock' | 'twilio';
  /** Resolves when the provider accepted the message; rejects on failure. */
  send(message: SmsMessage): Promise<SmsSendResult>;
}
