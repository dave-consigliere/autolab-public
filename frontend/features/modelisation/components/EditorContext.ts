import { createContext, useContext } from "react";
import type { ModelingActions } from "../hooks/useModelingWorkspace";

/** Une sortie d'un bloc. */
export interface Outlet { id: string; output: number }

/** Ce que les blocs et les liaisons ont besoin de savoir du reste du schéma. */
export interface Editor {
  actions: ModelingActions;
  names: Map<string, string>;
  /** Noms donnés aux entrées et sorties de chaque sous-système. */
  ports: Map<string, { ins: string[]; outs: string[] }>;
  /** Courbe reçue par chaque sortie. */
  signals: Map<string, { t: number[]; y: number[]; color: string }>;
  /** Entrées déjà reliées, sous la forme « bloc:entrée ». */
  wired: Set<string>;
  /** Sortie sur laquelle on a cliqué, en attente d'une arrivée. */
  linking: Outlet | null;
  setLinking: (from: Outlet | null) => void;
  /** Plusieurs blocs sont choisis : leurs actions sont réunies dans une seule barre. */
  several: boolean;
  /** Liaison survolée par un bloc qui peut s'y insérer. */
  dropEdge: string | null;
  /** Bloc choisi : ses liaisons montrent le sens du signal. */
  focus: string | null;
}

export const EditorContext = createContext<Editor | null>(null);

export function useEditor(): Editor {
  const editor = useContext(EditorContext);
  if (!editor) throw new Error("EditorContext manquant");
  return editor;
}
