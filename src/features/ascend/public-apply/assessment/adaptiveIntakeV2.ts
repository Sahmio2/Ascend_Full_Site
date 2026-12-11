// Adaptive intake v2: pure domain rules, no medical clearance or publishing.
export type Answers = Record<string, unknown>;
type Question = { id: string; section: number; prompt: string; options?: readonly string[]; multi?: number; when?: (a: Answers) => boolean; optional?: boolean };
const yes = ['No','Yes','Unsure'] as const;
const sensitive = [...yes,'Prefer private discussion'];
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
 q('HS01-A',1,'Do you have any current pain, injuries or recent surgery?',yes),
 q('HS01-A-location',1,'Where is the pain or injury? When did it start?',undefined,{when:a=>flagged(a['HS01-A'])}),
 q('HS01-A-severity',1,'How severe is it (0–10), what triggers it, and how does it feel the next day?',undefined,{when:a=>flagged(a['HS01-A'])}),
 q('HS01-A-red',1,'Have you noticed locking, giving way, major swelling, loss of feeling, unexplained weakness or inability to bear weight?',yes,{when:a=>flagged(a['HS01-A'])}),
 q('HS01-A-advice',1,'What professional advice, surgery date or restrictions apply? (Only relevant details.)',undefined,{when:a=>flagged(a['HS01-A'])}),
 q('HS01-B',1,'Do you have medical conditions or professional restrictions affecting exercise?',yes),
 q('HS01-B-advice',1,'What relevant exercise restrictions or professional guidance apply?',undefined,{when:a=>flagged(a['HS01-B'])}),
 q('HS01-C',1,'Do you take medication or receive treatment affecting exercise, nutrition or recovery?',sensitive),
 q('HS01-C-advice',1,'What coaching-relevant restrictions or guidance apply?',undefined,{when:a=>has(a,'HS01-C',['Yes','Unsure']),optional:true}),
 q('HS01-D',1,'Do you have food allergies or intolerances?',yes),
 q('HS01-D-foods',1,'Which foods must we exclude?',undefined,{when:a=>flagged(a['HS01-D'])}),
 q('HS01-E',1,'Have you experienced disordered eating, or could food or body tracking be harmful for you?',sensitive),
 q('HS01-F',1,'Are you currently pregnant, postpartum or breastfeeding?',[...sensitive,'Not applicable']),
 q('TR01',2,'How long have you been training consistently?',['Never','Under 3 months','3–12 months','1–2 years','Over 2 years','Returning after a break']),
 q('TR01-break',2,'How long was your break, why did you stop, and are there restrictions?',undefined,{when:a=>a.TR01==='Returning after a break'}),
 q('TR01-routine',2,'Describe your current routine, weekly workload and recent progression.',undefined,{when:a=>has(a,'TR01',['3–12 months','1–2 years','Over 2 years'])}),
 q('TR02',2,'Where will you train?',['Gym','Home with equipment','Both','Home without equipment','No reliable location']),
 q('TR02-equipment',2,'What equipment can you reliably use?',['Dumbbells','Barbells','Bench','Rack','Cables','Machines','Bands','Pull-up bar','Cardio equipment','Other','Not sure'],{multi:11,when:a=>has(a,'TR02',['Gym','Home with equipment','Both'])}),
 q('TR02-other',2,'What other equipment is available?',undefined,{when:a=>Array.isArray(a['TR02-equipment'])&&a['TR02-equipment'].includes('Other')}),
 q('TR03',2,'Which days can you realistically train?',['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday','Variable schedule'],{multi:7}),
 q('TR03-fallback',2,'How many sessions can you reliably complete, and what fallback days work?',undefined,{when:a=>Array.isArray(a.TR03)&&a.TR03.includes('Variable schedule')}),
 q('TR04',2,'How much time can you reliably spend training?',['Under 30','30–45','45–60','60–90','Over 90 minutes']),
 q('TR05',2,'Any exercises you enjoy, dislike or struggle with? (None, unsure, or describe.)'),
 q('NU01',3,'What does a typical day of eating and drinking look like?'),
 q('NU02',3,'How would you describe your appetite?',['Low','Moderate','High','Unpredictable']),
 q('NU03',3,'Which foods do you enjoy or avoid, including cultural or religious restrictions?'),
 q('NU04',3,'What is your realistic food budget? (NGN weekly/monthly, unknown or private discussion.)'),
 q('NU05',3,'How do you normally get your meals?',['Cook myself','Family or household','Restaurants or vendors','Meal preparation service','A combination']),
 q('NU05-control',3,'Can you control or separate ingredients and portions?',['Yes','Sometimes','No','Unsure'],{when:a=>has(a,'NU05',['Family or household','A combination'])}),
 q('NU05-access',3,'Which cooking/storage tools and protein foods can you reliably access?'),
 q('NU05-scale',3,'How realistic is weighing selected foods?',['Comfortable regularly','Only selected foods','Not realistic','No scale']),
 q('LR01',4,'How much sleep do you typically get, and how well do you sleep?'),
 q('LR02',4,'How physically active and demanding is your typical day? (Activity and stress.)'),
 q('LR03',4,'Do you participate in other sports or physical activities?',['No','Yes']),
 q('LR03-detail',4,'Which activity, how many days per week and for how long?',undefined,{when:a=>a.LR03==='Yes'}),
 q('LR04',4,'What is your biggest obstacle to consistency?',['Time','Motivation','Lack of direction','Gym confidence','Food budget','Fatigue','Pain','Travel','Other','None']),
 q('LR04-other',4,'Tell us about the obstacle.',undefined,{when:a=>a.LR04==='Other'})
];
export function visibleQuestions(a: Answers) {return questions.filter(q=>!q.when||q.when(a));}
export function validAnswer(q: Question, value: unknown): boolean {
 if(q.multi) return Array.isArray(value)&&value.length>0&&value.length<=q.multi&&new Set(value).size===value.length&&value.every(v=>typeof v==='string'&&q.options?.includes(v))&&!(value.includes('Variable schedule')&&value.length>1);
 if(q.options) return typeof value==='string'&&q.options.includes(value);
 return typeof value==='string'&&value.trim().length>0&&value.length<=4000;
}
export function missingAnswers(a: Answers) {return visibleQuestions(a).filter(q=>!q.optional&&!validAnswer(q,a[q.id])).map(q=>q.id);}
export function currentAnswers(a: Answers): Answers {return Object.fromEntries(visibleQuestions(a).filter(q=>validAnswer(q,a[q.id])).map(q=>[q.id,a[q.id]]));}
export function safetyFlags(a: Answers) {
 const current=currentAnswers(a);
 return ['HS01-A','HS01-A-red','HS01-B','HS01-C','HS01-D','HS01-E','HS01-F'].filter(id=>flagged(current[id]));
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
 if(a.LR04==='Pain') holds.push('PAIN_CLARIFICATION');
 return {schemaVersion:'adaptive-v2',status:'DRAFT_REQUIRES_COACH_REVIEW',identity:{name:reg.R03,age:reg.R02,goal:reg.R01},facts,missing,holds,coachDecisions:{phase:null,trainingLevel:null,split:null,nutritionMode:null,targets:null},canPublish:false};
}
