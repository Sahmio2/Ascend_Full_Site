import { z } from 'zod';
import { ApiError } from './http';
import type { EligibilityStatus, Prisma } from '../generated/prisma/client';

const answer = (max: number, message: string) => z.string().trim().min(1, message).max(max);

// Lengths match the RegistrantScreening columns, so valid answers always fit.
export const registrationAnswers = z.object({
  firstName: answer(64, 'First name is required'),
  whatsappNumber: answer(32, 'WhatsApp number is required').min(3, 'WhatsApp number is required'),
  mainGoal: answer(64, 'Physique goal is required'),
  gymExperience: answer(64, 'Gym experience is required'),
  trainingLocation: answer(64, 'Training location is required'),
  daysPerWeek: answer(32, 'Training days per week is required'),
  ageRange: answer(32, 'Age range is required'),
  medicalClearance: answer(32, 'Medical clearance status is required'),
  readySevenDays: answer(16, 'Readiness confirmation is required'),
});
export type RegistrationAnswers = z.infer<typeof registrationAnswers>;

export function assertOldEnough(answers: RegistrationAnswers) {
  if (answers.ageRange === 'Under 16') throw new ApiError(403, 'UNDER_16');
}

export function eligibilityFor(answers: RegistrationAnswers): EligibilityStatus {
  if (answers.medicalClearance === 'Yes' || answers.medicalClearance === 'Unsure') return 'SAFETY_HOLD';
  if (['Home without equipment', 'No reliable training space yet'].includes(answers.trainingLocation)) return 'EQUIPMENT_HOLD';
  if (answers.readySevenDays !== 'Yes') return 'NOT_READY';
  if (answers.ageRange === '16–17' || answers.ageRange === '16-17') return 'GUARDIAN_PENDING';
  return 'CLEAR';
}

/** Call only once the person has proved they own the account's email address. */
export async function saveRegistration(tx: Prisma.TransactionClient, userId: string, answers: RegistrationAnswers) {
  const data = { ...answers, eligibility: eligibilityFor(answers) };
  await tx.registrantScreening.upsert({ where: { userId }, create: { ...data, userId }, update: data });
}
