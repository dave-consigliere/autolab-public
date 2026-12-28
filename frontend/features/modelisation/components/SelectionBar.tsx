import { clsx } from "clsx";
import { Icon, IconName } from "@/shared/components/Icon";
import { TOOL, TOOLBAR } from "@/shared/components/ui";
import type { ModelingActions } from "../hooks/useModelingWorkspace";

/** Actions sur plusieurs blocs choisis ensemble. */
export function SelectionBar({ count, actions, onGroup }: { count: number; actions: ModelingActions; onGroup: () => void }) {
  const tool = (name: IconName, label: string, onClick: () => void, className?: string) => (
    <button type="button" aria-label={label} title={label} onClick={onClick} className={clsx(TOOL, className)}><Icon name={name} className="h-[18px] w-[18px]" /></button>
  );
  return (
    <div role="toolbar" aria-label="Blocs choisis" className={clsx(TOOLBAR, "pop absolute bottom-4 right-3 z-20 shadow-float sm:right-auto sm:left-1/2 sm:-translate-x-1/2")}>
      <span className="px-2.5 text-sm whitespace-nowrap text-ink-2 max-sm:hidden">{count} blocs</span>
      <button type="button" title="Regrouper (Ctrl+G)" onClick={onGroup} className={clsx(TOOL, "bg-accent-soft text-accent")}><Icon name="group" className="h-[18px] w-[18px]" />Regrouper</button>
      {tool("rotate", "Tourner (R)", () => actions.rotateSelected(1))}
      {tool("copy", "Dupliquer (Ctrl+D)", () => actions.duplicate())}
      {tool("trash", "Supprimer les blocs choisis", actions.removeSelected, "hover:!bg-bad/10 hover:!text-bad")}
    </div>
  );
}
