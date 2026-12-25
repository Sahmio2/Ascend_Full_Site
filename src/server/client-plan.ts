import { cache } from 'react';
import { redirect } from 'next/navigation';
import { db } from './db';
import { ApiError } from './http';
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
    firstName: user.screening?.firstName || user.email.split('@')[0],
    /** Null for a plan from the earlier Coach Studio, which these pages cannot show. */
    plan: plan && { training: plan.training, nutrition: plan.nutrition },
  };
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
