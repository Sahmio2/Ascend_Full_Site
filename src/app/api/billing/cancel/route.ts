import { db } from '@/server/db';
import { requireUser } from '@/server/auth';
import { handler, json, ApiError, assertOrigin } from '@/server/http';
import { disablePaystackSubscription } from '@/server/paystack';

export const POST = handler(async (request: Request) => {
  assertOrigin(request);
  const userId = await requireUser(request);
  const prisma = db();

  const membership = await prisma.membership.findUnique({
    where: { userId },
  });

  if (!membership) {
    throw new ApiError(404, 'MEMBERSHIP_NOT_FOUND');
  }

  // A client whose last payment failed must also be able to stop the next attempt.
  if (membership.status !== 'ACTIVE_RENEWING' && membership.status !== 'PAYMENT_ACTION_REQUIRED') {
    throw new ApiError(400, 'MEMBERSHIP_NOT_ACTIVE_RENEWING');
  }

  // Never record a cancellation that Paystack has not confirmed: the client could still be charged.
  if (!membership.paystackSubscriptionCode) {
    console.error(`[BILLING] No Paystack subscription is saved for membership ${membership.id}, so it cannot be cancelled here.`);
    throw new ApiError(409, 'SUBSCRIPTION_NOT_LINKED');
  }
  try {
    await disablePaystackSubscription(
      membership.paystackSubscriptionCode,
      membership.paystackEmailToken || undefined
    );
  } catch {
    console.error(`[BILLING] Paystack did not confirm cancellation for membership ${membership.id}.`);
    throw new ApiError(502, 'CANCELLATION_NOT_CONFIRMED');
  }

  const updated = await prisma.membership.update({
    where: { userId },
    data: {
      status: 'NON_RENEWING',
      cancelAtPeriodEnd: true,
      cancelledAt: new Date(),
    },
  });

  return json({
    status: updated.status,
    cancelAtPeriodEnd: updated.cancelAtPeriodEnd,
    paidThrough: updated.paidThrough,
    message: 'Subscription renewal cancelled. Paid access remains active until the end of your billing cycle.',
  });
});
