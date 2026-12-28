import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import type { ReactNode } from "react";

/**
 * L'image qui accompagne un lien partagé (WhatsApp, Teams, LinkedIn…).
 * WhatsApp demande moins de 600 Ko et au moins 300 px de large. Il n'en montre souvent que le carré central,
 * réduit à une vignette : le titre et l'essentiel du dessin tiennent donc entre 285 et 915 px.
 */
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const INK = "#101216";
const PAPER = "#f4f5f7";
export const SIGNAL = "#4c9bff";

const font = (name: string) => readFile(join(process.cwd(), "shared/preview/fonts", name));

/** Le signe du produit : une réponse qui dépasse, puis se pose. */
export function Mark({ size: px, radius = 0.28 }: { size: number; radius?: number }) {
  return (
    <div style={{ display: "flex", width: px, height: px, borderRadius: px * radius, background: INK, alignItems: "center", justifyContent: "center" }}>
      <svg width={px * 0.7} height={px * 0.7} viewBox="0 0 24 24" fill="none" stroke={SIGNAL} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 20C6 1 9 3 11 9s4 1 5 0 3 0 5 0" />
      </svg>
    </div>
  );
}

/** Corps du titre : le mot le plus long tient dans le carré central, et le titre sur trois lignes. */
function titleSize(title: string): number {
  const longest = Math.max(...title.split(/\s/).map((w) => w.length));
  return title.length > 34 ? 62 : longest > 11 || title.length > 22 ? 74 : 90;
}

/** Carte de partage : le titre au centre, et en bas un dessin de 1200 × 300 qui dit de quoi parle la page. */
export async function card({ title, art }: { title: string; art: ReactNode }) {
  const [titres, texte] = await Promise.all([font("titres.ttf"), font("texte.ttf")]);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", justifyContent: "center", position: "relative", background: INK, color: PAPER, fontFamily: "Texte" }}>
        <div style={{ position: "absolute", left: 0, bottom: 0, width: 1200, height: 300, display: "flex" }}>{art}</div>
        <div style={{ position: "absolute", left: 40, top: 36, display: "flex", alignItems: "center", gap: 12, fontSize: 28 }}>
          <svg width={38} height={38} viewBox="0 0 24 24" fill="none" stroke={SIGNAL} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 20C6 1 9 3 11 9s4 1 5 0 3 0 5 0" />
          </svg>
          AutoLab Pro
        </div>
        <div style={{ display: "flex", width: 590, height: 330, alignItems: "center", justifyContent: "center", textAlign: "center", fontFamily: "Titres", fontSize: titleSize(title), lineHeight: 1.04, letterSpacing: "-0.035em" }}>{title}</div>
      </div>
    ),
    { ...size, fonts: [{ name: "Titres", data: titres, weight: 600 }, { name: "Texte", data: texte, weight: 400 }] },
  );
}
