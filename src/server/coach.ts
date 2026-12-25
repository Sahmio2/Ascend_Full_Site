import { redirect } from 'next/navigation';
import { db } from './db';
import { requireCoach } from './auth';
import { ApiError } from './http';
import { openHolds } from './holds';
import { getPlans } from './plans';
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
    include: {
      screening: true,
      assessment: true,
      programmes: { select: { isPublished: true, publishedAt: true } },
      priorityMessages: { where: { repliedAt: null }, select: { body: true }, orderBy: { createdAt: 'desc' } },
      workoutSessions: {
        where: { reports: { some: { kind: 'PAIN', reviewedAt: null } } },
        select: { reports: { where: { kind: 'PAIN', reviewedAt: null }, select: { exerciseName: true, body: true } } },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
  const clients = users.map(user => {
    const holds = openHolds(user);
    const submittedAt = user.assessment?.submittedAt ?? null;
    const published = user.programmes.some(programme => programme.isPublished);
    const group = holds.some(hold => hold.canResolve) ? 'decision' as const
      : !submittedAt || holds.length ? 'waiting' as const
      : published && user.assessment?.status === 'APPROVED' ? 'active' as const
      : 'submitted' as const;
    return {
      id: user.id,
      name: user.screening?.firstName || user.email,
      email: user.email,
      goal: user.screening?.mainGoal ?? null,
      registration: user.screening && {
        experience: user.screening.gymExperience,
        location: user.screening.trainingLocation,
        days: user.screening.daysPerWeek,
      },
      holds,
      /** A plan was published before, even if a changed health answer has paused it since. */
      published,
      draftStarted: user.programmes.some(programme => !programme.publishedAt),
      submittedAt,
      dueAt: user.assessment?.deliveryDueAt ?? null,
      started: Boolean(user.assessment),
      group,
      pain: user.workoutSessions.flatMap(session => session.reports),
      messages: user.priorityMessages.map(message => message.body),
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

export interface ToldFact { label: string; answers: string[] }

const trainingFacts: [string, string[]][] = [
  ['Health', ['HS01', 'HS01-categories', 'HS01-A-location', 'HS01-A-severity', 'HS01-A-red', 'HS01-A-advice', 'HS01-surgery', 'HS01-B-advice', 'HS01-C-advice', 'HS01-other']],
  ['Experience', ['TR01', 'TR01-break', 'TR01-routine']],
  ['Trains at', ['TR02', 'TR02-equipment']],
  ['Can train on', ['TR03', 'TR03-fallback', 'TR04']],
  ['Exercises they named', ['TR05']],
  ['Wants to develop', ['BG04']],
];
const mealFacts: [string, string[]][] = [
  ['Must exclude', ['HS01-D-foods']],
  ['Typical day', ['NU01']],
  ['Enjoys or avoids', ['NU03']],
  ['Appetite', ['NU02']],
  ['Food budget', ['NU04']],
  ['Gets meals from', ['NU05', 'NU05-control', 'NU05-access']],
  ['Weighing food', ['NU05-scale']],
];

/** The answers Sahmi needs beside the plan, in the client's own words. */
function toldFacts(facts: [string, string[]][], answers: Answers): ToldFact[] {
  return facts.map(([label, ids]) => ({
    label,
    answers: ids.filter(id => id in answers).map(id => {
      const { selected, text } = answerText(answers[id]);
      return [selected.join(', '), text].filter(Boolean).join('. ');
    }),
  })).filter(fact => fact.answers.length);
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
  const holds = openHolds(user);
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
    told: { training: toldFacts(trainingFacts, answers), meals: toldFacts(mealFacts, answers) },
    holds,
    canPlan: !holds.length && ['SUBMITTED', 'APPROVED'].includes(user.assessment?.status ?? ''),
    approved: user.assessment?.status === 'APPROVED',
    plans: await getPlans(id),
    holdReviews: user.holdReviews,
  };
}
