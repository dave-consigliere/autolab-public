"use client";

import { useState } from "react";

/** Copie un lien du site. `copied` dit lequel vient de l'être. */
export function useShare() {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (path: string) => {
    const link = window.location.origin + path;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(path);
    } catch {
      window.prompt("Copiez ce lien :", link);
    }
  };
  /** Ouvre le partage du téléphone, ou copie le lien. */
  const send = async (path: string, title: string) => {
    if (!navigator.share || !window.matchMedia("(pointer: coarse)").matches) return copy(path);
    try {
      await navigator.share({ title, url: window.location.origin + path });
    } catch (e) {
      // Refermer le partage n'est pas une erreur.
      if (!(e instanceof DOMException && e.name === "AbortError")) await copy(path);
    }
  };
  return { copied, copy, send };
}
