import type { Answers } from '../src/features/ascend/public-apply/assessment/assessmentData';

/** A complete assessment with nothing for Sahmi to hold. */
export const completeAnswers: Answers = {
  BG01: '178 cm',
  BG02: '78 kg',
  CF01: ['I have read the ASCEND privacy notice.', 'I understand that ASCEND coaching does not provide medical care or emergency support.'],
  BG04: ['Chest', 'Back'],
  HS01: 'No, none apply',
  TR01: 'Never',
  TR02: 'Home without equipment',
  TR03: { selected: ['Monday', 'Thursday'] },
  TR04: '45–60 minutes',
  TR05: { selected: ['None'] },
  NU01: { text: 'Oats in the morning, rice and stew later.' },
  NU03: { selected: ['No exclusions'] },
  NU04: '₦50,000 a month',
  NU05: 'Cook myself',
  'NU05-access': 'Stove and fridge. Eggs, beans and fish.',
  'NU05-scale': 'Not realistic',
  LR01: 'About 7 hours, mostly good.',
  LR02: 'Desk job with a short walk.',
  LR03: 'No',
  LR04: { selected: ['Time'] },
  CF02: ['I confirm the information is accurate to the best of my knowledge.'],
};
