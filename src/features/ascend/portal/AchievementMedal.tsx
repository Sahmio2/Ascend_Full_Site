const icons: Record<string, string> = {
  "The Iron Total": "M2.5 12h19M6 7v10M9 5v14M15 5v14M18 7v10",
  Forge: "M8 6h13c0 3-3 5-6 5v3l3 4H7l3-4v-3C6 11 3.5 9 3 6.5h5z",
  Rise: "M4 4h16M12 20V9m-5 5 5-5 5 5",
  Balance: "M12 4v16M8 20h8M5 7h14M5 7l-2.5 6h5zM19 7l-2.5 6h5z",
  Beyond: "M2.5 19 10 6l4.5 7.5L16.5 11l5 8zM10 6V3l3 1.2-3 1.2",
  "The Practice": "M12 13V8M12 10c-4 0-6-2-6-6 4 0 6 2 6 6zM12 8c0-3 2-5 6-5 0 4-2 6-6 6M4 13h16M12 13v8M12 15c-1 3-3 4-6 4M12 15c1 3 3 4 6 4",
  Mastery: "M12 3l7.5 3v5.5c0 4.5-3 7.5-7.5 9.5-4.5-2-7.5-5-7.5-9.5V6zM8.5 12l2.5 2.5 4.5-5",
  "The Path": "M3 20h4.5v-4.5H12V11h4.5V6.5H21",
};

/** The gradients every gold medal on the page uses. Render once per page. */
export function MedalColours() {
  return <svg className="ac-medal-colours" aria-hidden="true"><defs>
    <linearGradient id="ac-medal-rim" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#EBD79F" /><stop offset="1" stopColor="#A48138" /></linearGradient>
    <linearGradient id="ac-medal-face" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#C09B50" /><stop offset="1" stopColor="#DDC384" /></linearGradient>
  </defs></svg>;
}

/** Gold once something in the group is earned, an open ring before that. */
export default function AchievementMedal({ group, earned }: { group: string; earned: boolean }) {
  const icon = icons[group];
  if (!earned) {
    return <svg className="ac-medal" aria-hidden="true" viewBox="0 0 64 64" fill="none">
      <circle cx="32" cy="32" r="29" fill="var(--ascend-canvas)" stroke="var(--ascend-divider)" strokeWidth="4" />
      <path transform="translate(17 17) scale(1.25)" d={icon} stroke="var(--ascend-text-muted)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>;
  }
  return <svg className="ac-medal" aria-hidden="true" viewBox="0 0 64 64" fill="none">
    <circle cx="32" cy="32" r="31" fill="url(#ac-medal-rim)" />
    <circle cx="32" cy="32" r="29.6" stroke="#8A6B25" strokeWidth="1.6" strokeDasharray=".9 1.4" />
    <circle cx="32" cy="32" r="26" fill="url(#ac-medal-face)" stroke="#8A6B25" strokeWidth=".8" />
    <g strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6">
      <path transform="translate(16.4 17) scale(1.3)" d={icon} stroke="#F3E2B4" />
      <path transform="translate(16.4 16.2) scale(1.3)" d={icon} stroke="#4A380F" />
    </g>
  </svg>;
}
