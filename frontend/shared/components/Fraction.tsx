import { MathText } from "./MathText";

export function Fraction({ num, den }: { num: string; den: string }) {
  if (den === "1") return <MathText>{num}</MathText>;
  return (
    <span className="inline-grid text-center align-middle whitespace-nowrap">
      <span className="border-b border-current px-1.5"><MathText>{num}</MathText></span>
      <span className="px-1.5"><MathText>{den}</MathText></span>
    </span>
  );
}
