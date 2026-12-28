/** Dégradé posé sous une courbe : franc près du tracé, nul en bas. À placer une fois dans un `<svg>`, puis `fill="url(#id)"`. */
export const Fade = ({ id, color = "var(--s1)", strength = 0.24 }: { id: string; color?: string; strength?: number }) => (
  <defs>
    <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor={color} stopOpacity={strength} />
      <stop offset="1" stopColor={color} stopOpacity={0} />
    </linearGradient>
  </defs>
);
