import { cache } from "react";
import { redirect } from "next/navigation";
import { canReadPublishedProgramme, requireUser } from "./auth";
import { db } from "./db";
import { ApiError } from "./http";

export const portalTimeZone = "Africa/Lagos";
const dayLength = 86_400_000;
const dateKey = new Intl.DateTimeFormat("en-CA", { timeZone: portalTimeZone });

export function calendarDay(date: Date) {
  return dateKey.format(date);
}

export const getPortalClient = cache(async () => {
  let userId: string;
  try {
    userId = await requireUser();
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) redirect("/login");
    throw error;
  }

  const client = await db().user.findUnique({
    where: { id: userId },
    select: {
      role: true, email: true,
      membership: { select: { status: true, paidThrough: true, priorityMessagesRemaining: true } },
      screening: { select: { firstName: true, eligibility: true, ageRange: true } },
      assessment: { select: { status: true } },
    },
  });
  if (!client || !canReadPublishedProgramme(client.role, client.membership, client.screening, client.assessment?.status)) redirect("/account");

  const programme = await db().programmeDraft.findFirst({
    where: { clientUserId: userId, isPublished: true },
    orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
    select: { id: true, version: true, trainingJson: true, nutritionJson: true, publishedAt: true },
  });
  if (!programme) redirect("/account");

  return {
    userId, programme,
    firstName: client.screening?.firstName || client.email.split("@")[0],
    remainingMessages: client.membership?.priorityMessagesRemaining ?? 0,
  };
});

export function getCalendar(now = new Date()) {
  const day = calendarDay(now);
  const start = new Date(`${day}T00:00:00+01:00`);
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
  const weekStart = new Date(+start - ((weekday + 6) % 7) * dayLength);
  return {
    now, day, start,
    end: new Date(+start + dayLength),
    weekStart,
    weekEnd: new Date(+weekStart + 7 * dayLength),
    dates: Array.from({ length: 7 }, (_, i) => new Date(+weekStart + i * dayLength)),
  };
}

export function getCheckIn(userId: string) {
  return db().coachingCheckIn.findFirst({
    where: { clientUserId: userId, status: "SCHEDULED" },
    orderBy: { scheduledDate: "asc" },
    select: { scheduledDate: true },
  });
}
