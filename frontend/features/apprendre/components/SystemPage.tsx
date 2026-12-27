"use client";

import { clsx } from "clsx";
import Link from "next/link";
import { useState } from "react";
import { explain } from "@/features/simulation-workspace/model/explain";
import { labLink } from "@/features/simulation-workspace/model/link";
import { rigLink } from "@/features/maquettes/model/link";
import { initial, RIGS } from "@/features/maquettes/model/rigs";
import Field from "@/shared/components/Field";
import { SectionTitle } from "@/shared/components/SectionTitle";
import { Steps } from "@/shared/components/Steps";
import { Icon } from "@/shared/components/Icon";
import { CARD, FOCUS, PRIMARY } from "@/shared/components/ui";
import { VerdictBadge } from "@/shared/components/VerdictBadge";
import { defaults, systemForm, SYSTEMS } from "../model/systems";
import { LearnPage } from "./LearnPage";
import { ResponseChart, useAnalysis } from "./ResponseChart";

/** Un système réel : on règle ses grandeurs physiques, la mise en équation et la réponse suivent. */
export default function SystemPage({ id }: { id: string }) {
  const s = SYSTEMS.find((x) => x.id === id)!;
  const [v, setV] = useState(() => defaults(s));
  const form = systemForm(s, v);
  const rig = RIGS.find((r) => r.system.id === s.id);
  const a = useAnalysis(form);
  return (
    <LearnPage title={s.title} text={s.text}>
      {rig && <Link href={rigLink(rig, { ...initial(rig), ...v }, rig.gains)} className={clsx("group -mt-3 mb-5 inline-flex items-center gap-1.5 rounded text-sm font-medium text-accent", FOCUS)}><Icon name="play" />Voir la maquette en mouvement<Icon name="chevron" className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" /></Link>}
      <div className="grid items-start gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <section aria-label="Grandeurs physiques" className={CARD}>
          <SectionTitle title="Grandeurs physiques" />
          <div className="grid gap-3">
            {s.quantities.map((x) => (
              <Field key={x.key} label={x.label} unit={x.unit} value={v[x.key]} min={x.min} max={x.max} step={x.step}
                {...(x.min === 0 ? { atLeast: 0 } : { above: 0 })} onChange={(value) => setV({ ...v, [x.key]: value })} />
            ))}
          </div>
          <dl className="mt-4 grid gap-1 border-t border-line pt-3 text-xs leading-relaxed text-ink-2">
            <div><dt className="inline font-medium text-ink">Entrée : </dt><dd className="inline">{s.input}</dd></div>
            <div><dt className="inline font-medium text-ink">Sortie : </dt><dd className="inline">{s.output}</dd></div>
          </dl>
        </section>
        <div className="grid min-w-0 gap-4">
          {a && (
            <section aria-label="Réponse à un échelon unité" className={CARD}>
              <SectionTitle title="Réponse à un échelon unité" rightSlot={<Link href={labLink(form)} className={clsx(PRIMARY, "shrink-0")}><span className="sm:hidden">Vers le labo</span><span className="max-sm:hidden">Étudier dans le laboratoire</span></Link>} />
              <ResponseChart a={a} className="h-60 lg:h-72" />
              <p className="mt-2 text-sm leading-relaxed text-ink-2"><VerdictBadge verdict={a.stability.verdict} /> {explain(a)}</p>
            </section>
          )}
          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <section aria-label="Mise en équation" className="panel p-5"><h2 className="mb-4 text-sm font-semibold tracking-tight">Mise en équation</h2><Steps steps={s.steps(v)} /></section>
            <section aria-label="À essayer" className="panel p-5">
              <h2 className="mb-3 text-sm font-semibold tracking-tight">À essayer</h2>
              <ul className="grid gap-3 text-sm leading-relaxed text-ink-2">{s.tries.map((t) => <li key={t}>{t}</li>)}</ul>
            </section>
          </div>
        </div>
      </div>
    </LearnPage>
  );
}
