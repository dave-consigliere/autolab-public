import { clsx } from "clsx";
import type { Stability } from "@/shared/lib/engine";
import { Icon } from "./Icon";

export const VERDICTS = { stable: "Stable", marginal: "Limite de stabilité", unstable: "Instable" } as const;
const LOOK = { stable: ["check", "text-good"], marginal: ["warning", "text-warn"], unstable: ["close", "text-bad"] } as const;

export function VerdictBadge({ verdict }: { verdict: Stability["verdict"] }) {
  const [icon, color] = LOOK[verdict];
  return <strong className={clsx("mr-1 font-semibold", color)}><Icon name={icon} className="mr-1 inline h-4 w-4 align-[-0.2em]" />{VERDICTS[verdict]}.</strong>;
}
