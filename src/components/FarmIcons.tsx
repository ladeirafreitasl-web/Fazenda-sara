import type { LucideProps } from "lucide-react";

export function FarmIcon({ size = 22, children, ...props }: LucideProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      width={size}
      height={size}
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export function RanchGate(props: LucideProps) {
  return (
    <FarmIcon {...props}>
      <path d="M2 20V5l1.5-1L5 5v15H2Zm17 0V5l1.5-1L22 5v15h-3Z" />
      <path d="M5 7h14M5 12h14M5 17h14M5 17 19 7" />
    </FarmIcon>
  );
}

export function Pasture(props: LucideProps) {
  return (
    <FarmIcon {...props}>
      <path d="M2 13q9 .2 16 8M2 17q4 .2 8 4M22 11q-7 0-13 3.6m13 .4q-5 0-8.5 2.2M6 11a5 5 0 0 1 10-2" />
      <path d="M11 2v.5M3.5 5l.5.5m14-.5-.5.5" />
    </FarmIcon>
  );
}

// Pictogramas dos módulos, todos na mesma grade de 24 unidades.
export function Breeding(props: LucideProps) {
  return (
    <FarmIcon {...props}>
      <path d="M5 2c0 10 14 10 14 20M19 2C19 12 5 12 5 22" />
      <path d="M6 5h12M9 9h6m-6 6h6m-9 4h12" />
    </FarmIcon>
  );
}

export function AnimalHealth(props: LucideProps) {
  return (
    <FarmIcon {...props}>
      <path d="M12 2 3.5 5v6c0 5.2 4 8.8 8.5 11 4.5-2.2 8.5-5.8 8.5-11V5L12 2Z" />
      <path d="M9 11h6m-3-3v6" />
    </FarmIcon>
  );
}

export function FieldBook(props: LucideProps) {
  return (
    <FarmIcon {...props}>
      <rect x="4" y="3.5" width="16" height="18" rx="2" />
      <path d="M8 2v3m8-3v3M8 10h8m-8 5 2.5 2.5L16 12" />
    </FarmIcon>
  );
}

export function Storehouse(props: LucideProps) {
  return (
    <FarmIcon {...props}>
      <path d="m2 10 3-5 7-3 7 3 3 5M4 8v13h16V8M8 21V11h8v10M8 11l8 10m0-10L8 21M11 7h2" />
    </FarmIcon>
  );
}

export function Finance(props: LucideProps) {
  return (
    <FarmIcon {...props}>
      <ellipse cx="8.5" cy="6" rx="6" ry="3" />
      <path d="M2.5 6v10c0 1.7 2.7 3 6 3h1M2.5 11c0 1.6 2.8 3 6 3M14.5 6v3" />
      <circle cx="16.5" cy="15.5" r="5.5" />
      <path d="M16.5 14v3" />
    </FarmIcon>
  );
}

export function Reports(props: LucideProps) {
  return (
    <FarmIcon {...props}>
      <path d="M4 4a2 2 0 0 1 2-2h9l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4ZM14 2v6h6M8 17v-3m4 3v-7m4 7v-5" />
    </FarmIcon>
  );
}

export function LandMap(props: LucideProps) {
  return (
    <FarmIcon {...props}>
      <path d="m2 6 6.5-3 7 3L22 3v15l-6.5 3-7-3L2 21V6ZM8.5 3v15m7-12v15M2 14l6.5-5m7 7 6.5-6" />
    </FarmIcon>
  );
}

export function Administration(props: LucideProps) {
  return (
    <FarmIcon {...props}>
      <circle cx="9" cy="7.5" r="4" />
      <path d="M2 20v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v1M16 4a3.5 3.5 0 0 1 0 7M18 14q4 1 4 6" />
    </FarmIcon>
  );
}

export function Feed(props: LucideProps) {
  return (
    <FarmIcon {...props}>
      <path d="M12 22V8m0 1C9 7 9 5 12 2c3 3 3 5 0 7ZM12 14C7 14 5 12 5 8c4 0 7 2 7 6Zm0 0c5 0 7-2 7-6-4 0-7 2-7 6ZM12 20c-4 0-7-1-8-5m8 5c4 0 7-1 8-5" />
    </FarmIcon>
  );
}
