// Adaptive intake v2.1: pure domain rules, no medical clearance or publishing.
export type Answers = Record<string, unknown>;
type Question = { id: string; section: number; prompt: string; options?: readonly string[]; multi?: number; when?: (a: Answers) => boolean; optional?: boolean; freeText?: boolean; group?: string };
const yes = ['No','Yes','Unsure'] as const;
const sensitive = [...yes,'Prefer private discussion'];
const healthCategories = ['Pain or injury','Medical condition or restriction','Recent surgery or hospitalisation','Medication or treatment','Food allergy or intolerance','Pregnancy, postpartum or breastfeeding','Eating or body-tracking concerns','Other / unsure'];
const healthOpen = (a: Answers) => ['Yes','Unsure'].includes(String(a.HS01));
const selectedHealth = (a: Answers, category: string) => healthOpen(a) && Array.isArray(a['HS01-categories']) && a['HS01-categories'].includes(category);
const flagged = (value: unknown) => ['Yes','Unsure','Prefer private discussion'].includes(String(value));
const has = (a: Answers, id: string, values: string[]) => values.includes(String(a[id]));
const q = (id: string,section: number,prompt: string,options?: readonly string[],extra: Partial<Question> = {}): Question => ({id,section,prompt,options,...extra});
export const sections = ['Body & Goals','Health & Safety','Training','Nutrition','Lifestyle & Recovery'] as const;
export const registration = [
 q('R01',0,'What is your main fitness goal?',['Build muscle','Lose body fat','Build muscle and lose fat','Get stronger','Improve overall physique','Not sure']),
 q('R02',0,'How old are you?'),q('R03',0,'What is your name?'),
 q('R04',0,'Has a healthcare professional advised you to seek clearance before exercising?',yes),
 q('R05',0,'Are you ready to begin within the next seven days?',['Yes','Not yet'])
];
export const questions: Question[] = [
 q('BG01',0,'What is your current height? (cm, or feet/inches; unknown)'),
 q('BG02',0,'What is your current weight? (kg or lb; unknown or private discussion)'),
 q('BG03',0,'Which physiological reference should we use if a calorie formula is needed?',['Male','Female','Not sure','Prefer private discussion'],{when:a=>a.formulaNeeded===true}),
 q('BG04',0,'Which areas would you most like to develop?',['Overall physique','Chest','Back','Shoulders','Arms','Core','Glutes','Thighs','Calves','Strength','Not sure'],{multi:3}),
 q('HS01',1,'Is there anything health-related we should consider when building your programme? This includes pain, injury, surgery, medical restrictions, medication, allergies, pregnancy/postpartum/breastfeeding and harmful eating or body tracking.',['No, none apply','Yes','Unsure','Prefer private discussion']),
 q('HS01-categories',1,'Which of these should we consider?',healthCategories,{multi:8,when:healthOpen,group:'HS01'}),
 q('HS01-A-location',1,'Where is the pain or injury? When did it start?',undefined,{when:a=>selectedHealth(a,'Pain or injury'),group:'HS01'}),
 q('HS01-A-severity',1,'How severe is it (0–10), what triggers it, and how does it feel the next day?',undefined,{when:a=>selectedHealth(a,'Pain or injury'),group:'HS01'}),
 q('HS01-A-red',1,'Have you noticed locking, giving way, major swelling, loss of feeling, unexplained weakness or inability to bear weight?',yes,{when:a=>selectedHealth(a,'Pain or injury'),group:'HS01'}),
 q('HS01-A-advice',1,'What professional advice or restrictions apply?',undefined,{when:a=>selectedHealth(a,'Pain or injury'),group:'HS01'}),
 q('HS01-surgery',1,'When was your surgery or hospitalisation and what guidance or restrictions apply?',undefined,{when:a=>selectedHealth(a,'Recent surgery or hospitalisation'),group:'HS01'}),
 q('HS01-B-advice',1,'What relevant exercise restrictions or professional guidance apply?',undefined,{when:a=>selectedHealth(a,'Medical condition or restriction'),group:'HS01'}),
 q('HS01-C-advice',1,'What coaching-relevant restrictions or guidance apply?',undefined,{when:a=>selectedHealth(a,'Medication or treatment'),optional:true,group:'HS01'}),
 q('HS01-D-foods',1,'Which foods must we exclude?',undefined,{when:a=>selectedHealth(a,'Food allergy or intolerance'),group:'HS01'}),
 q('HS01-other',1,'Share only relevant details, or request private discussion.',undefined,{when:a=>selectedHealth(a,'Other / unsure'),optional:true,group:'HS01'}),
 q('TR01',2,'How long have you been training consistently?',['Never','Under 3 months','3–12 months','1–2 years','Over 2 years','Returning after a break']),
 q('TR01-break',2,'How long was your break, why did you stop, and are there restrictions?',undefined,{when:a=>a.TR01==='Returning after a break'}),
 q('TR01-routine',2,'Describe your current routine, weekly workload and recent progression.',undefined,{when:a=>has(a,'TR01',['3–12 months','1–2 years','Over 2 years'])}),
 q('TR02',2,'Where will you train?',['Gym','Home with equipment','Both','Home without equipment','No reliable location']),
 q('TR02-equipment',2,'What equipment can you reliably use? Select, describe, or both.',['Dumbbells','Barbells','Cable machines','Smith machine','Leg press','Squat rack','Benches','Resistance bands','Pull-up bar','Gym machines','Cardio equipment','Bodyweight only'],{multi:12,freeText:true,when:a=>has(a,'TR02',['Gym','Home with equipment','Both']),group:'TR02'}),
 q('TR03',2,'Which days can you realistically train?',['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday','Variable schedule'],{multi:7,freeText:true}),
 q('TR03-fallback',2,'How many sessions can you reliably complete, and what fallback days work?',undefined,{when:a=>Array.isArray(a.TR03)&&a.TR03.includes('Variable schedule')}),
 q('TR04',2,'How much time can you reliably spend training?',['Under 30','30–45','45–60','60–90','Over 90 minutes']),
 q('TR05',2,'Any exercises you enjoy, dislike or struggle with?',['None','Squat','Bench press','Deadlift','Row','Pull-up','Leg press','Shoulder press','Not sure'],{multi:9,freeText:true}),
 q('NU01',3,'What does a typical day of eating and drinking look like? Select regular foods or describe meals.',['Rice','Yam','Plantain','Bread','Pasta','Oats','Swallow','Potatoes','Eggs','Chicken','Beef','Fish','Beans','Moi moi','Milk','Yoghurt','Jollof rice','Rice and stew','Egusi soup','Ogbono soup','Pepper soup','Akara and pap','Afang soup','Fried rice'],{multi:24,freeText:true}),
 q('NU02',3,'How would you describe your appetite?',['Low','Moderate','High','Unpredictable'],{optional:true,group:'NU01'}),
 q('NU03',3,'Which foods do you enjoy or avoid? Specify dislikes, allergies and cultural or religious exclusions in your own words.',['No exclusions','Rice','Yam','Plantain','Eggs','Chicken','Beef','Fish','Beans','Milk','Yoghurt'],{multi:11,freeText:true}),
 q('NU04',3,'What is your realistic food budget? (NGN weekly/monthly, unknown or private discussion.)'),
 q('NU05',3,'How do you normally get your meals?',['Cook myself','Family or household','Restaurants or vendors','Meal preparation service','A combination']),
 q('NU05-control',3,'Can you control or separate ingredients and portions?',['Yes','Sometimes','No','Unsure'],{when:a=>has(a,'NU05',['Family or household','A combination'])}),
 q('NU05-access',3,'Which cooking/storage tools and protein foods can you reliably access?'),
 q('NU05-scale',3,'How realistic is weighing selected foods?',['Comfortable regularly','Only selected foods','Not realistic','No scale']),
 q('LR01',4,'How much sleep do you typically get, and how well do you sleep?'),
 q('LR02',4,'How physically active and demanding is your typical day? (Activity and stress.)'),
 q('LR03',4,'Do you participate in other sports or physical activities?',['No','Yes']),
 q('LR03-detail',4,'Which activity, how many days per week and for how long?',undefined,{when:a=>a.LR03==='Yes'}),
 q('LR04',4,'What is your biggest obstacle to consistency?',['Time','Motivation','Lack of direction','Gym confidence','Food budget','Fatigue','Pain','Travel','None'],{multi:9,freeText:true}),

];
// Render these related IDs on one screen; conditional questions remain inline or expandable.
export const coreGroups = [
 ['BG01','BG02'],['BG04'],['HS01'],['TR01'],['TR02','TR02-equipment'],['TR03','TR04'],['TR05'],
 ['NU01'],['NU03'],['NU04','NU05'],['LR01','LR02','LR03'],['LR04']
] as const;
export function visibleQuestions(a: Answers) {return questions.filter(q=>!q.when||q.when(a));}
export function validAnswer(q: Question, value: unknown): boolean {
 if(q.freeText) {
  if(typeof value==='string') return value.trim().length>0&&value.length<=4000;
  if(!value||typeof value!=='object'||Array.isArray(value)) return false;
  const v=value as {selected?:unknown;text?:unknown};
  const selected=v.selected??[];
  const text=v.text??'';
  if(!Array.isArray(selected)||selected.length>(q.multi??1)||new Set(selected).size!==selected.length||!selected.every(x=>typeof x==='string'&&q.options?.includes(x))) return false;
  if(typeof text!=='string'||text.length>4000) return false;
  if(selected.includes('Variable schedule')&&selected.length>1) return false;
  if(selected.includes('None')&&selected.length>1) return false;
  if(selected.includes('No exclusions')&&selected.length>1) return false;
  return selected.length>0||text.trim().length>0;
 }
 if(q.multi) return Array.isArray(value)&&value.length>0&&value.length<=q.multi&&new Set(value).size===value.length&&value.every(v=>typeof v==='string'&&q.options?.includes(v))&&!(value.includes('Variable schedule')&&value.length>1);
 if(q.options) return typeof value==='string'&&q.options.includes(value);
 return typeof value==='string'&&value.trim().length>0&&value.length<=4000;
}
export function missingAnswers(a: Answers) {return visibleQuestions(a).filter(q=>!q.optional&&!validAnswer(q,a[q.id])).map(q=>q.id);}
export function currentAnswers(a: Answers): Answers {return Object.fromEntries(visibleQuestions(a).filter(q=>validAnswer(q,a[q.id])).map(q=>[q.id,a[q.id]]));}
export function safetyFlags(a: Answers) {
 const current=currentAnswers(a);
 const flags:string[]=[];
 if(flagged(current.HS01)) flags.push('HEALTH_REVIEW');
 if(!validAnswer(questions.find(q=>q.id==='HS01')!,current.HS01)) flags.push('HEALTH_SCREEN_INCOMPLETE');
 if(Array.isArray(current['HS01-categories'])) flags.push(...current['HS01-categories'].map(x=>'HEALTH_CATEGORY:'+String(x)));
 if(flagged(current['HS01-A-red'])) flags.push('QUALIFIED_ASSESSMENT_REQUIRED');
 const written=Object.values(current).map(v=>typeof v==='string'?v:v&&typeof v==='object'&&!Array.isArray(v)?String((v as {text?:unknown}).text??''):'').join(' ');
 if(/\b(pain|injur(?:y|ed|ies)|allerg(?:y|ies|ic)|pregnan\w*|surgery|faint\w*|chest pain|breastfeeding|postpartum|eating disorder)\b/i.test(written)) flags.push('POSSIBLE_SAFETY_DISCLOSURE_REVIEW');
 return flags;
}
export function athleteProfileDraft(reg: Answers,a: Answers) {
 const facts=currentAnswers(a);
 const flags=safetyFlags(a);
 const missing=missingAnswers(a);
 const age=Number(reg.R02);
 const holds=[...flags];
 if(reg.R04!=='No') holds.push('PROFESSIONAL_CLEARANCE_REVIEW');
 if(!Number.isInteger(age)||age<18) holds.push('SAFEGUARDING_REVIEW');
 if(a.TR02==='No reliable location'||a.TR02==='Home without equipment') holds.push('SETUP_REVIEW');
 if(a.LR04==='Pain'||(a.LR04&&typeof a.LR04==='object'&&Array.isArray((a.LR04 as {selected?:unknown}).selected)&&((a.LR04 as {selected:string[]}).selected.includes('Pain')))) holds.push('PAIN_CLARIFICATION');
 return {schemaVersion:'adaptive-v2.1',status:'DRAFT_REQUIRES_COACH_REVIEW',identity:{name:reg.R03,age:reg.R02,goal:reg.R01},facts,missing,holds,coachDecisions:{phase:null,trainingLevel:null,split:null,nutritionMode:null,targets:null},canPublish:false};
}
