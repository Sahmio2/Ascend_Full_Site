"use client";

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import styles from './FiveStageAssessment.module.css';
import {
  MAX_TEXT,
  currentAnswers,
  missingAnswers,
  questions,
  safetyFlags,
  sections,
  toggleOption,
  validAnswer,
  visibleQuestions,
  type Answers,
  type MixedAnswer,
  type Question,
} from './assessmentData';


/** The first question that still needs an answer, or the last one when nothing is missing. */
const resumeAt = (answers: Answers) => missingAnswers(answers)[0] ?? visibleQuestions(answers).at(-1)!.id;

const cx = (...names: (string | false)[]) => names.filter(Boolean).join(' ');

function Control({ question, value, invalid, onChange }: {
  question: Question;
  value: unknown;
  invalid: boolean;
  onChange: (value: unknown) => void;
}) {
  const shared = {
    'aria-labelledby': 'question-prompt',
    'aria-describedby': cx(Boolean(question.help) && 'question-help', invalid && 'question-error') || undefined,
    'aria-invalid': invalid || undefined,
    maxLength: MAX_TEXT,
  };

  if (!question.options) {
    const field = {
      ...shared,
      value: typeof value === 'string' ? value : '',
      placeholder: question.placeholder ?? 'Type your answer here...',
      onChange: (event: { target: { value: string } }) => onChange(event.target.value),
    };
    return question.short
      ? <input type="text" className={styles.assessmentInput} {...field} />
      : <textarea rows={4} className={styles.assessmentTextarea} {...field} />;
  }

  const many = Boolean(question.multi || question.confirm);
  const mixed = (value ?? {}) as MixedAnswer;
  const selected: string[] = question.freeText ? mixed.selected ?? [] : Array.isArray(value) ? value : typeof value === 'string' ? [value] : [];

  function pick(option: string) {
    if (question.confirm) onChange(selected.includes(option) ? selected.filter(item => item !== option) : [...selected, option]);
    else if (question.freeText) onChange({ ...mixed, selected: toggleOption(question, selected, option) });
    else onChange(question.multi ? toggleOption(question, selected, option) : option);
  }

  return (
    <>
      <div
        role={many ? 'group' : 'radiogroup'}
        aria-labelledby="question-prompt"
        aria-describedby={shared['aria-describedby']}
        className={cx(styles.choiceList, question.options.length > 8 && styles.twoColumns)}
      >
        {question.multi && question.multi < 7 && <div className={styles.multiLimitHint}>Choose up to {question.multi} options</div>}
        {question.options.map(option => {
          const active = selected.includes(option);
          return (
            <label key={option} className={cx(styles.choiceCard, active && styles.active)}>
              <input
                className={styles.srOnly}
                type={many ? 'checkbox' : 'radio'}
                name={question.id}
                checked={active}
                onChange={() => pick(option)}
              />
              <span aria-hidden="true" className={many ? styles.choiceSquare : styles.choiceDot}>{active && '✓'}</span>
              <span className={styles.choiceLabel}>{option}</span>
            </label>
          );
        })}
      </div>
      {question.id === 'CF01' && (
        <p className={styles.noticeLink}>
          <Link href="/privacy" target="_blank">Read the privacy notice (opens in a new tab)</Link>
        </p>
      )}
      {question.freeText && (
        <label className={styles.ownWords}>
          In your own words
          <textarea
            rows={3}
            className={styles.assessmentTextarea}
            placeholder="Type details here..."
            maxLength={MAX_TEXT}
            value={mixed.text ?? ''}
            onChange={event => onChange({ ...mixed, text: event.target.value })}
          />
        </label>
      )}
      {question.id === 'HS01-A-red' && ['Yes', 'Unsure'].includes(String(value)) && (
        <p className={styles.safetyAlertBanner}>Have this checked by a doctor or physiotherapist before you train.</p>
      )}
    </>
  );
}

