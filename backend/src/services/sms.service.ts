import type { SmsPurpose } from '@prisma/client';
import { getPrisma } from '../config/prisma.js';
import { smsDeliveryFailed } from '../utils/errors.js';
import { getSmsProvider } from './sms/index.js';

/** Logs only a provider error code or class name: Twilio messages can echo phone numbers. */
function describeProviderError(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code: unknown }).code;
    if (typeof code === 'number' || typeof code === 'string') return `code=${code}`;
  }
  return error instanceof Error ? error.name : 'unknown';
}

/**
 * Sends one SMS and tracks it in SmsDelivery (QUEUED → SENT | FAILED). The message body is never
 * persisted or logged. Throws 502 SMS_DELIVERY_FAILED when the provider does not accept it.
 */
export async function deliverSms(params: {
  userId: string;
  to: string;
  purpose: SmsPurpose;
  body: string;
}): Promise<void> {
  const prisma = getPrisma();
  const provider = getSmsProvider();
  const delivery = await prisma.smsDelivery.create({
    data: { userId: params.userId, purpose: params.purpose, status: 'QUEUED' },
    select: { id: true },
  });

  let providerMessageId: string | null;
  try {
    ({ providerMessageId } = await provider.send({ to: params.to, body: params.body }));
  } catch (error) {
    console.error(
      `[sms] delivery failed purpose=${params.purpose} provider=${provider.name} ${describeProviderError(error)}`,
    );
    await prisma.smsDelivery
      .update({ where: { id: delivery.id }, data: { status: 'FAILED' } })
      .catch(() => undefined);
    throw smsDeliveryFailed();
  }

  await prisma.smsDelivery.update({
    where: { id: delivery.id },
    data: { status: 'SENT', providerMessageId },
  });
}
