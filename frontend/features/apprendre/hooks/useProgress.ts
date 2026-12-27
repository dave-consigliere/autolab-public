"use client";

import { useSyncExternalStore } from "react";

const KEY = "autolab-progression";
const listeners = new Set<() => void>();
const NONE: ReadonlySet<string> = new Set();
let cache: { text: string; done: ReadonlySet<string> } = { text: "", done: NONE };

function read(): ReadonlySet<string> {
  let text = "";
  try {
    text = localStorage.getItem(KEY) ?? "";
  } catch {
    // Stockage indisponible : la progression vaut pour cette visite.
    return cache.done;
  }
  if (text !== cache.text) {
    try {
      const list: unknown = JSON.parse(text);
      cache = { text, done: new Set(Array.isArray(list) ? list.filter((x) => typeof x === "string") : []) };
    } catch {
      cache = { text, done: NONE };
    }
  }
  return cache.done;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export const tpKey = (id: string) => `tp:${id}`;
export const exerciseKey = (id: string) => `ex:${id}`;

/** Note un TP ou un exercice réussi, dans ce navigateur seulement. */
export function markDone(key: string) {
  const done = read();
  if (done.has(key)) return;
  const next = new Set([...done, key]);
  const text = JSON.stringify([...next]);
  cache = { text, done: next };
  try {
    localStorage.setItem(KEY, text);
  } catch {
    // Stockage indisponible.
  }
  listeners.forEach((l) => l());
}

export const useProgress = () => useSyncExternalStore(subscribe, read, () => NONE);
