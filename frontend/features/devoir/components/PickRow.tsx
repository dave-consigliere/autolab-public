import { clsx } from "clsx";
import { Icon } from "@/shared/components/Icon";
import { FOCUS } from "@/shared/components/ui";

/** Une ligne à ajouter au devoir. Le rond montre sa place, ou un plus. */
export function PickRow({ rank, title, text, onToggle }: { rank: number; title: string; text?: string; onToggle: () => void }) {
  return (
    <button type="button" aria-pressed={rank >= 0} onClick={onToggle} className={clsx("flex w-full min-w-0 items-center gap-3 rounded-xl px-2 py-2.5 text-left transition-colors", FOCUS, rank < 0 && "hover:bg-field")}>
      <span aria-hidden className={clsx("grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-semibold tabular-nums", rank >= 0 ? "bg-accent text-surface" : "border border-line text-ink-2")}>
        {rank >= 0 ? rank + 1 : <Icon name="plus" className="h-3.5 w-3.5" />}
      </span>
      <span className="min-w-0">
        <span className="block text-[15px] font-medium break-words">{title}</span>
        {text && <span className="block text-sm text-ink-2">{text}</span>}
      </span>
    </button>
  );
}
