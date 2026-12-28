import { clsx } from "clsx";
import Link from "next/link";
import type { ReactNode } from "react";
import { AppNav } from "@/shared/components/AppNav";
import { Icon } from "@/shared/components/Icon";
import { MAIN, TOOLS } from "@/shared/components/spaces";
import { FOCUS } from "@/shared/components/ui";
import { Hero } from "./Hero";

const space = (id: string) => [...MAIN, ...TOOLS].find((s) => s.id === id)!;

/** L'envie de l'étudiant, puis l'espace qui y répond. */
const DOORS: { id: string; want: string; art: ReactNode }[] = [
  { id: "lab", want: "Étudier un système", art: <LabArt /> },
  { id: "blocks", want: "Dessiner une boucle", art: <BlocksArt /> },
  { id: "learn", want: "Apprendre pas à pas", art: <LearnArt /> },
];
const MORE: { id: string; want: string }[] = [
  { id: "measures", want: "Partir d'un essai réel" }, { id: "digital", want: "Programmer une carte Arduino" },
  { id: "state", want: "Passer aux matrices" }, { id: "rigs", want: "Voir bouger une maquette" },
];

export function HomePage() {
  return (
    <>
      <AppNav space="home" />
      <main className="mx-auto max-w-[1240px] p-3 lg:p-6">
        <Hero />
        <h2 className="mt-12 mb-5 px-1 font-display text-2xl font-bold tracking-tight lg:text-3xl">Que voulez-vous faire ?</h2>
        <ul className="grid gap-3 md:grid-cols-3 lg:gap-4">
          {DOORS.map(({ id, want, art }) => (
            <li key={id}>
              <Link href={space(id).href} className={clsx("panel group flex h-full flex-col overflow-hidden transition-[border-color,box-shadow] hover:border-ink-2 hover:shadow-float", FOCUS)}>
                <span className="rig-stage block border-b border-line">{art}</span>
                <span className="flex grow items-end gap-3 p-5">
                  <span className="min-w-0">
                    <span className="block text-lg font-semibold tracking-tight">{want}</span>
                    <span className="mt-1 block text-sm leading-relaxed text-ink-2">{space(id).text}</span>
                  </span>
                  <Icon name="chevron" className="mb-1 ml-auto h-5 w-5 text-ink-2 transition-transform group-hover:translate-x-1 group-hover:text-ink" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <ul className="panel mt-3 grid overflow-hidden sm:grid-cols-2 lg:mt-4 lg:grid-cols-4">
          {MORE.map(({ id, want }) => (
            <li key={id} className="border-line not-first:max-sm:border-t sm:max-lg:nth-[n+3]:border-t sm:max-lg:even:border-l lg:not-first:border-l">
              <Link href={space(id).href} className={clsx("flex h-full gap-3.5 p-5 transition-colors hover:bg-field lg:flex-col", FOCUS)}>
                <Icon name={space(id).icon} className="mt-0.5 h-6 w-6 text-accent" />
                <span>
                  <span className="block text-[15px] font-semibold tracking-tight">{want}</span>
                  <span className="mt-1 block text-sm leading-relaxed text-ink-2">{space(id).text}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}

const ART = "block h-36 w-full lg:h-44";

function LabArt() {
  const curve = "M0 150C46 150 62 40 104 40S158 104 196 104 246 78 288 78 344 84 400 84";
  return (
    <svg viewBox="0 0 400 176" preserveAspectRatio="none" aria-hidden className={ART} fill="none">
      <path d="M0 84H400" stroke="var(--ink-2)" strokeOpacity={0.4} strokeDasharray="3 6" vectorEffect="non-scaling-stroke" />
      <path d={`${curve}V176H0Z`} fill="var(--s1)" opacity={0.1} />
      <path d={curve} stroke="var(--s1)" strokeWidth={3} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function BlocksArt() {
  return (
    <svg viewBox="0 0 400 176" aria-hidden className={ART} fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 78H388M346 78v62H74V96" stroke="var(--ink-2)" strokeOpacity={0.65} strokeWidth={2.5} />
      <circle cx={74} cy={78} r={18} fill="var(--surface)" stroke="var(--tint-signal)" strokeWidth={2} />
      <path d="M67 78h14M74 71v14" stroke="var(--ink)" strokeWidth={2} />
      {([[122, "var(--tint-control)", "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4"], [232, "var(--tint-plant)", "M3 20C6 1 9 3 11 9s4 1 5 0 3 0 5 0"]] as const).map(([x, color, d]) => (
        <g key={x} stroke={color}>
          <rect x={x} y={50} width={84} height={56} rx={14} fill="var(--surface)" strokeWidth={2} />
          <path d={d} transform={`translate(${x + 24} 60) scale(1.5)`} strokeWidth={2} />
        </g>
      ))}
      <circle cx={346} cy={78} r={5} fill="var(--accent)" />
    </svg>
  );
}

function LearnArt() {
  return (
    <svg viewBox="0 0 400 176" aria-hidden className={ART} fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d="M70 88H330" stroke="var(--line)" strokeWidth={4} />
      <path d="M70 88H200" stroke="var(--good)" strokeWidth={4} />
      {[70, 135].map((x) => <g key={x}><circle cx={x} cy={88} r={17} fill="var(--good)" /><path d={`M${x - 7} 88.500l5 5 9-10`} stroke="var(--surface)" strokeWidth={3} /></g>)}
      <circle cx={200} cy={88} r={24} fill="var(--surface)" stroke="var(--accent)" strokeWidth={3} />
      <path d="M187 99c4-22 8-20 11-13s5 1 7 0 5 0 9 0" stroke="var(--accent)" strokeWidth={2.5} />
      {[265, 330].map((x) => <circle key={x} cx={x} cy={88} r={16} fill="var(--surface)" stroke="var(--line)" strokeWidth={3} />)}
    </svg>
  );
}
