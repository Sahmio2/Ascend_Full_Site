"use client";

import { useEffect, useState } from 'react';
import Link from 'next/link';
import styles from './FiveStageAssessment.module.css';
import {
  MAX_TEXT,
  currentAnswers,
  missingAnswers,
  questions,
  safetyFlags,
  screens,
  sections,
  toggleOption,
  validAnswer,
  visibleQuestions,
  type Answers,
  type MixedAnswer,
  type Question,
} from './assessmentData';

const byId = new Map(questions.map(question => [question.id, question]));
const sectionOf = (screen: number) => byId.get(screens[screen][0])!.section;

/** The first screen that still needs an answer, or the last one when nothing is missing. */
function resumeScreen(answers: Answers) {
  const missing = missingAnswers(answers);
  const index = screens.findIndex(ids => ids.some(id => missing.includes(id)));
  return index === -1 ? screens.length - 1 : index;
}

function Options({ question, selected, onPick }: { question: Question; selected: string[]; onPick: (option: string) => void }) {
  const many = Boolean(question.multi || question.confirm);
  return (
    <div className={many && !question.confirm ? styles.chips : styles.options}>
      {question.options!.map(option => (
        <label key={option} className={styles.option}>
          <input
            type={many ? 'checkbox' : 'radio'}
            name={question.id}
            checked={selected.includes(option)}
            onChange={() => onPick(option)}
          />
          <span>{option}</span>
        </label>
      ))}
    </div>
  );
}

function Field({ question, value, invalid, onChange }: {
  question: Question;
  value: unknown;
  invalid: boolean;
  onChange: (value: unknown) => void;
}) {
  const hint = question.help || (question.multi && question.multi < 7 ? `Choose up to ${question.multi}.` : undefined);
  const described = [hint && `${question.id}-help`, invalid && `${question.id}-error`].filter(Boolean).join(' ') || undefined;
  const heading = <>{question.prompt}{question.optional && <small> Optional</small>}</>;
  const error = invalid && (
    <p className={styles.fieldError} id={`${question.id}-error`}>
      {question.confirm ? 'Tick each statement to continue.' : question.options ? 'Choose an answer to continue.' : 'Write an answer to continue.'}
    </p>
  );

  if (!question.options) {
    const props = {
      id: question.id,
      value: typeof value === 'string' ? value : '',
      maxLength: MAX_TEXT,
      placeholder: question.placeholder,
      'aria-describedby': described,
      'aria-invalid': invalid || undefined,
      onChange: (event: { target: { value: string } }) => onChange(event.target.value),
    };
    return (
      <div className={styles.question}>
        <label className={styles.prompt} htmlFor={question.id}>{heading}</label>
        {hint && <p className={styles.help} id={`${question.id}-help`}>{hint}</p>}
        {question.short ? <input type="text" {...props} /> : <textarea rows={3} {...props} />}
        {error}
      </div>
    );
  }

  const mixed = (value ?? {}) as MixedAnswer;
  const selected = question.freeText ? mixed.selected ?? [] : Array.isArray(value) ? value : typeof value === 'string' ? [value] : [];

  function pick(option: string) {
    if (question.confirm) onChange(selected.includes(option) ? selected.filter(item => item !== option) : [...selected, option]);
    else if (question.freeText) onChange({ ...mixed, selected: toggleOption(question, selected, option) });
    else onChange(question.multi ? toggleOption(question, selected, option) : option);
  }

  return (
    <fieldset className={styles.question} aria-describedby={described}>
      <legend className={styles.prompt}>{heading}</legend>
      {hint && <p className={styles.help} id={`${question.id}-help`}>{hint}</p>}
      <Options question={question} selected={selected} onPick={pick} />
      {question.freeText && (
        <textarea
          rows={3}
          aria-label={`${question.prompt} In your own words`}
          placeholder="In your own words"
          maxLength={MAX_TEXT}
          value={mixed.text ?? ''}
          onChange={event => onChange({ ...mixed, text: event.target.value })}
        />
      )}
      {question.id === 'HS01-A-red' && ['Yes', 'Unsure'].includes(String(value)) && (
        <p className={styles.notice}>Have this checked by a doctor or physiotherapist before you train.</p>
      )}
      {error}
    </fieldset>
  );
}

function TopBar({ children }: { children?: React.ReactNode }) {
  return (
    <header className={styles.topbar}>
      <Link href="/" aria-label="ASCEND home" className={styles.brand}>
        <strong>ASCEND</strong>
        <span>BY SAHMI EL</span>
      </Link>
      {children}
    </header>
  );
}

