import type { ReactNode } from "react";
import { AppHeader } from "@/shared/components/AppHeader";
import { PageHead } from "@/shared/components/PageHead";

/** Cadre commun aux pages d'exercice et de système. Le retour mène à l'onglet d'où l'on vient. */
export function LearnPage({ title, text, tab, actions, children }: { title: string; text: string; tab: ["exercices" | "systemes", string]; actions?: ReactNode; children: ReactNode }) {
  return (
    <>
      <AppHeader space="learn" />
      <main className="mx-auto max-w-6xl px-4 py-5">
        <PageHead title={title} text={text} back={{ href: `/apprendre#${tab[0]}`, name: tab[1] }}>{actions}</PageHead>
        {children}
      </main>
    </>
  );
}
