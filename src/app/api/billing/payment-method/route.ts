import { db } from '@/server/db';
import { requireUser } from '@/server/auth';
import { handler, json, ApiError, assertOrigin } from '@/server/http';
import { createCardUpdateLink } from '@/server/paystack';
import { canUpdateCard } from '@/server/subscription';

export const POST = handler(async (request: Request) => {
  assertOrigin(request);
  const userId = await requireUser(request);
  const membership = await db().membership.findUnique({ where: { userId } });
  if (!membership?.paystackSubscriptionCode || !canUpdateCard(membership)) {
    throw new ApiError(409, 'NO_SUBSCRIPTION_TO_UPDATE');
  }

  try {
    return json({ url: await createCardUpdateLink(membership.paystackSubscriptionCode) });
  } catch {
    throw new ApiError(502, 'PAYSTACK_UNAVAILABLE');
  }
});