export default function FiveStageAssessment() {
  const [answers, setAnswers] = useState<Answers>({});
  const [screen, setScreen] = useState(0);
  const [submitted, setSubmitted] = useState(false);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [showMissing, setShowMissing] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [saving, setSaving] = useState(false);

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
        setScreen(resumeScreen(data.answers));
        setSubmitted(Boolean(data.assessment?.isSubmitted));
        setLoadState('ready');
      } catch {
        if (!controller.signal.aborted) setLoadState('error');
      }
    }
    void load();
    return () => controller.abort();
  }, []);

  function goTo(next: number) {
    setScreen(next);
    setShowMissing(false);
    setSaveFailed(false);
    window.scrollTo({ top: 0 });
  }

  const shown = visibleQuestions(answers).filter(question => screens[screen].includes(question.id));
  const missing = missingAnswers(answers);
  const missingHere = shown.filter(question => missing.includes(question.id));
  const isLast = screen === screens.length - 1;

  async function handleNext(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    setSaveFailed(false);
    if (missingHere.length) {
      setShowMissing(true);
      const first = document.getElementById(`field-${missingHere[0].id}`);
      first?.scrollIntoView({ block: 'center' });
      first?.querySelector<HTMLElement>('input, textarea')?.focus({ preventScroll: true });
      return;
    }
    // An earlier screen can gain a question after an answer changes, so go back to it before submitting.
    if (isLast && missing.length) {
      goTo(resumeScreen(answers));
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
      } else goTo(screen + 1);
    } catch {
      setSaveFailed(true);
    } finally {
      setSaving(false);
    }
  }

  if (loadState !== 'ready') {
    return (
      <div className={styles.wrapper} data-theme="dark">
        <TopBar />
        <main className={styles.finished}>
          <h1>Private assessment</h1>
          <p role="status">
            {loadState === 'loading' ? 'Loading your assessment…' : 'We couldn’t load your assessment. Please try again.'}
          </p>
          {loadState === 'error' && <button type="button" className={styles.primary} onClick={() => window.location.reload()}>Try again</button>}
        </main>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className={styles.wrapper} data-theme="dark">
        <TopBar />
        <main className={styles.finished}>
          <h1>Your assessment is in.</h1>
          <p>Sahmi will review it personally. Your training and nutrition programme is due within five business days.</p>
          {safetyFlags(answers).length > 0 && (
            <p className={styles.notice}>
              You mentioned something health-related, so Sahmi will review it first and may ask for more detail before coaching starts.
            </p>
          )}
          <div className={styles.actions}>
            <button type="button" className={styles.secondary} onClick={() => { setSubmitted(false); goTo(0); }}>Review my answers</button>
            <Link href="/account" className={styles.primary}>Go to my account</Link>
          </div>
        </main>
      </div>
    );
  }

  const section = sectionOf(screen);
  return (
    <div className={styles.wrapper} data-theme="dark">
      <TopBar>
        <p className={styles.stage}>Stage {section + 1} of {sections.length}<span>{sections[section].name}</span></p>
      </TopBar>
      <main className={styles.layout}>
        <h1 className={styles.srOnly}>Private assessment</h1>
        <ol className={styles.progress} aria-label="Stages">
          {sections.map(({ code, name }, index) => {
            const first = screens.findIndex((_, item) => sectionOf(item) === index);
            const reachable = screens.slice(0, first).every(ids => !ids.some(id => missing.includes(id)));
            return (
              <li key={code}>
                <button
                  type="button"
                  aria-current={index === section ? 'step' : undefined}
                  data-done={index < section || undefined}
                  disabled={saving || (index > section && !reachable)}
                  onClick={() => goTo(first)}
                >
                  <span className={styles.srOnly}>{name}</span>
                </button>
              </li>
            );
          })}
        </ol>

        <form className={styles.card} onSubmit={handleNext} noValidate>
          {shown.map(question => (
            <div key={question.id} id={`field-${question.id}`}>
              <Field
                question={question}
                value={answers[question.id]}
                invalid={showMissing && !question.optional && !validAnswer(question, answers[question.id])}
                onChange={value => setAnswers(previous => ({ ...previous, [question.id]: value }))}
              />
            </div>
          ))}
          {saveFailed && <p className={styles.fieldError} role="alert">We couldn’t save your answers. Try again to continue.</p>}
          <div className={styles.actions}>
            {screen > 0 && <button type="button" className={styles.secondary} onClick={() => goTo(screen - 1)} disabled={saving}>Back</button>}
            <button type="submit" className={styles.primary} disabled={saving}>
              {saving ? 'Saving…' : isLast ? 'Submit assessment' : 'Continue'}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
