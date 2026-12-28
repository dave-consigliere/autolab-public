import { clsx } from "clsx";
import Link from "next/link";
import type { ReactNode } from "react";
import { AppNav } from "@/shared/components/AppNav";
import { Fade } from "@/shared/components/Fade";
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
  { id: "measures", want: "Partir d’un essai réel" }, { id: "digital", want: "Programmer une carte Arduino" },
  { id: "state", want: "Passer aux matrices" }, { id: "phase", want: "Explorer le non-linéaire" }, { id: "rigs", want: "Voir bouger une maquette" },
  { id: "teach", want: "Donner un devoir" },
];

export function HomePage() {
  return (
    <>
      <AppNav space="home" />
      <main className="mx-auto max-w-[1240px] p-3 lg:p-6">
        <Hero />
        <h2 className="title mt-14 mb-6 px-1 text-[1.75rem] lg:mt-20 lg:mb-8 lg:text-[2.5rem]">Que voulez-vous faire ?</h2>
        <ul className="grid gap-3 md:grid-cols-3 lg:gap-4">
          {DOORS.map(({ id, want, art }) => (
            <li key={id}>
              <Link href={space(id).href} className={clsx("panel group flex h-full flex-col overflow-hidden !rounded-3xl transition-[border-color,box-shadow,translate] duration-200 hover:-translate-y-1 hover:border-ink-2/50 hover:shadow-float", FOCUS)}>
                <span className="rig-stage block border-b border-line">{art}</span>
                <span className="flex grow items-end gap-3 p-6">
                  <span className="min-w-0">
                    <span className="title block text-[1.375rem] leading-tight">{want}</span>
                    <span className="mt-1.5 block text-[15px] leading-relaxed text-ink-2">{space(id).text}</span>
                  </span>
                  <Icon name="direction" className="mb-1 ml-auto h-5 w-5 text-ink-2 transition-[translate,color] group-hover:translate-x-1 group-hover:text-ink" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <ul className="panel mt-3 grid overflow-hidden !rounded-3xl sm:grid-cols-2 lg:mt-4 lg:grid-cols-3">
          {MORE.map(({ id, want }) => (
            <li key={id} className="border-line not-first:max-sm:border-t sm:max-lg:nth-[n+3]:border-t sm:max-lg:even:border-l lg:nth-[n+4]:border-t lg:not-nth-[3n+1]:border-l">
              <Link href={space(id).href} className={clsx("flex h-full gap-4 p-5 transition-colors hover:bg-field lg:flex-col lg:p-6", FOCUS)}>
                <span className="icon-tile h-12 w-12"><Icon duo name={space(id).icon} className="h-[26px] w-[26px]" /></span>
                <span>
                  <span className="block text-base font-semibold tracking-[-0.015em]">{want}</span>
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

const ART = "block h-40 w-full lg:h-52";

function LabArt() {
  const curve = "M0 150C46 150 62 40 104 40S158 104 196 104 246 78 288 78 344 84 400 84";
  return (
    <svg viewBox="0 0 400 176" preserveAspectRatio="none" aria-hidden className={ART} fill="none">
      <path d="M0 84H400" stroke="var(--ink-2)" strokeOpacity={0.4} strokeDasharray="3 6" vectorEffect="non-scaling-stroke" />
      <Fade id="art-labo" />
      <path d={`${curve}V176H0Z`} fill="url(#art-labo)" />
      <path d={curve} stroke="var(--s1)" strokeWidth={3} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Un schéma tel que l'atelier le dessine : blocs à pastille, liaisons et connecteurs. */
function BlocksArt() {
  const port = (x: number, y = 84) => <circle key={`${x},${y}`} cx={x} cy={y} r={4.5} fill="var(--accent)" stroke="var(--surface)" strokeWidth={2} />;
  return (
    <svg viewBox="0 -24 400 224" preserveAspectRatio="xMidYMid slice" aria-hidden className={ART} fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d="M0 84H400M352 84v44a12 12 0 0 1-12 12H80a12 12 0 0 1-12-12V104" stroke="var(--ink-2)" strokeOpacity={0.55} strokeWidth={2} />
      <circle cx={68} cy={84} r={20} fill="var(--surface)" stroke="var(--line)" strokeWidth={1.5} />
      <path d="M61 84h14M68 77v14" stroke="var(--ink)" strokeWidth={1.75} />
      {([[116, "var(--tint-control)", "pid"], [236, "var(--tint-plant)", "second-order"]] as const).map(([x, color, name]) => (
        <g key={x}>
          <rect x={x} y={52} width={92} height={64} rx={16} fill="var(--surface)" stroke={color} strokeOpacity={0.45} strokeWidth={1.5} />
          <rect x={x + 28} y={66} width={36} height={36} rx={11} fill={color} />
          <svg x={x + 35} y={73} width={22} height={22} color="#fff"><Icon name={name} className="" /></svg>
        </g>
      ))}
      {[88, 116, 208, 236, 328].map((x) => port(x))}{port(68, 104)}
    </svg>
  );
}

/** Un parcours : deux étapes franchies, une en cours, deux à venir. */
function LearnArt() {
  const at = [[52, 126], [126, 98], [200, 104], [274, 72], [348, 50]] as const;
  return (
    <svg viewBox="0 -24 400 224" preserveAspectRatio="xMidYMid slice" aria-hidden className={ART} fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d="M-10 140C20 138 32 130 52 126S98 98 126 98 172 108 200 104 246 74 274 72 324 60 348 50 392 30 410 24" stroke="var(--line)" strokeWidth={3} />
      <path d="M-10 140C20 138 32 130 52 126S98 98 126 98 172 108 200 104" stroke="var(--accent)" strokeWidth={3} />
      {at.map(([x, y], i) => i < 2 ? (
        <g key={x}><circle cx={x} cy={y} r={14} fill="var(--accent)" /><path d={`M${x - 5.5} ${y + 0.5}l4 4 7-8`} stroke="var(--surface)" strokeWidth={2.25} /></g>
      ) : i === 2 ? (
        <g key={x}><circle cx={x} cy={y} r={30} fill="var(--accent)" opacity={0.12} /><circle cx={x} cy={y} r={20} fill="var(--surface)" stroke="var(--accent)" strokeWidth={2.5} /><circle cx={x} cy={y} r={6} fill="var(--accent)" /></g>
      ) : <circle key={x} cx={x} cy={y} r={13} fill="var(--surface)" stroke="color-mix(in srgb, var(--ink-2) 40%, var(--surface))" strokeWidth={2} />)}
    </svg>
  );
}
