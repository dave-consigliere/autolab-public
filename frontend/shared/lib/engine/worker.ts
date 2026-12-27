import { identify } from "./identify";
import { tune } from "./tune";

/** Calculs longs, faits hors du fil principal pour que la page reste fluide. */
const JOBS = { identify, tune };

export type Jobs = typeof JOBS;
export type JobName = keyof Jobs;
export interface JobRequest<J extends JobName> {
  job: J;
  input: Parameters<Jobs[J]>[0];
}

self.onmessage = ({ data }: MessageEvent<JobRequest<JobName>>) => {
  const run = JOBS[data.job] as (input: unknown) => unknown;
  try {
    self.postMessage({ ok: true, value: run(data.input) });
  } catch (e) {
    console.error(e);
    self.postMessage({ ok: false });
  }
};
