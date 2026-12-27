import { Fragment, ReactNode } from "react";
import { MathText } from "./MathText";

/**
 * Formule écrite en notation courte : `{a|b}` pour une fraction, `x^{2}` pour un exposant,
 * `K_{p}` pour un indice, `√{x}` pour une racine et `⟦a&b;c&d⟧` pour une matrice. Les groupes s'imbriquent.
 */
export function Formula({ children }: { children: string }) {
  return <span className="font-math whitespace-nowrap">{parseFormula(children)}</span>;
}

/** Une phrase où les passages entre `$` sont des formules. */
export function RichText({ children }: { children: string }) {
  // Espace insécable avant la ponctuation haute, pour qu'elle ne passe jamais seule à la ligne.
  return children.replace(/ ([:;?!])/g, "\u00a0$1").split("$").map((part, i) => (i % 2 ? <Formula key={i}>{part}</Formula> : part));
}

export function parseFormula(src: string): ReactNode {
  let i = 0;
  const until = (stops: string): ReactNode => {
    const out: ReactNode[] = [];
    let text = "";
    const flush = () => {
      if (text) out.push(<MathText key={out.length}>{text}</MathText>);
      text = "";
    };
    while (i < src.length && !stops.includes(src[i])) {
      const c = src[i];
      const opens = src[i + 1] === "{";
      if (c === "{" || (opens && "^_√".includes(c))) {
        flush();
        i += c === "{" ? 1 : 2;
        const key = out.length;
        const first = until("|}");
        if (src[i] === "|") {
          i++;
          const second = until("}");
          out.push(
            <span key={key} className="mx-0.5 inline-grid text-center align-middle leading-tight">
              <span className="border-b border-current px-1 pb-px">{first}</span>
              <span className="px-1 pt-px">{second}</span>
            </span>,
          );
        } else if (c === "^") out.push(<sup key={key} className="text-[0.72em] leading-none">{first}</sup>);
        else if (c === "_") out.push(<sub key={key} className="text-[0.72em] leading-none">{first}</sub>);
        else if (c === "√") {
          // Le radical est étiré à la hauteur de son contenu, même une fraction.
          out.push(
            <span key={key} className="inline-flex items-stretch align-middle leading-tight">
              <svg viewBox="0 0 10 20" preserveAspectRatio="none" className="w-[0.55em]" fill="none" stroke="currentColor" role="img" aria-label="racine de">
                <path d="M0 12l2.5-1.5L6 19.5 10 .5" vectorEffect="non-scaling-stroke" />
              </svg>
              <span className="border-t border-current px-0.5 pt-px">{first}</span>
            </span>,
          );
        }
        else out.push(<Fragment key={key}>{first}</Fragment>);
        i++;
      } else if (c === "⟦") {
        flush();
        const cells: ReactNode[] = [];
        let columns = 0;
        do {
          i++;
          cells.push(until("&;⟧"));
          if (src[i] !== "&") columns ||= cells.length;
        } while (i < src.length && src[i] !== "⟧");
        i++;
        out.push(
          <span key={out.length} className="matrix mx-0.5 inline-grid gap-x-3 align-middle leading-snug" style={{ gridTemplateColumns: `repeat(${columns}, auto)` }}>
            {cells.map((cell, k) => <span key={k} className="text-center">{cell}</span>)}
          </span>,
        );
      } else {
        text += c;
        i++;
      }
    }
    flush();
    return out;
  };
  return until("");
}
