import { db } from './db';
import type { Membership } from '../generated/prisma/client';

/** Only a subscription Paystack will charge again has a card to change. */
export const canUpdateCard = (membership: Pick<Membership, 'status' | 'paystackSubscriptionCode'> | null) =>
  Boolean(membership?.paystackSubscriptionCode &&
    (membership.status === 'ACTIVE_RENEWING' || membership.status === 'PAYMENT_ACTION_REQUIRED'));

/**
 * Paystack sends the subscription code separately from the first payment.
 * Without it a client can neither change their card nor stop renewal at Paystack.
 */
export async function saveSubscription(data: Record<string, unknown>) {
  const customer = data.customer as { email?: string; customer_code?: string } | undefined;
  const code = data.subscription_code;
  if (typeof code !== 'string' || !customer?.email || !customer.customer_code) return;

  const user = await db().user.findUnique({
    where: { email: customer.email.trim().toLowerCase() },
    include: { membership: true },
  });
  if (!user) return;
  // Can arrive before the payment does. Failing makes Paystack send it again later.
  if (!user.membership?.paystackCustomerCode) throw new Error('SUBSCRIPTION_BEFORE_PAYMENT');
  if (user.membership.paystackCustomerCode !== customer.customer_code) return;

  await db().membership.update({
    where: { userId: user.id },
    data: {
      paystackSubscriptionCode: code,
      ...(typeof data.email_token === 'string' ? { paystackEmailToken: data.email_token } : {}),
    },
  });
}
