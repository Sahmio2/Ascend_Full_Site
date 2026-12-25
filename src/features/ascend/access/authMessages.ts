const MESSAGES: Record<string, string> = {
  EMAIL_DELIVERY_FAILED: "We couldn’t send your code. Please try again in a moment.",
  CHALLENGE_EXPIRED_OR_NOT_FOUND: "That code has expired or was already used. Request a new one.",
  MAX_ATTEMPTS_EXCEEDED: "Too many incorrect codes. Request a new one.",
  VERIFICATION_IN_PROGRESS: "That code is already being checked. Try again in a moment.",
  TOO_MANY_REQUESTS: "Too many attempts. Wait a minute, then try again.",
  UNDER_16: "ASCEND accepts athletes aged 16 and above. No account has been created.",
  COACH_LOGIN_REQUIRED: "This email uses coach access. Sign in from the coach login page.",
  COACH_PASSWORD_REQUIRED: "Your sign-in has expired. Enter your coach email and password again.",
  INVALID_COACH_CREDENTIALS: "The email or password is incorrect.",
};

/** Turns an API error code such as INVALID_CODE:3 into a message people can act on. */
export function authErrorMessage(data: { error?: unknown; message?: unknown } | null, fallback: string) {
  if (typeof data?.message === "string") return data.message;
  const error = typeof data?.error === "string" ? data.error : "";
  const [code, detail] = error.split(":");
  if (code === "INVALID_CODE") {
    return `That code is incorrect. ${detail} ${detail === "1" ? "attempt" : "attempts"} left.`;
  }
  if (code === "RESEND_COOLDOWN_ACTIVE") {
    return `A code was sent recently. You can request another in ${detail} seconds.`;
  }
  return MESSAGES[code] ?? fallback;
}
