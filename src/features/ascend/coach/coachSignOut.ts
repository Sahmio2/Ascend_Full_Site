/** Ends the server session, then leaves the portal. Throws if the session could not be ended. */
export async function coachSignOut() {
  const response = await fetch("/api/auth/logout", { method: "POST" });
  if (!response.ok) throw new Error("Sign out failed");
  window.location.assign("/coach/login");
}
