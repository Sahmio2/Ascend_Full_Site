import { cache } from 'react';
import { redirect } from 'next/navigation';
import { db } from './db';
import { ApiError, assertOrigin } from './http';
import { canReadPublishedProgramme, requireUser } from './auth';
import { readPlan } from './plans';

/** What a client may see of their published plan, or null if they may not open one. Sahmi's private notes stay out. */
export async function publishedPlanFor(userId: string) {
  const user = await db().user.findUnique({
    where: { id: userId },
    include: {
      screening: true, membership: true, assessment: { select: { status: true } },
      programmes: { where: { isPublished: true, publishedAt: { not: null } }, orderBy: { publishedAt: 'desc' }, take: 1 },
    },
  });
  const row = user?.programmes[0];
  if (!user || !row || !canReadPublishedProgramme(user.role, user.membership, user.screening, user.assessment?.status)) return null;
  const plan = readPlan(row);
  return {
    userId,
    programmeId: row.id,
    version: row.version,
    publishedAt: row.publishedAt!,
    messagesLeft: user.membership?.priorityMessagesRemaining ?? 0,
    firstName: user.screening?.firstName || user.email.split('@')[0],
    /** Null for a plan from the earlier Coach Studio, which these pages cannot show. */
    plan: plan && { training: plan.training, nutrition: plan.nutrition },
  };
}

export type PortalClient = NonNullable<Awaited<ReturnType<typeof publishedPlanFor>>>;
export type PlanClient = PortalClient & { plan: NonNullable<PortalClient['plan']> };

/** For the portal's API: a signed-in client with a published plan they may use now. */
export async function requirePlanClient(request: Request): Promise<PlanClient> {
  if (request.method !== 'GET') assertOrigin(request);
  const client = await publishedPlanFor(await requireUser(request));
  if (!client?.plan) throw new ApiError(403, 'COACHING_ACCESS_REQUIRED');
  return { ...client, plan: client.plan };
}

/** For the portal pages. Sends anyone who may not open a plan to the page that explains why. */
export const getPortalClient = cache(async () => {
  let userId: string;
  try {
    userId = await requireUser();
  } catch (error) {
    if (error instanceof ApiError) redirect('/login');
    throw error;
  }
  return await publishedPlanFor(userId) ?? redirect('/account');
});

/** For the pages inside the portal. A plan in the older format is explained on the first page. */
export async function getPlanClient(): Promise<PlanClient> {
  const client = await getPortalClient();
  return client.plan ? { ...client, plan: client.plan } : redirect('/client');
}
