import { db } from '@/server/db';
import { assessmentAccess, requireUser } from '@/server/auth';
import { handler, json, body, assertOrigin, ApiError } from '@/server/http';
import { z } from 'zod';
import type { Prisma } from '@/generated/prisma/client';
import {
  currentAnswers,
  missingAnswers,
  questions,
  safetyFlags,
  sections,
  type Answers,
} from '@/features/ascend/public-apply/assessment/assessmentData';

export const runtime = 'nodejs';

const sectionCodes: string[] = sections.map(section => section.code);

function calculateFiveBusinessDays(startDate = new Date()): Date {
  const result = new Date(startDate);
  let daysAdded = 0;
  while (daysAdded < 5) {
    result.setDate(result.getDate() + 1);
    const day = result.getDay();
    if (day !== 0 && day !== 6) {
      // Not Saturday (6) or Sunday (0)
      daysAdded++;
    }
  }
  return result;
}

export const GET = handler(async (request: Request) => {
  const userId = await requireUser(request);
  if (!(await assessmentAccess(userId)).allowed) throw new ApiError(403, "ASSESSMENT_ACCESS_REQUIRED");
  const prisma = db();

  const assessment = await prisma.clientAssessment.findUnique({
    where: { userId },
    include: { stages: true },
  });

  // Answers to the earlier nine-stage questions stay stored, but this version does not ask them.
  const answers: Answers = {};
  if (assessment?.stages) {
    for (const stage of assessment.stages) {
      if (sectionCodes.includes(stage.stageCode) && stage.data && typeof stage.data === 'object') {
        Object.assign(answers, stage.data);
      }
    }
  }

  const isSubmitted =
    assessment?.status === 'SUBMITTED' ||
    assessment?.status === 'APPROVED' ||
    assessment?.status === 'SAFETY_HELD';

  return json({
    ok: true,
    assessment: assessment
      ? {
          id: assessment.id,
          status: assessment.status,
          isSubmitted,
          submittedAt: assessment.submittedAt,
          deliveryDueAt: assessment.deliveryDueAt,
        }
      : null,
    answers,
  });
});

export const POST = handler(async (request: Request) => {
  assertOrigin(request);
  const userId = await requireUser(request);
  if (!(await assessmentAccess(userId)).allowed) throw new ApiError(403, "ASSESSMENT_ACCESS_REQUIRED");
  const raw = await body(request, 256 * 1024);
  const prisma = db();

  const { answers: sent, isSubmitted } = z
    .object({
      answers: z.record(z.string(), z.unknown()),
      isSubmitted: z.boolean().optional().default(false),
    })
    .parse(raw);

  if (isSubmitted && missingAnswers(sent).length) throw new ApiError(400, 'ASSESSMENT_INCOMPLETE');

  const answers = currentAnswers(sent);
  const safetyReasons = safetyFlags(answers);
  const hasSafetyFlag = safetyReasons.length > 0;

  const existing = await prisma.clientAssessment.findUnique({
    where: { userId },
  });

  const now = new Date();
  const previouslySubmitted = Boolean(existing?.submittedAt);
  const alreadyApproved = existing?.status === 'APPROVED';

  const deliveryDueAt = isSubmitted
    ? previouslySubmitted && existing?.deliveryDueAt
      ? existing.deliveryDueAt
      : calculateFiveBusinessDays(now)
    : undefined;

  // After submission, only a safety answer Sahmi has not seen yet reopens the review, even once a plan is approved.
  const seenFlags = existing?.safetyFlags as { reasons?: unknown } | null | undefined;
  const seenReasons = Array.isArray(seenFlags?.reasons) ? seenFlags.reasons : [];
  const hasNewSafetyReason = safetyReasons.some(reason => !seenReasons.includes(reason));

  const status = existing && previouslySubmitted
    ? hasNewSafetyReason
      ? 'SAFETY_HELD'
      : existing.status
    : alreadyApproved
    ? 'APPROVED'
    : isSubmitted
    ? hasSafetyFlag
      ? 'SAFETY_HELD'
      : 'SUBMITTED'
    : existing?.status === 'SUBMITTED' || existing?.status === 'SAFETY_HELD'
    ? existing.status
    : 'IN_PROGRESS';

  const submittedAt = isSubmitted
    ? previouslySubmitted && existing?.submittedAt
      ? existing.submittedAt
      : now
    : existing?.submittedAt;

  const assessment = await prisma.clientAssessment.upsert({
    where: { userId },
    update: {
      status,
      safetyFlags: hasSafetyFlag
        ? { flagged: true, recordedAt: now.toISOString(), reasons: safetyReasons }
        : undefined,
      ...(isSubmitted ? { submittedAt, deliveryDueAt } : {}),
    },
    create: {
      userId,
      status,
      safetyFlags: hasSafetyFlag
        ? { flagged: true, recordedAt: now.toISOString(), reasons: safetyReasons }
        : undefined,
      ...(isSubmitted ? { submittedAt, deliveryDueAt } : {}),
    },
  });

  // Save every section, so an answer that no longer applies is removed from it.
  for (const [index, { code }] of sections.entries()) {
    const data = Object.fromEntries(
      questions.filter(question => question.section === index && question.id in answers).map(question => [question.id, answers[question.id]])
    ) as Prisma.InputJsonObject;
    const saved = { data, completedAt: isSubmitted ? now : undefined };
    await prisma.assessmentStageData.upsert({
      where: { assessmentId_stageCode: { assessmentId: assessment.id, stageCode: code } },
      update: saved,
      create: { assessmentId: assessment.id, stageCode: code, ...saved },
    });
  }

  return json({
    ok: true,
    assessment: {
      id: assessment.id,
      status: assessment.status,
      deliveryDueAt: assessment.deliveryDueAt,
      hasSafetyFlag,
    },
  });
});
