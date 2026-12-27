"use client";

import { useEffect, useState } from "react";
import type { JobName, JobRequest, Jobs } from "@/shared/lib/engine/worker";

export interface JobState<T> {
  /** Dernier résultat obtenu, gardé pendant le calcul suivant. */
  value: T | undefined;
  /** Le résultat ne correspond pas encore à la demande. */
  busy: boolean;
  failed: boolean;
}

/**
 * Lance un calcul long en arrière-plan. `input` doit rester la même référence tant que la demande
 * ne change pas ; une nouvelle demande interrompt la précédente.
 */
export function useJob<J extends JobName>(job: J, input: JobRequest<J>["input"] | null, wait = 0): JobState<ReturnType<Jobs[J]>> {
  const [done, setDone] = useState<{ input: unknown; value?: ReturnType<Jobs[J]>; failed: boolean } | null>(null);
  useEffect(() => {
    if (!input) return;
    let worker: Worker | null = null;
    const timer = setTimeout(() => {
      worker = new Worker(new URL("../lib/engine/worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = ({ data }) => setDone({ input, value: data.value, failed: !data.ok });
      worker.onerror = () => setDone({ input, failed: true });
      worker.postMessage({ job, input } satisfies JobRequest<J>);
    }, wait);
    return () => {
      clearTimeout(timer);
      worker?.terminate();
    };
  }, [job, input, wait]);
  const current = done?.input === input;
  return { value: done?.value, busy: input !== null && !current, failed: current && Boolean(done?.failed) };
}
