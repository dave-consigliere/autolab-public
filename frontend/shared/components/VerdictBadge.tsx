import { clsx } from "clsx";
import type { Stability } from "@/shared/lib/engine";

export const VERDICTS = { stable: "Stable", marginal: "Limite de stabilité", unstable: "Instable" } as const;

export function VerdictBadge({ verdict }: { verdict: Stability["verdict"] }) {
  const [icon, color] = { stable: ["✓", "text-good"], marginal: ["!", "text-warn"], unstable: ["✕", "text-bad"] }[verdict];
  return <strong className={clsx("mr-1", color)}>{icon} {VERDICTS[verdict]}.</strong>;
}
