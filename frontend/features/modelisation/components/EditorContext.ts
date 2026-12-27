import { createContext, useContext } from "react";
import type { ModelingActions } from "../hooks/useModelingWorkspace";

/** Ce que les blocs et les liaisons ont besoin de savoir du reste du schéma. */
export interface Editor {
  actions: ModelingActions;
  names: Map<string, string>;
  /** Courbe reçue par chaque sortie. */
  signals: Map<string, { t: number[]; y: number[]; color: string }>;
  /** Entrées déjà reliées, sous la forme « bloc:entrée ». */
  wired: Set<string>;
  /** Bloc dont on a cliqué la sortie, en attente d'une arrivée. */
  linking: string | null;
  setLinking: (id: string | null) => void;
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
