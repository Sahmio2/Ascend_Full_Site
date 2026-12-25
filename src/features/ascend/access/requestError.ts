/** Plain-language text for the codes the server sends. Codes can carry details after a colon. */
const messages: Record<string, string> = {
  AGE_RESTRICTED_UNDER_16: "ASCEND accepts clients aged 16 and above.",
  CAPACITY_FULL_FOUNDING_10: "Coaching is full right now. You can join the waitlist instead.",
  CAPACITY_FULL_WEEKLY_3: "All of this week’s places are taken. You can join the waitlist instead.",
  CHALLENGE_EXPIRED_OR_NOT_FOUND: "That code has expired. Ask for a new one below.",
  EMAIL_DELIVERY_FAILED: "We couldn’t send the email. Please try again in a few minutes.",
  EMAIL_NOT_CONFIGURED: "We can’t send emails at the moment. Please try again later.",
  EQUIPMENT_HOLD_ACTIVE: "You need a place to train before you can join. Check your account for the next step.",
  GUARDIAN_CONSENT_REQUIRED: "A parent or guardian must give consent before you can pay.",
  INVALID_CODE: "That code is not right. Check the latest email and try again.",
  INVALID_INPUT: "Some details don’t look right. Please check them and try again.",
  MAX_ATTEMPTS_EXCEEDED: "Too many wrong codes. Ask for a new one below.",
  MEMBERSHIP_ALREADY_PAID: "Your membership is already paid. Refresh this page to see it.",
  PAYSTACK_UNAVAILABLE: "We couldn’t reach Paystack. Please try again in a few minutes.",
  REGISTRATION_FOLLOW_UP_REQUIRED: "Your registration needs a follow-up before you can pay. Check your account for the next step.",
  REGISTRATION_REQUIRED: "Please register for coaching first.",
  RESEND_COOLDOWN_ACTIVE: "Please wait a minute before asking for another code.",
  SAFETY_HOLD_ACTIVE: "Sahmi needs to check your health answers before you can pay.",
  TOO_MANY_REQUESTS: "Too many attempts. Please wait a minute, then try again.",
  UNAUTHENTICATED: "Your sign-in has expired. Please sign in again.",
  USER_NOT_FOUND: "We couldn’t find that account. Check the email address or register.",
  VERIFICATION_IN_PROGRESS: "We’re already checking that code. Please wait a moment.",
};

class RequestError extends Error {}

/** For a reply that says no. Unknown codes are never shown to the client. */
export function requestError(data: { error?: unknown } | null, fallback: string) {
  const code = typeof data?.error === "string" ? data.error.split(":")[0].trim() : "";
  return new RequestError(messages[code] ?? fallback);
}

/** For a catch block: anything else means the request itself did not get through. */
export function errorText(error: unknown) {
  return error instanceof RequestError
    ? error.message
    : "We couldn’t reach ASCEND. Check your connection and try again.";
}
