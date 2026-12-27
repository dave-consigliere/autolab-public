"use client";

import dynamic from "next/dynamic";
import { AppHeader } from "@/shared/components/AppHeader";

// Le schéma enregistré est lu dans le navigateur : l'atelier n'est pas rendu côté serveur.
const ModelingWorkspace = dynamic(() => import("./ModelingWorkspace"), {
  ssr: false,
  loading: () => <p className="p-8 text-sm text-ink-2">Chargement de l&apos;atelier…</p>,
});

export default function ModelingPage() {
  return (
    <>
      <AppHeader space="blocks" title="Modélisation par blocs" subtitle="Ce que vous câblez est ce qui est simulé" />
      <ModelingWorkspace />
    </>
  );
}
