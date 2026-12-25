"use client";

import { useState } from "react";

type SessionKey = "A" | "B" | "C";

/* Example content only. Sessions follow the beginner defaults (full body, 5 exercises,
   2–3 sets) and meals come from the ASCEND meal library. No client data. */
const SESSIONS: Record<SessionKey, { name: string; work: string }[]> = {
  A: [
    { name: "Leg press", work: "3 sets of 8–12" },
    { name: "Dumbbell bench press", work: "3 sets of 8–12" },
    { name: "Seated cable row", work: "3 sets of 8–12" },
    { name: "Dumbbell lateral raise", work: "2 sets of 12–20" },
    { name: "Cable crunch", work: "2 sets of 12–20" },
  ],
  B: [
    { name: "Dumbbell Romanian deadlift", work: "3 sets of 8–12" },
    { name: "Lat pulldown", work: "3 sets of 8–12" },
    { name: "Incline press", work: "3 sets of 8–12" },
    { name: "Hamstring curl", work: "2 sets of 12–20" },
    { name: "Calf raise", work: "2 sets of 12–20" },
  ],
  C: [
    { name: "Goblet squat", work: "3 sets of 8–12" },
    { name: "Machine chest press", work: "3 sets of 8–12" },
    { name: "Chest-supported row", work: "3 sets of 8–12" },
    { name: "Back extension", work: "2 sets of 10–15" },
    { name: "Cable lateral raise", work: "2 sets of 12–20" },
  ],
};

const DAYS = [
  { name: "Monday", breakfast: "Akara and pap with boiled eggs", main: "Jollof rice with chicken" },
  { name: "Tuesday", breakfast: "Plantain omelette", main: "Egusi soup with eba" },
  { name: "Wednesday", breakfast: "Moi moi and pap", main: "Rice and beans with fish" },
  { name: "Thursday", breakfast: "Oats with milk and banana", main: "Catfish pepper soup with yam" },
  { name: "Friday", breakfast: "Okpa with a boiled egg", main: "Jollof spaghetti with chicken" },
  { name: "Saturday", breakfast: "Akara and pap with boiled eggs", main: "Ogbono soup with amala" },
  { name: "Sunday", breakfast: "Plantain omelette", main: "Fried rice with chicken" },
];

const PLANS: Record<2 | 3, Partial<Record<number, SessionKey>>> = {
  2: { 0: "A", 3: "B" },
  3: { 0: "A", 2: "B", 4: "C" },
};

export function ExampleWeek() {
  const [daysPerWeek, setDaysPerWeek] = useState<2 | 3>(3);
  const [selected, setSelected] = useState(0);
  const plan = PLANS[daysPerWeek];
  const day = DAYS[selected];
  const session = plan[selected];

  return (
    <div className="week">
      <div className="week-choice" role="group" aria-label="Days you can train">
        <span>I can train</span>
        {([2, 3] as const).map((count) => (
          <button
            key={count}
            type="button"
            aria-pressed={daysPerWeek === count}
            onClick={() => setDaysPerWeek(count)}
          >
            {count} days a week
          </button>
        ))}
      </div>

      <div className="week-days" role="group" aria-label="Days of the example week">
        {DAYS.map(({ name }, index) => (
          <button
            key={name}
            type="button"
            className={plan[index] ? "week-day is-training" : "week-day"}
            aria-pressed={selected === index}
            aria-label={`${name}, ${plan[index] ? `Full body ${plan[index]}` : "rest"}`}
            onClick={() => setSelected(index)}
          >
            <span className="week-day-name">{name.slice(0, 3)}</span>
            <span className="week-day-session">
              {plan[index] ? (
                <>
                  <span className="week-day-long">Full body </span>
                  {plan[index]}
                </>
              ) : (
                "Rest"
              )}
            </span>
          </button>
        ))}
      </div>

      <div className="week-detail" aria-live="polite">
        <div>
          <h3>{session ? `${day.name}: Full body ${session}` : `${day.name}: Rest`}</h3>
          {session ? (
            <ul className="week-list">
              {SESSIONS[session].map((exercise) => (
                <li key={exercise.name}>
                  <span>{exercise.name}</span>
                  <span>{exercise.work}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p>No lifting today. An easy walk is plenty.</p>
          )}
        </div>
        <div>
          <h3>What you could eat</h3>
          <ul className="week-list">
            <li>
              <span>Breakfast</span>
              <span>{day.breakfast}</span>
            </li>
            <li>
              <span>Main meal</span>
              <span>{day.main}</span>
            </li>
          </ul>
          <p>In your own plan, portions and swaps are given in grams.</p>
        </div>
      </div>

      <p className="week-note">
        This is an example, not a client&apos;s plan. Yours is built from your assessment and approved by Sahmi.
      </p>
    </div>
  );
}
