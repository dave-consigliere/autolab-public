import type { Run } from "@/features/charts/components/charts";
import { SectionTitle } from "@/shared/components/SectionTitle";
import { CARD, FOCUS } from "@/shared/components/ui";
import { clsx } from "clsx";
import type { HistoryEntry } from "../hooks/useSimulationWorkspace";
import { describeForm } from "../model/form";

const Clear = ({ onClick }: { onClick: () => void }) => (
  <button type="button" onClick={onClick} className={clsx("rounded text-xs text-ink-2 hover:text-bad", FOCUS)}>Effacer</button>
);

export function ComparisonPanel({ frozen, onRemove, onClear }: { frozen: Run[]; onRemove: (id: number) => void; onClear: () => void }) {
  return (
    <section className={CARD}>
      <SectionTitle title="Comparaisons gelées" rightSlot={frozen.length > 0 && <Clear onClick={onClear} />} />
      {frozen.length === 0 ? (
        <p className="text-sm leading-relaxed text-ink-2">Gelez un réglage, changez un paramètre : les deux courbes se superposent.</p>
      ) : (
        <ul className="grid gap-2 text-sm">
          {frozen.map((r) => (
            <li key={r.id} className="flex items-center gap-2 rounded-lg border border-line px-3 py-2">
              <svg width="22" height="6" aria-hidden className="shrink-0"><line x1="0" x2="22" y1="3" y2="3" stroke={r.color} strokeWidth="2.5" strokeDasharray={r.dash} /></svg>
              <span className="min-w-0 break-words">{r.label}</span>
              <button type="button" aria-label={`Retirer ${r.label}`} className={clsx("ml-auto rounded px-1 text-ink-2 hover:text-bad", FOCUS)} onClick={() => onRemove(r.id)}>×</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function HistoryPanel({ history, onRestore, onClear }: { history: HistoryEntry[]; onRestore: (h: HistoryEntry) => void; onClear: () => void }) {
  return (
    <section className={CARD}>
      <SectionTitle title="Historique" rightSlot={history.length > 0 && <Clear onClick={onClear} />} />
      {history.length === 0 ? (
        <p className="text-sm leading-relaxed text-ink-2">Chaque réglage que vous laissez en place est noté ici. Un clic y revient.</p>
      ) : (
        <ul className="grid max-h-72 gap-2 overflow-y-auto">
          {history.map((h) => (
            <li key={h.id}>
              <button type="button" onClick={() => onRestore(h)}
                className={clsx("w-full rounded-lg border border-line border-l-[3px] border-l-accent px-3 py-2 text-left text-xs hover:bg-page", FOCUS)}>
                <span className="font-medium">{describeForm(h.form)}</span>
                <span className="mt-0.5 block text-ink-2 tabular-nums">{h.time}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
