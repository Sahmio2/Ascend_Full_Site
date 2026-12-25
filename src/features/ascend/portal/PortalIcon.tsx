const paths = {
  home: "M3.5 10 12 3l8.5 7v10h-6v-6h-5v6h-6z",
  calendar: "M6 6h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zm2-3v6m8-6v6M4 11h16",
  meal: "M3 12h18c-.8 4.3-4 7-9 7s-8.2-2.7-9-7zm5 8h8M9 4c-2 2 2 2.5 0 4m6-4c-2 2 2 2.5 0 4",
  chevron: "m9 5 7 7-7 7",
  arrow: "M5 12h14m-6-6 6 6-6 6",
  back: "m15 5-7 7 7 7",
} as const;

export default function PortalIcon({ name }: { name: keyof typeof paths }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}
