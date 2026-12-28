/** Écrit un nombre dans un champ, avec la virgule et le vrai signe moins. */
export const writeNumber = (v: number): string => String(v).replace(".", ",").replaceAll("-", "−");

/** Lit un nombre écrit avec une virgule ou un point. Rend null si le texte n'en est pas un. */
export function readNumber(text: string): number | null {
  const clean = text.trim().replace(",", ".").replaceAll("−", "-");
  const v = Number(clean);
  return clean === "" || !Number.isFinite(v) ? null : v;
}
