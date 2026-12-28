import type { Run } from "@/features/charts/components/charts";
import { MenuItem } from "@/shared/components/Menu";
import { SectionTitle } from "@/shared/components/SectionTitle";
import { Icon } from "@/shared/components/Icon";
import { CARD, FOCUS } from "@/shared/components/ui";
import { clsx } from "clsx";
import type { HistoryEntry } from "../hooks/useSimulationWorkspace";
import { describeForm } from "../model/form";

const Clear = ({ onClick }: { onClick: () => void }) => (
  <button type="button" onClick={onClick} className={clsx("rounded text-xs text-ink-2 hover:text-bad", FOCUS)}>Effacer</button>
);

export function ComparisonPanel({ frozen, onRemove, onClear }: { frozen: Run[]; onRemove: (id: number) => void; onClear: () => void }) {
  if (frozen.length === 0) return null;
  return (
    <section className={CARD}>
      <SectionTitle title="Courbes gelées" rightSlot={<Clear onClick={onClear} />} />
      <ul className="grid gap-2 text-sm">
        {frozen.map((r) => (
          <li key={r.id} className="flex items-center gap-2 rounded-lg border border-line px-3 py-2">
            <svg width="22" height="6" aria-hidden className="shrink-0"><line x1="0" x2="22" y1="3" y2="3" stroke={r.color} strokeWidth="2.5" strokeDasharray={r.dash} /></svg>
            <span className="min-w-0 break-words">{r.label}</span>
            <button type="button" aria-label={`Retirer ${r.label}`} className={clsx("ml-auto rounded p-1 text-ink-2 hover:text-bad", FOCUS)} onClick={() => onRemove(r.id)}><Icon name="close" className="h-3.5 w-3.5" /></button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Réglages déjà essayés, dans le menu « Historique ». */
export function HistoryList({ history, onRestore, onClear }: { history: HistoryEntry[]; onRestore: (h: HistoryEntry) => void; onClear: () => void }) {
  if (history.length === 0) return <p className="p-3 text-sm leading-relaxed text-ink-2">Chaque réglage que vous laissez en place est noté ici. Un clic y revient.</p>;
  return (
    <>
      {history.map((h) => <MenuItem key={h.id} title={describeForm(h.form)} text={h.time} onClick={() => onRestore(h)} />)}
      <div className="border-t border-line p-2 text-right"><Clear onClick={onClear} /></div>
    </>
  );
}
