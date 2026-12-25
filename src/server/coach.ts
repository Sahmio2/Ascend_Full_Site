import { redirect } from 'next/navigation';
import { db } from './db';
import { requireCoach } from './auth';
import { ApiError } from './http';
import { openHolds } from './holds';
import {
  currentAnswers,
  sections,
  visibleQuestions,
  type Answers,
  type MixedAnswer,
} from '../features/ascend/public-apply/assessment/assessmentData';

/** For pages: anyone who is not signed in as the coach goes to the coach sign-in. */
export async function coachPage() {
  try {
    return await requireCoach();
  } catch (error) {
    if (error instanceof ApiError) redirect('/coach/login');
    throw error;
  }
}

const isObject = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

export async function listClients() {
  const users = await db().user.findMany({
    where: { role: 'CLIENT', OR: [{ screening: { isNot: null } }, { assessment: { isNot: null } }] },
    include: { screening: true, assessment: true },
    orderBy: { createdAt: 'desc' },
  });
  const clients = users.map(user => {
    const holds = openHolds(user);
    const submittedAt = user.assessment?.submittedAt ?? null;
    const group = holds.some(hold => hold.canResolve) ? 'decision' as const : submittedAt && !holds.length ? 'submitted' as const : 'waiting' as const;
    return {
      id: user.id,
      name: user.screening?.firstName || user.email,
      email: user.email,
      goal: user.screening?.mainGoal ?? null,
      holds,
      submittedAt,
      dueAt: user.assessment?.deliveryDueAt ?? null,
      started: Boolean(user.assessment),
      group,
    };
  });
  // The plan that is due first comes first, then the newest registrations.
  const due = (client: { dueAt: Date | null }) => client.dueAt?.getTime() ?? Number.MAX_SAFE_INTEGER;
  return clients.sort((a, b) => due(a) - due(b));
}

function answerText(value: unknown): { selected: string[]; text: string } {
  if (Array.isArray(value)) return { selected: value, text: '' };
  if (isObject(value)) return { selected: (value as MixedAnswer).selected ?? [], text: (value as MixedAnswer).text ?? '' };
  return { selected: [], text: String(value) };
}

export async function getClient(id: string) {
  const user = await db().user.findUnique({
    where: { id },
    include: {
      screening: true,
      membership: true,
      assessment: { include: { stages: true } },
      holdReviews: { orderBy: { createdAt: 'desc' } },
    },
  });
  if (!user || user.role !== 'CLIENT') return null;

  const stages = user.assessment?.stages ?? [];
  const codes: string[] = sections.map(section => section.code);
  const answers: Answers = currentAnswers(Object.assign({}, ...stages.filter(stage => codes.includes(stage.stageCode)).map(stage => stage.data)));
  const visible = visibleQuestions(answers).filter(question => !question.confirm);

  return {
    id: user.id,
    name: user.screening?.firstName || user.email,
    email: user.email,
    screening: user.screening,
    paidThrough: user.membership?.paidThrough ?? null,
    submittedAt: user.assessment?.submittedAt ?? null,
    dueAt: user.assessment?.deliveryDueAt ?? null,
    /** Submitted before the five-stage version, whose questions these answers do not match. */
    earlierVersion: Boolean(user.assessment?.submittedAt) && !stages.some(stage => codes.includes(stage.stageCode)),
    sections: sections.map((section, index) => ({
      name: section.name,
      answers: visible.filter(question => question.section === index).map(question => ({
        id: question.id,
        prompt: question.prompt,
        answer: question.id in answers ? answerText(answers[question.id]) : null,
      })),
    })),
    holds: openHolds(user),
    holdReviews: user.holdReviews,
  };
}
