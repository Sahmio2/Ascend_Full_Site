import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { db } from './db';
import { tokenHash } from './auth';
import { whatsappNumber } from '../features/ascend/whatsapp';
import type { EligibilityStatus, Prisma } from '../generated/prisma/client';

const PENDING_TTL_MS = 60 * 60 * 1000;

export const screeningSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required').max(64),
  whatsappNumber: z.string().max(32).transform((value, context) => {
    const number = whatsappNumber(value);
    if (number) return number;
    context.addIssue({ code: 'custom', message: 'A valid WhatsApp number is required' });
    return z.NEVER;
  }),
  email: z.string().email('Valid email address is required').max(191),
  mainGoal: z.string().min(1, 'Physique goal is required').max(64),
  gymExperience: z.string().min(1, 'Gym experience is required').max(64),
  trainingLocation: z.string().min(1, 'Training location is required').max(64),
  daysPerWeek: z.string().min(1, 'Training days per week is required').max(32),
  ageRange: z.string().min(1, 'Age range is required').max(32),
  medicalClearance: z.string().min(1, 'Medical clearance status is required').max(32),
  readySevenDays: z.string().min(1, 'Readiness confirmation is required').max(16),
});

const answersSchema = screeningSchema.omit({ email: true });
export type ScreeningAnswers = z.infer<typeof answersSchema>;

const MINOR_AGE_RANGES = ['Under 16', 'under_16', '16–17', '16-17', '16_17'];
const needsClearance = (answer: string) => answer === 'Yes' || answer === 'Unsure';

/** Every hold the answers call for, in the order they are reviewed. */
export function eligibilityHolds(answers: ScreeningAnswers): EligibilityStatus[] {
  const holds: EligibilityStatus[] = [];
  if (answers.ageRange === 'Under 16' || answers.ageRange === 'under_16') holds.push('UNDER_16');
  if (needsClearance(answers.medicalClearance)) holds.push('SAFETY_HOLD');
  if (answers.trainingLocation === 'Home without equipment' ||
    answers.trainingLocation === 'No reliable training space yet') holds.push('EQUIPMENT_HOLD');
  if (answers.readySevenDays !== 'Yes') holds.push('NOT_READY');
  if (!holds.includes('UNDER_16') && MINOR_AGE_RANGES.includes(answers.ageRange)) holds.push('GUARDIAN_PENDING');
  return holds;
}

export function evaluateEligibility(answers: ScreeningAnswers): EligibilityStatus {
  return eligibilityHolds(answers)[0] ?? 'CLEAR';
}

/** Resolving one hold moves to the next one the answers call for, so it never clears the others. */
export function eligibilityAfterResolving(answers: ScreeningAnswers, resolved: EligibilityStatus): EligibilityStatus {
  const holds = eligibilityHolds(answers);
  return holds[holds.indexOf(resolved) + 1] ?? 'CLEAR';
}

/** Stores answers without touching any account. The token goes only to the browser that submitted them. */
export async function savePendingRegistration(email: string, answers: ScreeningAnswers) {
  const now = new Date();
  const token = randomBytes(32).toString('hex');
  await db().pendingRegistration.deleteMany({ where: { expiresAt: { lte: now } } });
  await db().pendingRegistration.create({
    data: {
      tokenHash: tokenHash(token),
      identifier: email,
      answers,
      expiresAt: new Date(now.getTime() + PENDING_TTL_MS),
    },
  });
  return token;
}

/**
 * Applies answers after their email address has been verified.
 * Registering again can add a safety or age restriction but can never remove one.
 */
export async function applyPendingRegistration(
  tx: Prisma.TransactionClient,
  { token, email, userId }: { token: string; email: string; userId: string },
) {
  const where = { tokenHash: tokenHash(token) };
  const pending = await tx.pendingRegistration.findUnique({ where });
  if (!pending || pending.identifier !== email || pending.expiresAt <= new Date()) return false;

  const claimed = await tx.pendingRegistration.deleteMany({ where });
  if (!claimed.count) return false;

  const answers = answersSchema.parse(pending.answers);
  const existing = await tx.registrantScreening.findUnique({ where: { userId } });
  if (existing) {
    if (needsClearance(existing.medicalClearance)) answers.medicalClearance = existing.medicalClearance;
    if (MINOR_AGE_RANGES.includes(existing.ageRange)) answers.ageRange = existing.ageRange;
  }
  let eligibility = evaluateEligibility(answers);
  // Holds set outside the form, such as by a reviewer, also survive.
  if (existing && ['UNDER_16', 'SAFETY_HOLD', 'GUARDIAN_PENDING'].includes(existing.eligibility) &&
    eligibility !== 'UNDER_16' && eligibility !== 'SAFETY_HOLD') {
    eligibility = existing.eligibility;
  }

  await tx.registrantScreening.upsert({
    where: { userId },
    create: { ...answers, userId, eligibility },
    update: { ...answers, eligibility },
  });
  return true;
}
