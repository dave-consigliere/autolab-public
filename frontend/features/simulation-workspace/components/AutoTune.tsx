"use client";

import { clsx } from "clsx";
import { useEffect, useMemo, useRef, useState } from "react";
import { useJob } from "@/shared/hooks/useJob";
import { Choice } from "@/shared/components/Choice";
import { Icon } from "@/shared/components/Icon";
import { Steps } from "@/shared/components/Steps";
import { BUTTON, FOCUS, PRIMARY } from "@/shared/components/ui";
import { analyse, Analysis, Controller, formatNumber, Priority, TuneRequest } from "@/shared/lib/engine";
import { buildScenario, Form } from "../model/form";
import { compare, tuningSteps } from "../model/tuning";

const PRIORITIES: [Priority, string][] = [["soft", "Doux"], ["balanced", "Équilibré"], ["fast", "Rapide"]];
const ABOUT: Record<Priority, string> = {
  soft: "Peu de dépassement et une commande ménagée.",
  balanced: "Un bon compromis pour commencer.",
  fast: "Réponse vive, au prix d'une commande plus forte.",
};

/** Propose un PI ou un PID, le compare au réglage en cours et l'applique si on le veut. */
export function AutoTune({ form, a, onApply, onClose, reveal }: {
  form: Form;
  a: Analysis;
  onApply: (p: Partial<Form>) => void;
  onClose: () => void;
  /** Amène le panneau à l'écran quand il s'ouvre depuis une autre page. */
  reveal: boolean;
}) {
  const { plant, saturation } = a.scenario;
  // Sans choix de l'étudiant, un PI suffit à un premier ordre sans retard.
  const [picked, setController] = useState<Controller | null>(null);
  const controller = picked ?? (plant.den.length > 2 || plant.delay > 0 ? "PID" : "PI");
  const [priority, setPriority] = useState<Priority>("balanced");
  const [why, setWhy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  // Changer un gain ne relance pas le calcul : seuls le système et les exigences comptent.
  const key = JSON.stringify({ plant, controller, priority, limits: saturation && { min: saturation.min, max: saturation.max } });
  const request = useMemo(() => JSON.parse(key) as TuneRequest, [key]);
  const { value: found, busy, failed } = useJob("tune", request, 200);

  const proposal = useMemo(() => {
    if (!found) return null;
    const next: Partial<Form> = { loop: true, kp: found.pid.kp, ki: found.pid.ki, kd: found.pid.kd, ...(found.pid.kd !== 0 && { tf: found.pid.tf }) };
    const built = buildScenario({ ...form, ...next });
    return built.ok ? { next, a: analyse(built.scenario) } : null;
  }, [found, form]);
  const ready = proposal !== null;
  useEffect(() => {
    if (!reveal || !box.current) return;
    const side = box.current.closest("aside");
    // Sur grand écran, seule la colonne des réglages défile. Sur mobile, la courbe épinglée reste visible.
    if (side && window.matchMedia("(min-width: 1024px)").matches) side.scrollTop += box.current.getBoundingClientRect().top - side.getBoundingClientRect().top - 12;
    else box.current.scrollIntoView({ block: "start" });
  }, [reveal, ready]);
  const applied = proposal && Object.entries(proposal.next).every(([k, v]) => form[k as keyof Form] === v);
  const against = form.loop && !applied;
  const rows = proposal && compare(against ? a : null, proposal.a);

  return (
    <div ref={box} className="pop grid scroll-mt-88 gap-3 rounded-2xl border border-accent/30 bg-accent-soft/40 p-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">Réglage automatique</h3>
        <button type="button" aria-label="Fermer le réglage automatique" onClick={onClose} className={clsx("rounded p-1 text-ink-2 hover:text-ink", FOCUS)}><Icon name="close" /></button>
      </div>
      <Choice options={[["PI", "PI"], ["PID", "PID"]]} value={controller} onChange={setController} label="Régulateur" />
      <div>
        <Choice options={PRIORITIES} value={priority} onChange={setPriority} label="Priorité" columns={3} />
        <p className="mt-1.5 text-xs text-ink-2">{ABOUT[priority]}</p>
      </div>
      <div aria-live="polite" aria-busy={busy} className={clsx("grid gap-3 transition-opacity", busy && "opacity-45")}>
        {found === undefined && busy && <p className="py-4 text-center text-sm text-ink-2">Recherche du meilleur réglage…</p>}
        {failed && <p className="text-sm text-bad">Le calcul n&apos;a pas abouti. Vérifiez les ordres de grandeur du système.</p>}
        {!busy && !failed && !proposal && <p className="text-sm leading-relaxed">{controller === "PI"
          ? "Aucun PI ne donne une boucle assez robuste sur ce système. Essayez un PID."
          : "Aucun PID ne donne une boucle assez robuste sur ce système. Essayez une priorité plus rapide, ou réduisez le retard."}</p>}
        {proposal && found && rows && (
          <>
            <dl className="grid grid-cols-3 gap-1 rounded-xl bg-surface py-2 text-center">
              {([["Kp", found.pid.kp], ["Ki", found.pid.ki], ["Kd", found.pid.kd]] as const).map(([name, v]) => (
                <div key={name}><dt className="text-xs text-ink-2">{name}</dt><dd className="font-semibold tabular-nums">{formatNumber(v, 3)}</dd></div>
              ))}
            </dl>
            <table className="w-full text-xs tabular-nums">
              <thead><tr className="text-ink-2"><th className="sr-only">Mesure</th>{against && <th className="pb-1 text-right font-medium">Le vôtre</th>}<th className="pb-1 text-right font-medium">Proposé</th></tr></thead>
              <tbody>
                {rows.map(([name, mine, proposed]) => (
                  <tr key={name} className="border-t border-line">
                    <th className="py-1.5 pr-1 text-left font-normal text-ink-2">{name}</th>
                    {against && <td className="text-right whitespace-nowrap">{mine}</td>}
                    <td className="pl-2 text-right font-semibold whitespace-nowrap">{proposed}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {applied
              ? <p className="flex items-center justify-center gap-1.5 py-2 text-sm font-medium text-good"><Icon name="check" />Réglage appliqué</p>
              : <button type="button" disabled={busy} onClick={() => onApply(proposal.next)} className={clsx(PRIMARY, "justify-center")}>Appliquer</button>}
            <button type="button" aria-expanded={why} onClick={() => setWhy(!why)} className={clsx(BUTTON, "!bg-transparent")}>{why ? "Masquer le calcul" : "D'où viennent ces valeurs ?"}</button>
            {why && <Steps compact steps={tuningSteps(found, plant)} />}
          </>
        )}
      </div>
    </div>
  );
}
