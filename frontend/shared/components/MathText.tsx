/** Espace fine : ce qui la suit est une unité, écrite droite. */
export const UNIT = "\u202f";

/** Écrit une formule comme dans un livre : variables en italique, nombres et fonctions droits. */
export function MathText({ children }: { children: string }) {
  const [math, ...units] = children.split(UNIT);
  return (
    <span className="font-math whitespace-nowrap">
      {math.split(/(\p{L}+)/u).map((part, i) => (/^\p{L}$/u.test(part) ? <i key={i}>{part}</i> : part))}
      {units.length > 0 && `${UNIT}${units.join(UNIT)}`}
    </span>
  );
}
