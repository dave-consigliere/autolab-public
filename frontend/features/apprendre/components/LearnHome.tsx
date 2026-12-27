"use client";

import { clsx } from "clsx";
import Link from "next/link";
import { ReactNode } from "react";
import { AppHeader } from "@/shared/components/AppHeader";
import { Icon } from "@/shared/components/Icon";
import { FOCUS } from "@/shared/components/ui";
import { exerciseKey, tpKey, useProgress } from "../hooks/useProgress";
import { RIGS } from "@/features/maquettes/model/rigs";
import { EXERCISES } from "../model/exercises";
import { SYSTEMS } from "../model/systems";
import { TPS } from "../model/tps";

/** Sommaire : TP, exercices et systèmes réels. */
export default function LearnHome() {
  const done = useProgress();
  const count = (keys: string[]) => keys.filter((k) => done.has(k)).length;
  const themes = [...new Set(EXERCISES.map((e) => e.theme))];
  return (
    <>
      <AppHeader space="learn" />
      <main className="mx-auto grid max-w-6xl gap-12 px-4 py-8 lg:py-12">
        <header className="max-w-2xl">
          <h1 className="text-3xl font-semibold tracking-tight text-balance lg:text-4xl">Apprendre en manipulant</h1>
          <p className="mt-3 text-base leading-relaxed text-ink-2">Des TP guidés dans le laboratoire, des exercices corrigés et des systèmes réels. Tout se calcule sous vos yeux.</p>
        </header>

        <Part title="Travaux pratiques" text="Un objectif à la fois, validé en direct." progress={[count(TPS.map((t) => tpKey(t.id))), TPS.length]}>
          <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {TPS.map((t, i) => (
              <li key={t.id}>
                <Card href={`/apprendre/tp/${t.id}`} title={t.title} text={t.text} done={done.has(tpKey(t.id))} lead={<Number>{i + 1}</Number>} foot={`${t.steps.length} étapes, environ ${t.minutes} min`} />
              </li>
            ))}
          </ol>
        </Part>

        <Part title="Maquettes animées" text="Elles bougent selon votre réglage. Poussez-les pour voir la boucle réagir.">
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {RIGS.map((r) => <li key={r.id}><Card href={`/maquettes#${r.id}`} title={r.name} text={r.text} /></li>)}
          </ul>
        </Part>

        <Part title="Exercices" text="De nouvelles valeurs à chaque essai, et une correction détaillée." progress={[count(EXERCISES.map((e) => exerciseKey(e.id))), EXERCISES.length]}>
          <div className="grid gap-x-10 gap-y-7 md:grid-cols-2">
            {themes.map((theme) => (
              <section key={theme}>
                <h3 className="mb-1 text-sm font-medium text-ink-2">{theme}</h3>
                <ul className="divide-y divide-line">
                  {EXERCISES.filter((e) => e.theme === theme).map((e) => (
                    <li key={e.id}>
                      <Link href={`/apprendre/exercices/${e.id}`} className={clsx("group flex items-center gap-3 rounded-lg py-3", FOCUS)}>
                        <span className="min-w-0">
                          <span className="block text-[15px] font-medium group-hover:text-accent">{e.title}</span>
                          <span className="block text-sm text-ink-2">{e.text}</span>
                        </span>
                        {done.has(exerciseKey(e.id)) ? <Done /> : <Icon name="chevron" className="ml-auto h-4 w-4 text-ink-2 transition-transform group-hover:translate-x-0.5" />}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </Part>

        <Part title="Systèmes réels" text="Des grandeurs physiques à la fonction de transfert.">
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {SYSTEMS.map((s) => <li key={s.id}><Card href={`/apprendre/systemes/${s.id}`} title={s.title} text={s.text} /></li>)}
          </ul>
        </Part>
      </main>
    </>
  );
}

function Part({ title, text, progress, children }: { title: string; text: string; progress?: [number, number]; children: ReactNode }) {
  return (
    <section>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
          <p className="mt-0.5 text-sm text-ink-2">{text}</p>
        </div>
        {progress && progress[0] > 0 && <p className="text-sm text-ink-2 tabular-nums">{progress[0]} sur {progress[1]} réussis</p>}
      </div>
      {children}
    </section>
  );
}

function Card({ href, title, text, foot, lead, done }: { href: string; title: string; text: string; foot?: string; lead?: ReactNode; done?: boolean }) {
  return (
    <Link href={href} className={clsx("panel group flex h-full flex-col p-4 transition-[border-color,box-shadow,translate] duration-150 hover:-translate-y-0.5 hover:border-accent hover:shadow-float", FOCUS)}>
      {lead && <span className="mb-3 flex items-center">{lead}{done && <Done />}</span>}
      <span className="font-semibold tracking-tight group-hover:text-accent">{title}</span>
      <span className="mt-1 text-sm leading-relaxed text-ink-2">{text}</span>
      {foot && <span className="mt-auto pt-3 text-xs text-ink-2">{foot}</span>}
    </Link>
  );
}

const Number = ({ children }: { children: ReactNode }) => <span className="logo grid h-8 w-8 place-items-center rounded-[10px] text-sm font-semibold text-white tabular-nums">{children}</span>;
const Done = () => <span className="ml-auto flex shrink-0 items-center gap-1 text-xs font-medium text-good"><Icon name="check" className="h-4 w-4" />Réussi</span>;
