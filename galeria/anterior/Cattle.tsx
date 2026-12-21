import type { LucideProps } from "lucide-react";
import { FarmIcon } from "./FarmIcons";

// Silhueta de um bovino no mesmo grid dos ícones de navegação.
export function Cattle(props: LucideProps) {
  return (
    <FarmIcon {...props}>
      <path d="M8 5C5 5 3 4 3 2M16 5C19 5 21 4 21 2M8 5Q12 3.6 16 5L18 8L16 16M8 5L6 8L8 16" />
      <path d="M6 8C5 7 2.5 7 1 8C2 11 4 12 6.5 11M18 8C19 7 21.5 7 23 8C22 11 20 12 17.5 11" />
      <path d="M9.5 10v1m5-1v1M10 18v.2m4-.2v.2" />
      <rect x="6.5" y="15" width="11" height="6.5" rx="3.2" />
    </FarmIcon>
  );
}
