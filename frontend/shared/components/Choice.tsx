import { clsx } from "clsx";
import { FOCUS } from "./ui";

/** Choix exclusif entre quelques options courtes. */
export function Choice<T extends string | number>({ options, value, onChange, label, columns = 2 }: {
  options: [T, string][];
  value: T;
  onChange: (v: T) => void;
  label: string;
  columns?: 2 | 3;
}) {
  return (
    <div role="group" aria-label={label} className={clsx("segmented !grid", columns === 3 ? "grid-cols-3" : "grid-cols-2")}>
      {options.map(([id, name]) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)} className={clsx("px-1 py-1.5", FOCUS)}>
          {name}
        </button>
      ))}
    </div>
  );
}
