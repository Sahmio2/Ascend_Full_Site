// Adaptive intake v2.1: five sections, with health details asked only when they apply.
// These are pure rules shared by the page and the API. They never clear a client medically.
export type Answers = Record<string, unknown>;

/** Selections and written words, kept apart so the exact original text survives. */
export interface MixedAnswer {
  selected?: string[];
  text?: string;
}

export interface Question {
  id: string;
  section: number;
  prompt: string;
  help?: string;
  placeholder?: string;
  options?: readonly string[];
  /** How many options can be chosen. Without it, one option is chosen. */
  multi?: number;
  /** Written words are accepted instead of, or as well as, the options. */
  freeText?: boolean;
  /** Every option is a statement that must be ticked. */
  confirm?: boolean;
  /** A one-line written answer. */
  short?: boolean;
  optional?: boolean;
  when?: (answers: Answers) => boolean;
}

export const MAX_TEXT = 4000;

export const sections = [
  { code: 'V2-BODY', name: 'Body & Goals', short: 'Your starting point' },
  { code: 'V2-HEALTH', name: 'Health & Safety', short: 'Pain and health concerns' },
  { code: 'V2-TRAINING', name: 'Training', short: 'Experience, setup and schedule' },
  { code: 'V2-NUTRITION', name: 'Nutrition', short: 'Meals, budget and kitchen' },
  { code: 'V2-LIFESTYLE', name: 'Lifestyle & Recovery', short: 'Sleep, activity and obstacles' },
] as const;

const yesNoUnsure = ['No', 'Yes', 'Unsure'] as const;
const healthCategories = [
  'Pain or injury',
  'Medical condition or restriction',
  'Recent surgery or hospitalisation',
  'Medication or treatment',
  'Food allergy or intolerance',
  'Pregnancy, postpartum or breastfeeding',
  'Eating or body-tracking concerns',
  'Other / unsure',
];
/** Choosing one of these clears the other choices. */
const exclusiveOptions = ['Variable schedule', 'None', 'No exclusions'];

const selectedIn = (value: unknown): string[] => {
  if (Array.isArray(value)) return value;
  const selected = (value as MixedAnswer | null | undefined)?.selected;
  return Array.isArray(selected) ? selected : [];
};
const is = (id: string, values: string[]) => (answers: Answers) => values.includes(String(answers[id]));
const health = (category: string) => (answers: Answers) =>
  is('HS01', ['Yes', 'Unsure'])(answers) && selectedIn(answers['HS01-categories']).includes(category);
const flagged = (value: unknown) => ['Yes', 'Unsure', 'Prefer private discussion'].includes(String(value));

const q = (id: string, section: number, prompt: string, extra: Partial<Question> = {}): Question => ({ id, section, prompt, ...extra });

