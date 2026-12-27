"use client";

import { clsx } from "clsx";
import { ReactNode } from "react";
import { downloadPng } from "../exporters/download";

/** Cadre d'un graphique, avec son export PNG. */
export function ChartPanel({ title, file, heights, className, note, toggle, children }: {
  title: string;
  file: string;
  heights: string;
  className?: string;
  note?: string;
  toggle?: { label: string; on: boolean; set: (v: boolean) => void };
  children: ReactNode;
}) {
  return (
    <section className={clsx("min-w-0 rounded-2xl border border-line bg-surface p-3", className)}>
      <div className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-1 px-1">
        <h2 className="text-sm font-semibold tracking-tight">{title}</h2>
        {note && <span className="text-xs text-ink-2">{note}</span>}
        <span className="ml-auto flex items-center gap-3 text-xs">
          {toggle && (
            <label className="flex cursor-pointer items-center gap-1.5 text-ink-2">
              <input type="checkbox" className="accent-accent" checked={toggle.on} onChange={(e) => toggle.set(e.target.checked)} />
              {toggle.label}
            </label>
          )}
          <button type="button" title="Enregistrer en image" className="rounded px-1 text-ink-2 hover:text-accent" onClick={(e) => {
            const svg = e.currentTarget.closest("section")?.querySelector<SVGSVGElement>("svg");
            if (svg) downloadPng(svg, `autolab-${file}.png`, title);
          }}>PNG</button>
        </span>
      </div>
      <div className={heights}>{children}</div>
    </section>
  );
}
