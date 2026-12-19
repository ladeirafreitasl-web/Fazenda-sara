import type { LucideProps } from "lucide-react";

export function FarmIcon({ size = 22, children, ...props }: LucideProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      width={size}
      height={size}
      stroke="currentColor"
      strokeWidth={1.85}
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
