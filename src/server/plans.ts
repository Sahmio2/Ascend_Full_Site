import { z } from 'zod';
import { db } from './db';
import { ApiError } from './http';
import { openHolds } from './holds';
import { DAYS, LIMITS, MEALS, planProblems, type Plan } from '../features/ascend/coach/plan';
import type { Prisma, ProgrammeDraft } from '../generated/prisma/client';

const name = z.string().max(LIMITS.name);
const value = z.string().max(LIMITS.value);

const trainingSchema = z.array(z.object({
  day: z.string(),
  focus: name,
  exercises: z.array(z.object({ name, muscle: value, sets: value, reps: value, rest: value, swap: name })).max(LIMITS.items),
})).length(DAYS.length).refine(days => days.every(({ day }, index) => day === DAYS[index]), 'The days are out of order');

const nutritionSchema = z.array(z.object({
  meal: z.string(),
  foods: z.array(z.object({ name, weighed: value, grams: value, swap: name })).max(LIMITS.items),
})).length(MEALS.length).refine(meals => meals.every(({ meal }, index) => meal === MEALS[index]), 'The meals are out of order');

/** When the draft being changed was last saved, or null for a new draft. A mismatch means it changed somewhere else. */
const savedAt = z.iso.datetime().nullable();

export const savePlanSchema = z.object({
  savedAt,
  plan: z.object({ training: trainingSchema, nutrition: nutritionSchema, notes: z.string().max(LIMITS.notes) }),
});
export const publishPlanSchema = z.object({
  savedAt: z.iso.datetime(),
  checks: z.object({ exercises: z.literal(true), meals: z.literal(true), health: z.literal(true) }),
});

/** Null for a plan from the earlier Coach Studio, which was stored differently. Those rows are left as they are. */
export function readPlan(row: ProgrammeDraft): Plan | null {
  const training = trainingSchema.safeParse(row.trainingJson);
  const nutrition = nutritionSchema.safeParse(row.nutritionJson);
  return training.success && nutrition.success ? { training: training.data, nutrition: nutrition.data, notes: row.coachNotes ?? '' } : null;
}

export interface ClientPlans {
  draft: { version: number; savedAt: string; plan: Plan } | null;
  /** `plan` is null when it cannot be shown here. */
  live: { version: string; publishedAt: string; plan: Plan | null } | null;
  nextVersion: number;
}

function describePlans(rows: ProgrammeDraft[]): ClientPlans {
  const nextVersion = rows.filter(row => row.publishedAt).length + 1;
  const draft = rows.flatMap(row => {
    const plan = row.publishedAt ? null : readPlan(row);
    return plan ? [{ version: nextVersion, savedAt: row.updatedAt.toISOString(), plan }] : [];
  })[0] ?? null;
  const live = rows.find(row => row.isPublished && row.publishedAt);
  return {
    draft,
    live: live ? { version: live.version, publishedAt: live.publishedAt!.toISOString(), plan: readPlan(live) } : null,
    nextVersion,
  };
}

const newestFirst = { orderBy: { createdAt: 'desc' } } as const;

export const getPlans = async (clientId: string) =>
  describePlans(await db().programmeDraft.findMany({ where: { clientUserId: clientId }, ...newestFirst }));

/** Runs one change at a time for each client, and only while a plan may be written for them. */
async function changePlan(clientId: string, change: (tx: Prisma.TransactionClient, rows: ProgrammeDraft[], assessmentUpdatedAt: Date) => Promise<void>) {
  await db().$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM User WHERE id = ${clientId} FOR UPDATE`;
    const client = await tx.user.findUnique({
      where: { id: clientId },
      include: { screening: true, assessment: true, programmes: newestFirst },
    });
    if (!client || client.role !== 'CLIENT') throw new ApiError(404, 'CLIENT_NOT_FOUND');
    if (openHolds(client).length) throw new ApiError(409, 'CLIENT_ON_HOLD');
    const { assessment } = client;
    if (!assessment || !['SUBMITTED', 'APPROVED'].includes(assessment.status)) throw new ApiError(409, 'ASSESSMENT_NOT_SUBMITTED');
    await change(tx, client.programmes, assessment.updatedAt);
  });
  return getPlans(clientId);
}

export const savePlan = (clientId: string, { plan, savedAt }: z.infer<typeof savePlanSchema>) =>
  changePlan(clientId, async (tx, rows) => {
    const current = rows.find(row => !row.publishedAt && readPlan(row));
    if ((current?.updatedAt.toISOString() ?? null) !== savedAt) throw new ApiError(409, 'PLAN_CHANGED');
    const data = { trainingJson: plan.training, nutritionJson: plan.nutrition, coachNotes: plan.notes };
    if (current) await tx.programmeDraft.update({ where: { id: current.id }, data });
    else await tx.programmeDraft.create({ data: { ...data, clientUserId: clientId, version: 'Draft' } });
  });

/** Publishing approves the assessment, which is what opens the plan to the client. */
export const publishPlan = (clientId: string, { savedAt }: z.infer<typeof publishPlanSchema>) =>
  changePlan(clientId, async (tx, rows, assessmentUpdatedAt) => {
    const draft = rows.find(row => !row.publishedAt && readPlan(row));
    if (draft?.updatedAt.toISOString() !== savedAt) throw new ApiError(409, 'PLAN_CHANGED');
    if (planProblems(readPlan(draft)!).length) throw new ApiError(400, 'PLAN_NOT_READY');

    // Matching on updatedAt refuses to publish if the client's answers changed at the same moment.
    const approved = await tx.clientAssessment.updateMany({
      where: { userId: clientId, status: { in: ['SUBMITTED', 'APPROVED'] }, updatedAt: assessmentUpdatedAt },
      data: { status: 'APPROVED' },
    });
    if (!approved.count) throw new ApiError(409, 'ANSWERS_CHANGED');
    await tx.programmeDraft.updateMany({ where: { clientUserId: clientId, isPublished: true }, data: { isPublished: false } });
    await tx.programmeDraft.update({
      where: { id: draft.id },
      data: { isPublished: true, publishedAt: new Date(), version: String(rows.filter(row => row.publishedAt).length + 1) },
    });
  });
