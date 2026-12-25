/**
 * Registration answers wait in this browser tab until the emailed code is entered. The server saves
 * them only together with that code, so nobody can change another person's answers.
 */
const KEY = "ascend_pending_registration";

export type PendingRegistration = { email: string; answers: Record<string, string> };

export function storePendingRegistration(pending: PendingRegistration) {
  sessionStorage.setItem(KEY, JSON.stringify(pending));
}

export function readPendingRegistration(email: string): PendingRegistration["answers"] | null {
  try {
    const pending = JSON.parse(sessionStorage.getItem(KEY) || "null") as PendingRegistration | null;
    return pending?.email === email.trim().toLowerCase() ? pending.answers : null;
  } catch {
    return null;
  }
}

export function clearPendingRegistration() {
  sessionStorage.removeItem(KEY);
}