export const questions: Question[] = [
  q('BG01', 0, 'What is your current height?', { short: true, placeholder: 'e.g. 178 cm or 5 ft 10 in', help: 'Use cm or feet and inches. Write “unknown” if you are not sure.' }),
  q('BG02', 0, 'What is your current weight?', { short: true, placeholder: 'e.g. 78 kg or 172 lb', help: 'Use kg or lb. Write “unknown” or “private discussion” if you prefer.' }),
  q('CF01', 0, 'Before you continue, confirm each statement.', {
    confirm: true,
    options: ['I have read the ASCEND privacy notice.', 'I understand that ASCEND coaching does not provide medical care or emergency support.'],
  }),
  q('BG04', 0, 'Which areas would you most like to develop?', {
    multi: 3,
    options: ['Overall physique', 'Chest', 'Back', 'Shoulders', 'Arms', 'Core', 'Glutes', 'Thighs', 'Calves', 'Strength', 'Not sure'],
  }),

  q('HS01', 1, 'Is there anything health-related we should consider when building your programme?', {
    help: 'This includes pain, injury, surgery, medical restrictions, medication, allergies, pregnancy, postpartum, breastfeeding, and harmful eating or body tracking.',
    options: ['No, none apply', 'Yes', 'Unsure', 'Prefer private discussion'],
  }),
  q('HS01-categories', 1, 'Which of these should we consider?', { options: healthCategories, multi: 8, when: is('HS01', ['Yes', 'Unsure']) }),
  q('HS01-A-location', 1, 'Where is the pain or injury? When did it start?', { when: health('Pain or injury') }),
  q('HS01-A-severity', 1, 'How severe is it (0–10), what triggers it, and how does it feel the next day?', { when: health('Pain or injury') }),
  q('HS01-A-red', 1, 'Have you noticed locking, giving way, major swelling, loss of feeling, unexplained weakness or inability to bear weight?', { options: yesNoUnsure, when: health('Pain or injury') }),
  q('HS01-A-advice', 1, 'What professional advice or restrictions apply?', { help: 'Write “none” if you have not been given any.', when: health('Pain or injury') }),
  q('HS01-surgery', 1, 'When was your surgery or hospitalisation, and what guidance or restrictions apply?', { when: health('Recent surgery or hospitalisation') }),
  q('HS01-B-advice', 1, 'What relevant exercise restrictions or professional guidance apply?', { when: health('Medical condition or restriction') }),
  q('HS01-C-advice', 1, 'What coaching-relevant restrictions or guidance apply to your medication or treatment?', { optional: true, when: health('Medication or treatment') }),
  q('HS01-D-foods', 1, 'Which foods must we exclude?', { when: health('Food allergy or intolerance') }),
  q('HS01-other', 1, 'Share only relevant details, or request private discussion.', { optional: true, when: health('Other / unsure') }),

  q('TR01', 2, 'How long have you been training consistently?', { options: ['Never', 'Under 3 months', '3–12 months', '1–2 years', 'Over 2 years', 'Returning after a break'] }),
  q('TR01-break', 2, 'How long was your break, why did you stop, and are there restrictions?', { when: is('TR01', ['Returning after a break']) }),
  q('TR01-routine', 2, 'Describe your current routine, weekly workload and recent progression.', { when: is('TR01', ['3–12 months', '1–2 years', 'Over 2 years']) }),
  q('TR02', 2, 'Where will you train?', { options: ['Gym', 'Home with equipment', 'Both', 'Home without equipment', 'No reliable location'] }),
  q('TR02-equipment', 2, 'What equipment can you reliably use?', {
    help: 'Select, describe, or both.',
    options: ['Dumbbells', 'Barbells', 'Cable machines', 'Smith machine', 'Leg press', 'Squat rack', 'Benches', 'Resistance bands', 'Pull-up bar', 'Gym machines', 'Cardio equipment', 'Bodyweight only'],
    multi: 12,
    freeText: true,
    when: is('TR02', ['Gym', 'Home with equipment', 'Both']),
  }),
  q('TR03', 2, 'Which days can you realistically train?', {
    options: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday', 'Variable schedule'],
    multi: 7,
    freeText: true,
  }),
  q('TR03-fallback', 2, 'How many sessions can you reliably complete, and what fallback days work?', { when: answers => selectedIn(answers.TR03).includes('Variable schedule') }),
  q('TR04', 2, 'How much time can you reliably spend on each session?', { options: ['Under 30 minutes', '30–45 minutes', '45–60 minutes', '60–90 minutes', 'Over 90 minutes'] }),
  q('TR05', 2, 'Any exercises you enjoy, dislike or struggle with?', {
    help: 'Say in your own words which ones you enjoy and which you would rather avoid.',
    options: ['None', 'Squat', 'Bench press', 'Deadlift', 'Row', 'Pull-up', 'Leg press', 'Shoulder press', 'Not sure'],
    multi: 9,
    freeText: true,
  }),

  q('NU01', 3, 'What does a typical day of eating and drinking look like?', {
    help: 'Select regular foods, describe your meals, or both.',
    options: ['Rice', 'Yam', 'Plantain', 'Bread', 'Pasta', 'Oats', 'Swallow', 'Potatoes', 'Eggs', 'Chicken', 'Beef', 'Fish', 'Beans', 'Moi moi', 'Milk', 'Yoghurt', 'Jollof rice', 'Rice and stew', 'Egusi soup', 'Ogbono soup', 'Pepper soup', 'Akara and pap', 'Afang soup', 'Fried rice'],
    multi: 24,
    freeText: true,
  }),
  q('NU02', 3, 'How would you describe your appetite?', { options: ['Low', 'Moderate', 'High', 'Unpredictable'], optional: true }),
  q('NU03', 3, 'Which foods do you enjoy or avoid?', {
    help: 'Tell us in your own words which are dislikes, allergies, or cultural or religious exclusions.',
    options: ['No exclusions', 'Rice', 'Yam', 'Plantain', 'Eggs', 'Chicken', 'Beef', 'Fish', 'Beans', 'Milk', 'Yoghurt'],
    multi: 11,
    freeText: true,
  }),
  q('NU04', 3, 'What is your realistic food budget?', { short: true, placeholder: 'e.g. ₦50,000 a month', help: 'Weekly or monthly, in naira. Write “unknown” or “private discussion” if you prefer.' }),
  q('NU05', 3, 'How do you normally get your meals?', { options: ['Cook myself', 'Family or household', 'Restaurants or vendors', 'Meal preparation service', 'A combination'] }),
  q('NU05-control', 3, 'Can you control or separate ingredients and portions?', { options: ['Yes', 'Sometimes', 'No', 'Unsure'], when: is('NU05', ['Family or household', 'A combination']) }),
  q('NU05-access', 3, 'Which cooking and storage tools, and which protein foods, can you reliably access?'),
  q('NU05-scale', 3, 'How realistic is weighing selected foods?', { options: ['Comfortable regularly', 'Only selected foods', 'Not realistic', 'No scale'] }),

  q('LR01', 4, 'How much sleep do you typically get, and how well do you sleep?'),
  q('LR02', 4, 'How physically active and demanding is your typical day?', { help: 'Include both activity and stress.' }),
  q('LR03', 4, 'Do you participate in other sports or physical activities?', { options: ['No', 'Yes'] }),
  q('LR03-detail', 4, 'Which activity, how many days per week and for how long?', { when: is('LR03', ['Yes']) }),
  q('LR04', 4, 'What is your biggest obstacle to consistency?', {
    options: ['Time', 'Motivation', 'Lack of direction', 'Gym confidence', 'Food budget', 'Fatigue', 'Pain', 'Travel', 'None'],
    multi: 9,
    freeText: true,
  }),
  q('CF02', 4, 'Before you submit, confirm your answers.', { confirm: true, options: ['I confirm the information is accurate to the best of my knowledge.'] }),
];

