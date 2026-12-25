import { z } from 'zod';
import { db } from './db';
import { ApiError } from './http';
import { eligibilityAfterResolving } from './registration';
import type { ClientAssessment, RegistrantScreening, User } from '../generated/prisma/client';

export interface OpenHold {
  source: 'REGISTRATION' | 'ASSESSMENT';
  hold: string;
  kind: 'safety' | 'setup' | 'guardian' | 'age';
  label: string;
  reasons: string[];
  canResolve: boolean;
}

/** The holds that currently stop a client, with why each one is there. */
export function openHolds({ screening, assessment }: {
  screening: RegistrantScreening | null;
  assessment: ClientAssessment | null;
}): OpenHold[] {
  const holds: OpenHold[] = [];
  const source = 'REGISTRATION' as const;
  const hold = screening?.eligibility;

  if (screening && hold === 'SAFETY_HOLD') {
    holds.push({
      source, hold, kind: 'safety', label: 'Safety hold', canResolve: true,
      reasons: [`Registration: advised by a medical professional to seek clearance before exercising? “${screening.medicalClearance}”`],
    });
  } else if (screening && hold === 'EQUIPMENT_HOLD') {
    holds.push({
      source, hold, kind: 'setup', label: 'Equipment hold', canResolve: true,
      reasons: [`Registration: training location “${screening.trainingLocation}”`],
    });
  } else if (screening && hold === 'NOT_READY') {
    holds.push({
      source, hold, kind: 'setup', label: 'Not ready to start', canResolve: true,
      reasons: [`Registration: ready within seven days? “${screening.readySevenDays}”`],
    });
  } else if (screening && (hold === 'GUARDIAN_PENDING' || screening.ageRange === '16_17')) {
    holds.push({
      source, hold: 'GUARDIAN_PENDING', kind: 'guardian', label: 'Guardian consent needed', canResolve: false,
      reasons: [`Registration: age range “${screening.ageRange}”`],
    });
  }
  if (screening && (hold === 'UNDER_16' || screening.ageRange === 'under_16')) {
    holds.unshift({
      source, hold: 'UNDER_16', kind: 'age', label: 'Under 16', canResolve: false,
      reasons: [`Registration: age range “${screening.ageRange}”`],
    });
  }

  if (assessment?.status === 'SAFETY_HELD') {
    const flags = assessment.safetyFlags as { reasons?: unknown } | null;
    const reasons = Array.isArray(flags?.reasons) ? flags.reasons.filter(reason => typeof reason === 'string') : [];
    holds.push({
      source: 'ASSESSMENT', hold: 'SAFETY_HELD', kind: 'safety', label: 'Safety hold', canResolve: true,
      reasons: reasons.length ? reasons : ['No reason was recorded with this hold.'],
    });
  }
  return holds;
}

const text = (max: number) => z.string().trim().max(max);

export const holdReviewSchema = z.object({
  source: z.enum(['REGISTRATION', 'ASSESSMENT']),
  hold: z.string().max(32),
  // The reasons Sahmi was looking at. If they have changed since, the decision is refused.
  reasons: z.array(z.string().max(500)).max(20),
  decision: z.enum(['KEEP_HOLD', 'RESOLVE']),
  note: text(4000).min(1, 'Write the reason for this decision'),
  evidence: text(4000).optional(),
  clientMessage: text(1000).optional(),
});

/** Records a decision. Resolving never publishes a plan, approves an assessment or clears any other hold. */
export async function reviewHold(clientId: string, reviewer: User, input: z.infer<typeof holdReviewSchema>) {
  await db().$transaction(async tx => {
    const client = await tx.user.findUnique({
      where: { id: clientId },
      include: { screening: true, assessment: true },
    });
    if (!client || client.role !== 'CLIENT') throw new ApiError(404, 'CLIENT_NOT_FOUND');

    const current = openHolds(client).find(hold => hold.source === input.source && hold.hold === input.hold);
    if (!current || JSON.stringify(current.reasons) !== JSON.stringify(input.reasons)) {
      throw new ApiError(409, 'HOLD_CHANGED');
    }

    if (input.decision === 'RESOLVE') {
      if (!current.canResolve) throw new ApiError(403, 'HOLD_CANNOT_BE_RESOLVED_HERE');
      if (current.kind === 'safety' && !input.evidence) throw new ApiError(400, 'EVIDENCE_REQUIRED');

      // Matching on updatedAt refuses the decision if the client's answers changed while it was being made.
      const { count } = input.source === 'ASSESSMENT'
        ? await tx.clientAssessment.updateMany({
            where: { userId: clientId, status: 'SAFETY_HELD', updatedAt: client.assessment!.updatedAt },
            data: { status: 'SUBMITTED' },
          })
        : await tx.registrantScreening.updateMany({
            where: { userId: clientId, eligibility: client.screening!.eligibility, updatedAt: client.screening!.updatedAt },
            data: {
              eligibility: eligibilityAfterResolving(client.screening!, client.screening!.eligibility),
            },
          });
      if (!count) throw new ApiError(409, 'HOLD_CHANGED');
    }

    await tx.holdReview.create({
      data: {
        userId: clientId,
        source: input.source,
        hold: current.hold,
        reasons: current.reasons,
        decision: input.decision,
        note: input.note,
        evidence: input.evidence || null,
        clientMessage: input.clientMessage || null,
        reviewerId: reviewer.id,
        reviewerEmail: reviewer.email,
      },
    });
  });

  const client = await db().user.findUniqueOrThrow({
    where: { id: clientId },
    include: { screening: true, assessment: true, holdReviews: { orderBy: { createdAt: 'desc' } } },
  });
  return { holds: openHolds(client), holdReviews: client.holdReviews };
}
