import { clsx } from "clsx";
import Link from "next/link";
import type { ReactNode } from "react";
import { AppHeader } from "@/shared/components/AppHeader";
import { FOCUS } from "@/shared/components/ui";

/** Cadre commun aux pages d'exercice et de système. */
export function LearnPage({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <>
      <AppHeader space="learn" />
      <main className="mx-auto max-w-6xl px-4 py-6 lg:py-8">
        <Link href="/apprendre" className={clsx("rounded text-sm font-medium text-ink-2 hover:text-accent", FOCUS)}>← Apprendre</Link>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-balance lg:text-3xl">{title}</h1>
        <p className="mt-1.5 max-w-2xl leading-relaxed text-ink-2">{text}</p>
        <div className="mt-6">{children}</div>
      </main>
    </>
  );
}
