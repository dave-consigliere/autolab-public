export function Fraction({ num, den }: { num: string; den: string }) {
  if (den === "1") return <span>{num}</span>;
  return (
    <span className="inline-grid text-center whitespace-nowrap">
      <span className="border-b border-ink px-1.5">{num}</span>
      <span className="px-1.5">{den}</span>
    </span>
  );
}