function StageMenu({ current, answers, disabled, onPick }: {
  current: number;
  answers: Answers;
  disabled: boolean;
  onPick: (questionId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const visible = visibleQuestions(answers);
  const missing = missingAnswers(answers);
  const answered = visible.filter(question => validAnswer(question, answers[question.id])).length;
  const sectionOf = (id: string) => questions.find(question => question.id === id)!.section;
  const furthest = missing.length ? sectionOf(missing[0]) : sections.length - 1;

  useEffect(() => {
    if (!open) return;
    function close(event: MouseEvent | KeyboardEvent) {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !menu.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  return (
    <div className={styles.topRightStageWrapper} ref={menu}>
      <button type="button" className={styles.stagePillBtn} aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className={styles.stagePillKicker}>STAGE {current + 1}/{sections.length}</span>
        <span className={styles.stagePillName}>{sections[current].name}</span>
        <span className={styles.stagePillChevron} aria-hidden="true">{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div className={styles.stageDropdownMenu}>
          <div className={styles.dropdownHeader}>
            <strong>THE {sections.length} STAGES</strong>
            <small>{answered} of {visible.length} answered</small>
          </div>
          <ol className={styles.dropdownStagesList}>
            {sections.map((section, index) => {
              const complete = index <= furthest && !missing.some(id => sectionOf(id) === index);
              return (
                <li key={section.code}>
                  <button
                    type="button"
                    className={cx(styles.dropdownStageItem, index === current && styles.active, complete && styles.complete)}
                    aria-current={index === current ? 'step' : undefined}
                    disabled={disabled || index > Math.max(furthest, current)}
                    onClick={() => { setOpen(false); onPick(visible.find(question => question.section === index)!.id); }}
                  >
                    <span className={styles.dropdownStageBadge}>{complete ? '✓' : index + 1}</span>
                    <span className={styles.dropdownStageInfo}>
                      <span className={styles.dropdownStageTitle}>{section.name}</span>
                      <span className={styles.dropdownStageDesc}>{section.short}</span>
                    </span>
                    {index === current && <span className={styles.dropdownActiveDot} aria-hidden="true">●</span>}
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </div>
  );
}

function Frame({ children, bar }: { children: React.ReactNode; bar?: React.ReactNode }) {
  return (
    <div className={styles.wrapper} data-theme="dark">
      <header className={styles.assessmentTopbar}>
        <Link href="/" aria-label="ASCEND home" className={styles.assessmentBrand}>
          <strong>ASCEND</strong>
          <span>BY SAHMI EL</span>
        </Link>
        {bar}
      </header>
      {children}
    </div>
  );
}

export default function FiveStageAssessment() {
  const [answers, setAnswers] = useState<Answers>({});
  const [currentId, setCurrentId] = useState(questions[0].id);
  const [submitted, setSubmitted] = useState(false);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [showMissing, setShowMissing] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const prompt = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch('/api/assessment', { signal: controller.signal });
        if (response.status === 401 || response.status === 403) {
          window.location.replace('/account');
          return;
        }
        if (!response.ok) throw new Error('Assessment unavailable');
        const data = await response.json();
        if (controller.signal.aborted) return;
        setAnswers(data.answers);
        setCurrentId(resumeAt(data.answers));
        setSubmitted(Boolean(data.assessment?.isSubmitted));
        setLoadState('ready');
      } catch {
        if (!controller.signal.aborted) setLoadState('error');
      }
    }
    void load();
    return () => controller.abort();
  }, []);

  function goTo(id: string) {
    setCurrentId(id);
    setShowMissing(false);
    setSaveFailed(false);
    window.scrollTo({ top: 0 });
    // Moves keyboard and screen reader users to the new question.
    requestAnimationFrame(() => prompt.current?.focus({ preventScroll: true }));
  }

  const visible = visibleQuestions(answers);
  const index = Math.max(0, visible.findIndex(question => question.id === currentId));
  const question = visible[index];
  const missing = missingAnswers(answers);
  const isLast = index === visible.length - 1;
  const invalid = showMissing && missing.includes(question.id);

  async function handleNext(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    setSaveFailed(false);
    if (missing.includes(question.id)) {
      setShowMissing(true);
      window.scrollTo({ top: 0 });
      return;
    }
    // An earlier stage can gain a question after an answer changes, so go back to it before submitting.
    if (isLast && missing.length) {
      goTo(missing[0]);
      setShowMissing(true);
      return;
    }

    setSaving(true);
    try {
      const response = await fetch('/api/assessment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers: currentAnswers(answers), isSubmitted: isLast }),
      });
      if (response.status === 401 || response.status === 403) {
        window.location.replace('/account');
        return;
      }
      if (!response.ok) throw new Error('Assessment could not be saved');
      if (isLast) {
        setSubmitted(true);
        window.scrollTo({ top: 0 });
      } else goTo(visible[index + 1].id);
    } catch {
      setSaveFailed(true);
      window.scrollTo({ top: 0 });
    } finally {
      setSaving(false);
    }
  }

  if (loadState !== 'ready') {
    return (
      <Frame>
        <main className={styles.assessmentFinishedCard}>
          <h1>Private assessment</h1>
          <p className={styles.finishedLede} role="status">
            {loadState === 'loading' ? 'Loading your assessment…' : 'We couldn’t load your assessment. Please try again.'}
          </p>
          {loadState === 'error' && <button type="button" className={styles.btnGold} onClick={() => window.location.reload()}>Try again</button>}
        </main>
      </Frame>
    );
  }

  if (submitted) {
    return (
      <Frame>
        <main className={styles.assessmentFinishedCard}>
          <div className={styles.finishedBadge}>ASSESSMENT SUBMITTED</div>
          <h1>Your foundations are recorded.</h1>
          <p className={styles.finishedLede}>
            Coach Sahmi will review your five stages personally. Your personalised training and nutrition programme is due within <strong>5 business days</strong>.
          </p>
          {safetyFlags(answers).length > 0 && (
            <p className={styles.safetyAlertBanner}>
              <strong>Safety review:</strong> You mentioned something health-related, so Sahmi will review it first and may ask for more detail before coaching starts.
            </p>
          )}
          <div className={styles.stageReviewGrid}>
            <h2>Completed stages</h2>
            <ul>
              {sections.map((section, item) => (
                <li key={section.code}>
                  <span className={styles.stageCheck} aria-hidden="true">✓</span>
                  <strong>Stage {item + 1}: {section.name}</strong>
                  <small>{section.short}</small>
                </li>
              ))}
            </ul>
          </div>
          <div className={styles.finishedActions}>
            <Link href="/account" className={styles.btnGold}>Go to my account</Link>
            <button type="button" className={styles.btnSecondary} onClick={() => { setSubmitted(false); goTo(questions[0].id); }}>Review my answers</button>
          </div>
        </main>
      </Frame>
    );
  }

  const section = sections[question.section];
  const error = saveFailed
    ? 'We couldn’t save your answers. Try again to continue.'
    : !invalid ? null
    : question.confirm ? 'Please confirm every statement to continue.'
    : question.options ? 'Please choose an answer to continue.'
    : 'Please write an answer to continue.';

  return (
    <Frame
      bar={(
        <>
          <div className={styles.assessmentProgressIndicator}>
            <span>QUESTION {index + 1} OF {visible.length}</span>
            <div className={styles.assessmentProgressBar}>
              <div style={{ width: `${Math.round(((index + 1) / visible.length) * 100)}%` }} />
            </div>
          </div>
          <StageMenu current={question.section} answers={answers} disabled={saving} onPick={goTo} />
        </>
      )}
    >
      <main className={styles.assessmentLayout}>
        {error && <div className={styles.assessmentErrorBanner} id="question-error" role="alert">{error}</div>}
        <div className={styles.questionStageEyebrow}>
          <span className={styles.stageCodePill}>{question.id.slice(0, 2)}</span>
          <span className={styles.stageEyebrowText}>STAGE {question.section + 1}: {section.name}</span>
        </div>
        <form className={styles.questionItemCard} onSubmit={handleNext} noValidate>
          <div className={styles.questionHeader}>
            <span className={styles.questionId}>{question.id.split('-')[0]}</span>
            <span className={question.optional ? styles.optPill : styles.reqPill}>{question.optional ? 'Optional' : 'Required'}</span>
          </div>
          <h1 className={styles.questionPrompt} id="question-prompt" ref={prompt} tabIndex={-1}>{question.prompt}</h1>
          {question.help && <p className={styles.questionHelp} id="question-help">{question.help}</p>}
          <div className={styles.questionControlWrap}>
            <Control
              key={question.id}
              question={question}
              value={answers[question.id]}
              invalid={invalid}
              onChange={value => setAnswers(previous => ({ ...previous, [question.id]: value }))}
            />
          </div>
          <div className={styles.assessmentNavigationBar}>
            {index > 0 && <button type="button" className={styles.btnSecondary} onClick={() => goTo(visible[index - 1].id)} disabled={saving}>← Previous</button>}
            <button type="submit" className={styles.btnGold} disabled={saving}>
              {saving ? 'Saving…' : isLast ? 'Submit assessment →' : 'Continue →'}
            </button>
          </div>
        </form>
      </main>
    </Frame>
  );
}
