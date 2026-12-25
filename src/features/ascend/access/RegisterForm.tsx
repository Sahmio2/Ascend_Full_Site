"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AccessShell from "./AccessShell";
import { errorText, requestError } from "./requestError";
import { whatsappNumber } from "@/features/ascend/whatsapp";

interface StepChoice {
  id: string;
  type: "choice";
  question: string;
  help: string;
  options: string[];
}

interface StepInput {
  id: string;
  type: "text" | "tel" | "email";
  question: string;
  help: string;
  label: string;
  placeholder: string;
}

type Step = StepChoice | StepInput;

const STEPS: Step[] = [
  {
    id: "mainGoal",
    type: "choice",
    question: "What's your main physique goal?",
    help: "Choose what matters most to you right now. You can tell Sahmi more later.",
    options: [
      "Lose body fat",
      "Build muscle",
      "Build muscle and lose fat",
      "Get stronger",
      "Improve my overall physique",
      "Not sure yet",
    ],
  },
  {
    id: "gymExperience",
    type: "choice",
    question: "Which best describes your gym experience?",
    help: "You do not need previous gym experience to join ASCEND.",
    options: [
      "Completely new",
      "Tried but stopped",
      "Train inconsistently",
      "Currently train regularly",
    ],
  },
  {
    id: "trainingLocation",
    type: "choice",
    question: "Where can you realistically train?",
    help: "Choose what you can use now, not what you hope to have later.",
    options: [
      "A gym",
      "Home with equipment",
      "Both",
      "Home without equipment",
      "No reliable training space yet",
    ],
  },
  {
    id: "daysPerWeek",
    type: "choice",
    question: "How many days per week can you realistically train?",
    help: "Choose what you can repeat most weeks, even when life gets busy.",
    options: ["1 day", "2 days", "3 days", "4 days", "5 or more days"],
  },
  {
    id: "ageRange",
    type: "choice",
    question: "Which age group are you in?",
    help: "ASCEND accepts clients aged 16 and above. Ages 16–17 need guardian consent before paid coaching begins.",
    options: ["Under 16", "16–17", "18–24", "25–34", "35–44", "45+"],
  },
  {
    id: "medicalClearance",
    type: "choice",
    question: "Has a medical professional advised you to seek clearance before exercising?",
    help: "If you choose Yes or Unsure, Sahmi needs to check this before coaching can start.",
    options: ["No", "Yes", "Unsure"],
  },
  {
    id: "readySevenDays",
    type: "choice",
    question: "If there’s a free place, can you start within the next seven days?",
    help: "This is only about your availability.",
    options: ["Yes", "No"],
  },
  {
    id: "firstName",
    type: "text",
    question: "What's your first name?",
    help: "So Sahmi knows what to call you.",
    label: "First name",
    placeholder: "e.g. Samuel",
  },
  {
    id: "whatsappNumber",
    type: "tel",
    question: "What's your WhatsApp number?",
    help: "Sahmi may use this to contact you about your coaching.",
    label: "WhatsApp number",
    placeholder: "0801 234 5678",
  },
  {
    id: "email",
    type: "email",
    question: "What's your email address?",
    help: "We’ll email you a 6-digit code to confirm it’s yours. You don’t need a password.",
    label: "Email address",
    placeholder: "you@example.com",
  },
];

const autoComplete: Record<string, string> = { firstName: "given-name", whatsappNumber: "tel", email: "email" };

/** Kept in this browser tab only, and removed once the email address is verified. */
const DRAFT_KEY = "ascend_registration_draft";

/** Moves keyboard and screen reader users to the new question. Text questions focus their own box. */
function focusQuestion() {
  window.scrollTo({ top: 0 });
  requestAnimationFrame(() => {
    if (!document.getElementById("step-field")) document.getElementById("access-title")?.focus({ preventScroll: true });
  });
}

