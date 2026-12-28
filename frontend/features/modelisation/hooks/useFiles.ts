"use client";

import { useCallback, useEffect, useState } from "react";
import { save } from "@/features/charts/exporters/download";
import { Flow, toSaved } from "../model/edit";
import { fromHash, isShared, toHash } from "../model/share";
import { readDiagram } from "../model/templates";
import type { ModelingActions } from "./useModelingWorkspace";

/** Enregistrement, ouverture et partage d'un schéma, avec un court message de confirmation. */
export function useFiles(flow: Flow, actions: ModelingActions) {
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  // Un lien reçu s'ouvre par-dessus le schéma en cours, que « Annuler » ramène.
  const receive = useCallback(async () => {
    const { hash, pathname, search } = window.location;
    if (!isShared(hash)) return;
    window.history.replaceState(window.history.state, "", pathname + search);
    const diagram = await fromHash(hash);
    if (diagram) actions.open(diagram);
    setToast(diagram ? "Schéma reçu. « Annuler » ramène le vôtre." : "Ce lien ne contient pas de schéma lisible.");
  }, [actions]);
  useEffect(() => {
    const listen = () => void receive();
    // Hors du rendu en cours, pour que React Flow soit prêt.
    const timer = setTimeout(listen, 0);
    window.addEventListener("hashchange", listen);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("hashchange", listen);
    };
  }, [receive]);

  const share = async () => {
    const link = window.location.origin + window.location.pathname + (await toHash(toSaved(flow)));
    try {
      await navigator.clipboard.writeText(link);
      setToast("Lien copié. Il contient tout le schéma.");
    } catch {
      window.prompt("Copiez ce lien :", link);
    }
  };

  const saveFile = () => save(new Blob([JSON.stringify(toSaved(flow), null, 2)], { type: "application/json" }), "schema.autolab.json");

  const openFile = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      const diagram = file.size < 1e6 ? readDiagram(await file.text()) : null;
      if (diagram) actions.open(diagram);
      else setToast("Ce fichier ne contient pas de schéma AutoLab.");
    };
    input.click();
  };

  return { toast, setToast, share, saveFile, openFile };
}
