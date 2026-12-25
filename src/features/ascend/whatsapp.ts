/** Returns the number in international form, or null when it can't be a phone number. */
export function whatsappNumber(value: string) {
  const typed = value.trim().replace(/[\s().-]/g, "").replace(/^00/, "+");
  const nigerian = typed.match(/^(?:\+?2340?|0)([789]\d{9})$/);
  if (nigerian) return `+234${nigerian[1]}`;
  return /^\+(?!234)[1-9]\d{7,14}$/.test(typed) ? typed : null;
}