/** The questions to ask, one at a time and in this order. */
export const visibleQuestions = (answers: Answers) => questions.filter(question => !question.when || question.when(answers));

const isText = (value: unknown): value is string => typeof value === 'string' && value.length <= MAX_TEXT;

function validSelection(question: Question, value: unknown): value is string[] {
  return Array.isArray(value) &&
    value.length <= (question.multi ?? 1) &&
    new Set(value).size === value.length &&
    value.every(item => typeof item === 'string' && question.options?.includes(item)) &&
    !(value.length > 1 && value.some(item => exclusiveOptions.includes(item)));
}

export function validAnswer(question: Question, value: unknown): boolean {
  if (question.confirm) return Array.isArray(value) && question.options!.every(option => value.includes(option)) && value.length === question.options!.length;
  if (question.freeText) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    const { selected = [], text = '' } = value as MixedAnswer;
    return validSelection(question, selected) && isText(text) && (selected.length > 0 || text.trim().length > 0);
  }
  if (question.multi) return validSelection(question, value) && value.length > 0;
  if (question.options) return typeof value === 'string' && question.options.includes(value);
  return isText(value) && value.trim().length > 0;
}

export const missingAnswers = (answers: Answers) =>
  visibleQuestions(answers).filter(question => !question.optional && !validAnswer(question, answers[question.id])).map(question => question.id);

/** Only valid answers to questions the client can see. A hidden question counts as not asked, never as “No”. */
export const currentAnswers = (answers: Answers): Answers =>
  Object.fromEntries(visibleQuestions(answers).filter(question => validAnswer(question, answers[question.id])).map(question => [question.id, answers[question.id]]));

/** Adds or removes one choice, keeping to the limit and to choices that stand alone. */
export function toggleOption(question: Question, selected: string[], option: string): string[] {
  if (selected.includes(option)) return selected.filter(item => item !== option);
  if (exclusiveOptions.includes(option)) return [option];
  const next = selected.filter(item => !exclusiveOptions.includes(item));
  return next.length < (question.multi ?? 1) ? [...next, option] : next;
}

const DISCLOSURE = /\b(pain|injur(?:y|ed|ies)|allerg(?:y|ies|ic)|pregnan\w*|surgery|faint\w*|chest pain|breastfeeding|postpartum|eating disorder)\b/i;

/** Reasons Sahmi must review before coaching. Written answers are read too, so a “No” cannot hide a later disclosure. */
export function safetyFlags(answers: Answers): string[] {
  const current = currentAnswers(answers);
  const flags: string[] = [];
  if (flagged(current.HS01)) flags.push('HEALTH_REVIEW');
  flags.push(...selectedIn(current['HS01-categories']).map(category => `HEALTH_CATEGORY:${category}`));
  if (flagged(current['HS01-A-red'])) flags.push('QUALIFIED_ASSESSMENT_REQUIRED');
  if (selectedIn(current.LR04).includes('Pain')) flags.push('PAIN_CLARIFICATION');
  const written = Object.values(current)
    .map(value => typeof value === 'string' ? value : (value as MixedAnswer).text ?? '')
    .join(' ');
  if (DISCLOSURE.test(written)) flags.push('POSSIBLE_SAFETY_DISCLOSURE_REVIEW');
  return flags;
}

const FLAG_LABELS: Record<string, string> = {
  HEALTH_REVIEW: 'Said there is something health-related to consider, or was unsure, or asked to discuss it privately',
  QUALIFIED_ASSESSMENT_REQUIRED: 'Reported, or was unsure about, a warning sign such as locking, giving way, swelling or loss of feeling',
  PAIN_CLARIFICATION: 'Named pain as an obstacle to consistency',
  POSSIBLE_SAFETY_DISCLOSURE_REVIEW: 'Mentioned a possible health concern in a written answer',
};

/** A stored safety flag in words. Reasons that are already sentences are returned unchanged. */
export const flagLabel = (flag: string) => FLAG_LABELS[flag] ?? flag.replace(/^HEALTH_CATEGORY:/, 'Health topic: ');