export default function RegisterForm({ signedIn }: { signedIn: boolean }) {
  const router = useRouter();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isUnder16, setIsUnder16] = useState(false);

  const [draftLoaded, setDraftLoaded] = useState(false);

  useEffect(() => {
    try {
      const draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || "null");
      if (draft?.answers && STEPS[draft.index]) {
        setAnswers(draft.answers);
        setCurrentIndex(draft.index);
      }
    } catch {}
    setDraftLoaded(true);
  }, []);

  useEffect(() => {
    if (!draftLoaded) return;
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ answers, index: currentIndex }));
    } catch {}
  }, [draftLoaded, answers, currentIndex]);

  const currentStep = STEPS[currentIndex];
  const currentAnswer = answers[currentStep?.id] || "";

  const isValidAnswer = (step: Step, val: string): boolean => {
    const trimmed = val.trim();
    if (!trimmed) return false;
    if (step.type === "choice") {
      return step.options.includes(trimmed);
    }
    if (step.id === "firstName") {
      return trimmed.length >= 2;
    }
    if (step.id === "whatsappNumber") {
      return whatsappNumber(trimmed) !== null;
    }
    if (step.id === "email") {
      return trimmed.includes("@") && trimmed.includes(".");
    }
    return true;
  };

  const handleSelectChoice = (option: string) => {
    setAnswers((prev) => ({ ...prev, [currentStep.id]: option }));
    setError(null);
  };

  const handleInputChange = (val: string) => {
    setAnswers((prev) => ({ ...prev, [currentStep.id]: val }));
    setError(null);
  };

  const handleAdvance = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    if (!isValidAnswer(currentStep, currentAnswer)) {
      if (currentStep.type === "choice") {
        setError("Please choose an option to continue.");
      } else if (currentStep.id === "whatsappNumber") {
        setError("Check this number. Write it like 0801 234 5678, or start with + and your country code.");
      } else if (currentStep.id === "email") {
        setError("Check this email address. It should look like you@example.com.");
      } else {
        setError("Enter at least 2 letters.");
      }
      return;
    }

    if (currentStep.id === "ageRange" && currentAnswer === "Under 16") {
      setIsUnder16(true);
      return;
    }

    // If not final step, advance
    if (currentIndex < STEPS.length - 1) {
      setCurrentIndex((prev) => prev + 1);
      setError(null);
      focusQuestion();
      return;
    }

    // Final step: Submit complete screening & dispatch OTP
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/screening", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: window.location.origin,
        },
        body: JSON.stringify({
          firstName: answers.firstName || "",
          whatsappNumber: whatsappNumber(answers.whatsappNumber || "") ?? "",
          email: (answers.email || currentAnswer).trim().toLowerCase(),
          mainGoal: answers.mainGoal || "",
          gymExperience: answers.gymExperience || "",
          trainingLocation: answers.trainingLocation || "",
          daysPerWeek: answers.daysPerWeek || "",
          ageRange: answers.ageRange || "",
          medicalClearance: answers.medicalClearance || "No",
          readySevenDays: answers.readySevenDays || "Yes",
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw requestError(data, "We couldn’t complete your registration. Please try again.");
      }

      const emailVal = (answers.email || currentAnswer).trim().toLowerCase();
      sessionStorage.setItem("ascend_login_email", emailVal);
      if (data.registrationToken) {
        sessionStorage.setItem("ascend_registration_token", data.registrationToken);
      }
      if (data.devCode) {
        sessionStorage.setItem("ascend_dev_otp", data.devCode);
      }

      router.push(`/verify-email?email=${encodeURIComponent(emailVal)}&context=signup`);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
    }
  };

  const handleBack = () => {
    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
      setError(null);
      focusQuestion();
    }
  };

  if (isUnder16) {
    return (
      <AccessShell
        title="ASCEND is for ages 16 and over"
        description="You can’t register for coaching yet. We haven’t created an account or saved your answers to one."
        signedIn={signedIn}
      >
        <div className="access-panel">
          <button
            type="button"
            className="access-btn-main"
            onClick={() => {
              setIsUnder16(false);
              setCurrentIndex(0);
              setAnswers({});
            }}
          >
            Start again
          </button>
        </div>
      </AccessShell>
    );
  }

  const progressPercent = Math.round(((currentIndex + 1) / STEPS.length) * 100);

  return (
    <AccessShell
      title={currentStep.question}
      description={currentStep.help}
      crumb={`Question ${currentIndex + 1} of ${STEPS.length}`}
      signedIn={signedIn}
    >
      <form className="access-panel" onSubmit={handleAdvance} noValidate>
        {/* Progress Bar */}
        <div className="access-progress-track">
          <div className="access-progress-fill" style={{ width: `${progressPercent}%` }} />
        </div>

        {/* Input by step type */}
        {currentStep.type === "choice" ? (
          <div className="access-choice-list" role="radiogroup" aria-labelledby="access-title">
            {currentStep.options.map((option) => {
              const isSelected = currentAnswer === option;
              return (
                <label key={option} className={isSelected ? "access-choice-btn is-selected" : "access-choice-btn"}>
                  <input
                    type="radio"
                    name={currentStep.id}
                    checked={isSelected}
                    onChange={() => handleSelectChoice(option)}
                  />
                  <span className="access-choice-radio" aria-hidden="true" />
                  <span>{option}</span>
                </label>
              );
            })}
          </div>
        ) : (
          <div className="access-field" style={{ marginBottom: "24px" }}>
            <label htmlFor="step-field">{currentStep.label}</label>
            <input
              key={currentStep.id}
              id="step-field"
              type={currentStep.type}
              className="access-input"
              placeholder={currentStep.placeholder}
              value={currentAnswer}
              onChange={(e) => handleInputChange(e.target.value)}
              required
              autoFocus
              autoComplete={autoComplete[currentStep.id]}
              disabled={loading}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "step-error" : undefined}
            />
          </div>
        )}

        {error && (
          <div className="access-alert err" id="step-error" role="alert">
            {error}
          </div>
        )}

        {/* Action Controls */}
        <div style={{ display: "flex", gap: "10px", marginTop: "10px" }}>
          {currentIndex > 0 && (
            <button
              type="button"
              className="access-btn-secondary"
              onClick={handleBack}
              disabled={loading}
              style={{ width: "auto", whiteSpace: "nowrap" }}
            >
              Back
            </button>
          )}
          <button type="submit" className="access-btn-main" disabled={loading} style={{ flex: 1 }}>
            {loading ? "Sending your code…" : currentIndex === STEPS.length - 1 ? "Finish registration" : "Continue"}
          </button>
        </div>

        <p className="access-privacy-link">
          Your answers are private. Read our{" "}
          <Link href="/privacy" target="_blank">privacy notice (opens in a new tab)</Link>.
        </p>

        <div className="access-mini-foot">
          {signedIn
            ? <Link href="/account">Back to your account</Link>
            : <>Already registered? <Link href="/login">Sign in</Link></>}
        </div>
      </form>
    </AccessShell>
  );
}
