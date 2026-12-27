import { clsx } from "clsx";
import { SectionTitle } from "@/shared/components/SectionTitle";
import { CARD, FOCUS } from "@/shared/components/ui";
import type { Form } from "../model/form";
import { Preset, PRESETS, View } from "../model/presets";

export function PresetList({ form, view, onApply }: { form: Form; view: View; onApply: (p: Preset) => void }) {
  const current = JSON.stringify(form);
  return (
    <section className={CARD}>
      <SectionTitle title="Simulations recommandées" />
      <div className="grid gap-2 sm:max-lg:grid-cols-2">
        {PRESETS.map((p) => {
          const active = p.view === view && JSON.stringify(p.form) === current;
          return (
            <button key={p.title} type="button" aria-pressed={active} onClick={() => onApply(p)}
              className={clsx("rounded-xl border px-3 py-2.5 text-left", FOCUS, active ? "border-accent bg-accent-soft" : "border-line hover:bg-page")}>
              <span className="flex items-start justify-between gap-2">
                <span className="text-sm font-semibold tracking-tight">{p.title}</span>
                <span className="shrink-0 rounded-full border border-line bg-surface px-2 py-0.5 text-[11px] font-medium text-ink-2">{p.badge}</span>
              </span>
              <span className="mt-0.5 block text-xs leading-relaxed text-ink-2">{p.text}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
