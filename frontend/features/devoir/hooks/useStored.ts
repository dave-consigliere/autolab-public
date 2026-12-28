"use client";

import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
/** Valeurs de cette visite, si le navigateur refuse de les garder. */
const memory = new Map<string, string>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function readStored(key: string): string {
  if (memory.has(key)) return memory.get(key)!;
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

export function store(key: string, text: string) {
  try {
    if (text) localStorage.setItem(key, text);
    else localStorage.removeItem(key);
    memory.delete(key);
  } catch {
    memory.set(key, text);
  }
  listeners.forEach((l) => l());
}

/** Texte gardé sur cet appareil. Vide s'il n'y a rien, null avant l'affichage dans le navigateur. */
export const useStored = (key: string): string | null => useSyncExternalStore(subscribe, () => readStored(key), () => null);
