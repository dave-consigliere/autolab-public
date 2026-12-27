/** Écrit une formule comme dans un livre : variables en italique, nombres et fonctions droits. */
export function MathText({ children }: { children: string }) {
  return (
    <span className="font-math whitespace-nowrap">
      {children.split(/(\p{L}+)/u).map((part, i) => (/^\p{L}$/u.test(part) ? <i key={i}>{part}</i> : part))}
    </span>
  );
}
