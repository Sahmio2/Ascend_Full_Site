/** Sends a change to the portal's API. The error's message is the code the server gave, never shown as it is. */
export async function send<T = unknown>(path: string, method: "POST" | "DELETE", data: object): Promise<T> {
  const response = await fetch(`/api/client/${path}`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : "REQUEST_FAILED");
  return result;
}

const reasons: Record<string, string> = {
  UNAUTHENTICATED: "Your sign-in has expired. Please sign in again.",
  COACHING_ACCESS_REQUIRED: "Your coaching isn’t active right now. Check your account for the next step.",
  EXERCISE_ON_HOLD: "This exercise is on hold until Sahmi reviews your pain report.",
  SESSION_CLOSED: "This workout was already finished. Go back to your plan to start another.",
  NO_MESSAGES_LEFT: "You have no messages left this month.",
  MEAL_NOT_FOUND: "Your plan has changed. Go back to your meals and try again.",
};
/** What to tell the client, with the fallback for a lost connection or anything unexpected. */
export const failure = (error: unknown, fallback: string) => (error instanceof Error && reasons[error.message]) || fallback;
