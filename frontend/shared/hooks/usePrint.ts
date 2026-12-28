"use client";

import { useEffect, useRef } from "react";

/** Imprime la page dès que la feuille est prête, puis appelle `onDone`. */
export function usePrint(onDone: () => void) {
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    const finish = () => done.current();
    window.addEventListener("afterprint", finish);
    // Laisse aux graphiques le temps de prendre leur taille.
    const timer = setTimeout(() => window.print(), 300);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("afterprint", finish);
    };
  }, []);
}
