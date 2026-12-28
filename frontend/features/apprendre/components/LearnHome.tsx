"use client";

import { clsx } from "clsx";
import Link from "next/link";
import { ReactNode, useSyncExternalStore } from "react";
import { Materials, SCENES, VIEW } from "@/features/maquettes/components/scenes";
import { initial, Rig, RIGS } from "@/features/maquettes/model/rigs";
import { AppNav } from "@/shared/components/AppNav";
import { Icon } from "@/shared/components/Icon";
import { Fade } from "@/shared/components/Fade";
import { PageHead } from "@/shared/components/PageHead";
import { FOCUS, PRIMARY } from "@/shared/components/ui";
import { exerciseKey, tpKey, useProgress } from "../hooks/useProgress";
import { EXERCISES } from "../model/exercises";
import { SPARK } from "../model/sparks";
import { SYSTEMS } from "../model/systems";
import { TPS } from "../model/tps";

const TABS = [["tp", "Travaux pratiques"], ["exercices", "Exercices"], ["systemes", "Systèmes réels"], ["maquettes", "Maquettes"]] as const;
type Tab = (typeof TABS)[number][0];
const GRID = "grid gap-3 sm:grid-cols-2 lg:grid-cols-3";

/** L'onglet est dans l'adresse : le retour en arrière et les liens y ramènent. */
const onTab = (listener: () => void) => {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
};
const readTab = (): Tab => TABS.find(([id]) => `#${id}` === window.location.hash)?.[0] ?? "tp";
const showTab = (id: Tab) => {
  window.history.replaceState(window.history.state, "", `#${id}`);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
};

/** Sommaire : TP, exercices, systèmes réels et maquettes. `curves` : petites courbes, par identifiant. */
export default function LearnHome({ curves }: { curves: Record<string, string> }) {
  const done = useProgress();
  const tab = useSyncExternalStore(onTab, readTab, (): Tab => "tp");
  const count = (keys: string[]) => keys.filter((k) => done.has(k)).length;
  const passed: Partial<Record<Tab, [number, number]>> = {
    tp: [count(TPS.map((t) => tpKey(t.id))), TPS.length], exercices: [count(EXERCISES.map((e) => exerciseKey(e.id))), EXERCISES.length],
  };
  const next = TPS.find((t) => !done.has(tpKey(t.id)));
  const themes = [...new Set(EXERCISES.map((e) => e.theme))];
  return (
    <>
      <AppNav space="learn" />
      <svg aria-hidden className="absolute h-0 w-0"><Fade id="fondu" /></svg>
      <main className="mx-auto max-w-6xl px-4 py-5 lg:py-8">
        <PageHead title="Apprendre en manipulant" text="Des TP guidés, des exercices corrigés et des systèmes réels. Tout se calcule sous vos yeux.">
          {next && <Link href={`/apprendre/tp/${next.id}`} className={clsx(PRIMARY, "gap-2")}>{passed.tp![0] ? "Continuer" : "Commencer"} : TP {TPS.indexOf(next) + 1}<Icon name="chevron" /></Link>}
        </PageHead>

        <div role="group" aria-label="Rubriques" className="segmented mb-5 max-sm:!grid max-sm:grid-cols-2 sm:w-fit">
          {TABS.map(([id, name]) => {
            const p = passed[id];
            return (
              <button key={id} type="button" aria-pressed={tab === id} onClick={() => showTab(id)} className={clsx("px-3.5 py-1.5 whitespace-nowrap", FOCUS)}>
                {name}{p && p[0] > 0 && <span className="ml-1.5 text-xs text-good tabular-nums" aria-label={`${p[0]} sur ${p[1]} réussis`}>{p[0]}/{p[1]}</span>}
              </button>
            );
          })}
        </div>

        {tab === "tp" && (
          <ol className={GRID}>
            {TPS.map((t, i) => (
              // Une dernière carte seule sur sa ligne en prend toute la largeur.
              <li key={t.id} className="sm:max-lg:last:odd:col-span-2 lg:[&:last-child:nth-child(3n+1)]:col-span-3"><Card href={`/apprendre/tp/${t.id}`} title={`${i + 1}. ${t.title}`} text={t.text} done={done.has(tpKey(t.id))} image={<Curve d={curves[t.id]} />} foot={`${t.steps.length} étapes, environ ${t.minutes} min`} /></li>
            ))}
          </ol>
        )}

        {tab === "exercices" && (
          <div className="gap-3 md:columns-2">
            {themes.map((theme) => (
              <section key={theme} className="panel mb-3 break-inside-avoid px-4 pt-4 pb-1.5">
                <h2 className="text-sm font-semibold tracking-tight">{theme}</h2>
                <ul className="mt-1 divide-y divide-line">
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
        )}

        {tab === "systemes" && (
          <ul className={GRID}>
            {SYSTEMS.map((s) => <li key={s.id}><Card href={`/apprendre/systemes/${s.id}`} title={s.title} text={s.text} image={<Curve d={curves[s.id]} />} /></li>)}
          </ul>
        )}

        {tab === "maquettes" && (
          <ul className="grid gap-3 sm:grid-cols-2">
            {RIGS.map((r) => <li key={r.id}><Card href={`/maquettes#${r.id}`} title={r.name} text={r.text} image={<Picture rig={r} />} /></li>)}
          </ul>
        )}
      </main>
    </>
  );
}

function Card({ href, title, text, foot, image, done }: { href: string; title: string; text: string; foot?: string; image: ReactNode; done?: boolean }) {
  return (
    <Link href={href} className={clsx("panel group flex h-full flex-col overflow-hidden transition-[border-color,box-shadow,translate] duration-150 hover:-translate-y-0.5 hover:border-ink-2/50 hover:shadow-float", FOCUS)}>
      <span className="block border-b border-line">{image}</span>
      <span className="flex grow flex-col p-5">
        <span className="flex items-start gap-3"><span className="text-[17px] font-semibold tracking-[-0.02em]">{title}</span>{done && <Done />}</span>
        <span className="mt-1 text-sm leading-relaxed text-ink-2">{text}</span>
        {foot && <span className="mt-auto pt-3 text-xs text-ink-2">{foot}</span>}
      </span>
    </Link>
  );
}

/** Réponse à un échelon du système de la carte. */
const Curve = ({ d }: { d: string }) => (
  <svg viewBox={`0 0 ${SPARK.w} ${SPARK.h}`} preserveAspectRatio="none" aria-hidden className="rig-stage block h-28 w-full pt-4">
    <path d={`${d}V${SPARK.h}H0Z`} fill="url(#fondu)" />
    <path d={d} fill="none" stroke="var(--s1)" strokeWidth={2.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
  </svg>
);

/** La maquette au repos, un peu écartée de sa consigne. */
function Picture({ rig }: { rig: Rig }) {
  const { Draw } = SCENES[rig.id];
  const v = initial(rig);
  const goal = rig.setpoint(v).value / rig.output.factor;
  return (
    <span className="rig-stage block overflow-hidden">
      <svg viewBox={`0 0 ${VIEW.w} ${VIEW.h}`} aria-hidden className="mx-auto block h-44 w-full overflow-visible">
        <Materials />
        <Draw v={v} y={goal + (rig.id === "cuve" ? -0.25 : rig.id === "pendule" ? 1.4 : -0.35) * rig.typical(v)} r={goal} u={0} level={0} d={0} t={0} bump={null} />
      </svg>
    </span>
  );
}

const Done = () => <span className="ml-auto flex shrink-0 items-center gap-1 text-xs font-medium text-good"><Icon name="check" className="h-4 w-4" />Réussi</span>;
