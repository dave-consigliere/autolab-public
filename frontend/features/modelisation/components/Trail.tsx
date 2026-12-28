import { clsx } from "clsx";
import { Icon } from "@/shared/components/Icon";
import { TOOL, TOOLBAR } from "@/shared/components/ui";

/** Où l'on se trouve dans les sous-systèmes emboîtés, et comment en sortir. */
export function Trail({ path, names, onGo }: { path: string[]; names: Map<string, string>; onGo: (level: string | undefined) => void }) {
  const steps = [undefined, ...path];
  return (
    <nav aria-label="Sous-système ouvert" className={clsx(TOOLBAR, "pop absolute top-[4.25rem] left-3 z-10 max-w-[calc(100%-1.5rem)] shadow-float")}>
      <button type="button" aria-label="Sortir du sous-système" title="Sortir du sous-système" onClick={() => onGo(steps[steps.length - 2])} className={clsx(TOOL, "!h-8")}><Icon name="back" /></button>
      {steps.map((id, i) => {
        const name = id === undefined ? "Schéma" : names.get(id);
        return (
          <span key={id ?? ""} className="flex min-w-0 items-center">
            {i > 0 && <Icon name="chevron" className="h-3 w-3 text-ink-2" />}
            {i === steps.length - 1
              ? <span aria-current="page" className="truncate px-2 text-sm font-semibold">{name}</span>
              : <button type="button" onClick={() => onGo(id)} className={clsx(TOOL, "!h-8 !min-w-0 !px-2 text-ink-2")}><span className="truncate">{name}</span></button>}
          </span>
        );
      })}
    </nav>
  );
}
