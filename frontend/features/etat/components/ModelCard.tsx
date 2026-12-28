"use client";

import { clsx } from "clsx";
import Link from "next/link";
import { Formula } from "@/shared/components/Formula";
import { Fraction } from "@/shared/components/Fraction";
import { Icon } from "@/shared/components/Icon";
import { Menu, MenuItem } from "@/shared/components/Menu";
import { FOCUS, TOOL } from "@/shared/components/ui";
import { formatPoly, MAX_STATES } from "@/shared/lib/engine";
import { facts, Study } from "../model/analysis";
import { EXAMPLES, fromTransfer, labOf, resize, setup, Setup } from "../model/system";
import { MatrixInput } from "./MatrixInput";

/** Le modèle, écrit et modifié comme dans le cours, avec ce que l'on peut en dire tout de suite. */
export function ModelCard({ s, study, onChange }: { s: Setup; study: Study; onChange: (next: Setup) => void }) {
  const { model, names } = s;
  const order = model.a.length;
  const { g } = study.analysis;
  const patch = (p: Partial<Setup["model"]>) => onChange({ ...s, model: { ...model, ...p } });
  const state = (i: number) => (names[i] ? `x${i + 1} : ${names[i]}` : undefined);
  const rewrite = (form: "controllable" | "observable") => {
    const r = fromTransfer(g, form);
    if (r.ok) onChange({ ...s, model: r.model, names: setup(r.model).names, x0: r.model.b.map(() => 0) });
  };
  return (
    <section aria-label="Modèle" className="panel min-w-0 p-4 lg:p-5">
      <div className="-mt-1 mb-3 flex flex-wrap items-center gap-1">
        <h2 className="mr-auto text-sm font-semibold tracking-tight">Modèle</h2>
        <div role="group" aria-label="Nombre d’états" className="flex items-center gap-1 text-sm">
          <button type="button" aria-label="Retirer un état" disabled={order === 1} onClick={() => onChange(resize(s, order - 1))} className={TOOL}><Icon name="minus" className="h-4 w-4" /></button>
          <span className="min-w-16 text-center tabular-nums" aria-live="polite">{order} état{order > 1 && "s"}</span>
          <button type="button" aria-label="Ajouter un état" disabled={order === MAX_STATES} onClick={() => onChange(resize(s, order + 1))} className={TOOL}><Icon name="plus" className="h-4 w-4" /></button>
        </div>
        <Menu label="Exemples" icon="examples" compact align="right">
          {(close) => EXAMPLES.map((e) => (
            <MenuItem key={e.title} title={e.title} text={e.text} active={JSON.stringify(e.start.model) === JSON.stringify(model)} onClick={() => {
              onChange(e.start);
              close();
            }} />
          ))}
        </Menu>
        <Menu label="Réécrire" icon="matrix" compact align="right">
          {(close) => ([["controllable", "Forme commandable", "Même G(s), le dénominateur se lit sur la dernière ligne de A."], ["observable", "Forme observable", "Même G(s), le numérateur se lit dans B."]] as const).map(([form, title, text]) => (
            <MenuItem key={form} title={title} text={text} onClick={() => {
              rewrite(form);
              close();
            }} />
          ))}
        </Menu>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-5 xl:grid-cols-[minmax(0,auto)_minmax(20rem,1fr)]">
        <div className="min-w-0">
          <div className="grid w-full gap-3 overflow-x-auto pb-1 font-math text-[19px]">
            <div className="flex w-max items-center gap-2">
              <i>ẋ</i> = <MatrixInput label="A" value={model.a} onChange={(a) => patch({ a })} hint={(i, j) => [state(i), state(j)].filter(Boolean).join(", effet de ") || undefined}
                onPaste={(a) => a.length === a[0].length && a.length <= MAX_STATES && onChange({ ...resize(s, a.length), model: { ...resize(s, a.length).model, a } })} /> <i>x</i>
              <span>+</span> <MatrixInput label="B" value={model.b.map((v) => [v])} onChange={(b) => patch({ b: b.map((r) => r[0]) })} hint={state}
                onPaste={(b) => b.flat().length === order && Math.min(b.length, b[0].length) === 1 && patch({ b: b.flat() })} /> <i>u</i>
            </div>
            <div className="flex w-max items-center gap-2">
              <i>y</i> = <MatrixInput label="C" value={[model.c]} onChange={([c]) => patch({ c })} hint={(_, j) => state(j)}
                onPaste={(c) => c.flat().length === order && Math.min(c.length, c[0].length) === 1 && patch({ c: c.flat() })} /> <i>x</i>
              <span>+</span> <MatrixInput label="D" value={[[model.d]]} onChange={([[d]]) => patch({ d })} /> <i>u</i>
            </div>
          </div>
          {names.some(Boolean) && <p className="mt-2 text-sm text-ink-2">{names.map((name, i) => name && <span key={i} className="mr-4 inline-block"><Formula>{`x_{${i + 1}}`}</Formula> {name}</span>)}</p>}
        </div>
        <div className="min-w-0">
          <ul aria-label="Propriétés du modèle" className="divide-y divide-line" aria-live="polite">
            {facts(study).map((f) => (
              <li key={f.title} className="grid gap-x-3 py-2.5 first:pt-0 sm:grid-cols-[8.5rem_minmax(0,1fr)]">
                <span className={clsx("flex items-start gap-1.5 text-sm font-semibold", f.ok ? "text-good" : "text-warn")}><Icon name={f.ok ? "check" : "warning"} className="mt-0.5 h-4 w-4" />{f.badge}</span>
                <span className="text-sm leading-relaxed text-ink-2"><span className="sr-only">{f.title}. </span>{f.text}</span>
              </li>
            ))}
          </ul>
          <div className="mt-1 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-line pt-3">
            <span className="flex max-w-full items-center gap-2 overflow-x-auto font-math text-[17px]"><span><i>G</i>(<i>s</i>) =</span> <Fraction num={formatPoly(g.num)} den={formatPoly(g.den)} /></span>
            {g.num.some((v) => v !== 0) && <Link href={labOf(g)} className={clsx("tap group flex items-center gap-1.5 rounded text-sm font-medium text-accent", FOCUS)}>Ouvrir dans le laboratoire<Icon name="chevron" className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" /></Link>}
          </div>
        </div>
      </div>
    </section>
  );
}
