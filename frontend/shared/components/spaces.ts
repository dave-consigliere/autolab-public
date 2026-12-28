import type { IconName } from "./Icon";

export type SpaceId = "home" | "lab" | "blocks" | "learn" | "measures" | "digital" | "state" | "rigs";

export interface Space {
  id: SpaceId;
  href: string;
  icon: IconName;
  title: string;
  /** Nom court, sous le pictogramme. */
  short: string;
  text: string;
  /** La page sait reprendre le réglage du laboratoire. */
  carries?: boolean;
}

/** Les espaces où l'on revient le plus : ils tiennent dans la barre du téléphone. */
export const MAIN: Space[] = [
  { id: "home", href: "/", icon: "home", title: "Accueil", short: "Accueil", text: "" },
  { id: "lab", href: "/laboratoire", icon: "second-order", title: "Laboratoire", short: "Labo", text: "Réglez un système et lisez sa réponse." },
  { id: "blocks", href: "/modelisation", icon: "blocks", title: "Atelier de blocs", short: "Atelier", text: "Dessinez une boucle, elle se calcule." },
  { id: "learn", href: "/apprendre", icon: "learn", title: "Apprendre", short: "Apprendre", text: "TP guidés, exercices et systèmes réels." },
];

export const TOOLS: Space[] = [
  { id: "measures", href: "/mesures", icon: "measures", title: "Mesures", short: "Mesures", text: "Un fichier CSV devient un modèle." },
  { id: "digital", href: "/numerique", icon: "chip", title: "Commande numérique", short: "Numérique", text: "Échantillonnage et programme Arduino.", carries: true },
  { id: "state", href: "/etat", icon: "matrix", title: "Espace d'état", short: "État", text: "Matrices, pôles, LQR et observateur.", carries: true },
  { id: "rigs", href: "/maquettes", icon: "rig", title: "Maquettes animées", short: "Maquettes", text: "Pendule, moteur, cuve et suspension." },
];
