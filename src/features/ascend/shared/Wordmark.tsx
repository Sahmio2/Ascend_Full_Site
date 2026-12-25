import Link from "next/link";

export default function Wordmark({ href = "/", label = "ASCEND home", tagline = "BY SAHMI EL" }: {
  href?: string;
  label?: string;
  tagline?: string;
}) {
  return (
    <Link className="ascend-wordmark" href={href} aria-label={label}>
      ASCEND
      <span>{tagline}</span>
    </Link>
  );
}
