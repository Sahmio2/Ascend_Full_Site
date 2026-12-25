const paths = {
  home: "M3.5 10 12 3l8.5 7v10h-6v-6h-5v6h-6z",
  calendar: "M6 6h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zm2-3v6m8-6v6M4 11h16",
  chart: "M5 20v-6m5 6V9m5 11V5m5 15V3",
  chat: "M20.5 11a8 8 0 0 1-8.5 8c-1 0-2-.2-2.9-.5L5 21l.9-4a7.5 7.5 0 0 1-2.4-6 8.5 8.5 0 0 1 17 0zM8 11.5h8",
  meal: "M3 12h18c-.8 4.3-4 7-9 7s-8.2-2.7-9-7zm5 8h8M9 4c-2 2 2 2.5 0 4m6-4c-2 2 2 2.5 0 4",
  lift: "M2 10v4m4-7v10m12-10v10m4-7v4M6 12h12",
  basket: "m3 10 1.6 9h14.8L21 10H3zm5 0 4-6 4 6m-7 3v3m6-3v3",
  chevron: "m9 5 7 7-7 7",
  user: "M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4 21a8 8 0 0 1 16 0z",
  close: "m6 6 12 12M6 18 18 6",
  arrow: "M5 12h14m-6-6 6 6-6 6",
  back: "m15 5-7 7 7 7",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 4v5l3 2",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  play: "M8 5l11 7-11 7z",
  check: "m5 12 4.5 4.5L19 7",
  plus: "M12 6v12M6 12h12",
  minus: "M6 12h12",
  swap: "M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4",
  note: "M4 20l4-1L19 8l-3-3L5 16z",
  camera: "M4 8h3l1.500-2.500h7L17 8h3v11H4zM12 16.500a3.200 3.200 0 1 0 0-6.400 3.200 3.200 0 0 0 0 6.400z",
  barcode: "M4 7V4h3m10 0h3v3m0 10v3h-3M7 20H4v-3M8 8v8m3-8v8m3-8v8m2.500-8v8",
  alert: "M12 4 2.5 20h19zM12 10v4m0 3h.01",
} as const;

export default function PortalIcon({ name }: { name: keyof typeof paths }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}
