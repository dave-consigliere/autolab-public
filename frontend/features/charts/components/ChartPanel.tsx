"use client";

import { clsx } from "clsx";
import { ReactNode } from "react";
import { Icon } from "@/shared/components/Icon";
import { FOCUS } from "@/shared/components/ui";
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
    <section className={clsx("panel min-w-0 p-3", className)}>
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
          <button type="button" aria-label="Enregistrer en image PNG" title="Enregistrer en image" className={clsx("tap rounded text-ink-2 hover:text-accent", FOCUS)} onClick={(e) => {
            const svg = e.currentTarget.closest("section")?.querySelector<SVGSVGElement>('svg[role="img"]');
            if (svg) downloadPng(svg, `autolab-${file}.png`, title);
          }}><Icon name="picture" /></button>
        </span>
      </div>
      <div className={heights}>{children}</div>
    </section>
  );
}
