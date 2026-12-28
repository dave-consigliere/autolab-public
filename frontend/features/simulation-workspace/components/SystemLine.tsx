import { Fraction } from "@/shared/components/Fraction";
import { Analysis, formatNumber, formatPoly, Pid } from "@/shared/lib/engine";

/** Le procédé, écrit comme dans le cours. */
export function PlantFormula({ plant }: { plant: Analysis["scenario"]["plant"] }) {
  return (
    <span className="flex items-center gap-2 font-math text-[17px]">
      <span><i>G</i>(<i>s</i>) =</span> <Fraction num={formatPoly(plant.num)} den={formatPoly(plant.den)} />
      {plant.delay > 0 && <span>· <i>e</i><sup>−{formatNumber(plant.delay)}<i>s</i></sup></span>}
    </span>
  );
}

export function PidFormula({ pid }: { pid: Pid }) {
  return (
    <span className="flex items-center gap-2 font-math text-[17px]">
      <span><i>C</i>(<i>s</i>) =</span> {formatNumber(pid.kp)}
      {pid.ki !== 0 && <> + <Fraction num={formatNumber(pid.ki)} den="s" /></>}
      {pid.kd !== 0 && <> + <Fraction num={formatPoly([pid.kd, 0])} den={formatPoly([pid.tf, 1])} /></>}
    </span>
  );
}

/** Le système étudié, sur une ligne. */
export function SystemLine({ a: { scenario: { plant, pid } } }: { a: Analysis }) {
  return (
    <p className="flex flex-wrap items-center gap-x-6 gap-y-2 overflow-x-auto px-1">
      <PlantFormula plant={plant} />
      {pid && <PidFormula pid={pid} />}
    </p>
  );
}
