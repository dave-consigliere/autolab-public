import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import type { ReactNode } from "react";

/**
 * L'image qui accompagne un lien partagé (WhatsApp, Teams, LinkedIn…).
 * WhatsApp demande moins de 600 Ko et au moins 300 px de large.
 */
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const INK = "#101216";
const PAPER = "#f4f5f7";
const QUIET = "#a4abb8";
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

/** Carte de partage : titre, une phrase, et en bas un dessin de 1200 × 300 qui dit de quoi parle la page. */
export async function card({ title, text, art }: { title: string; text: string; art: ReactNode }) {
  const [titres, texte] = await Promise.all([font("titres.ttf"), font("texte.ttf")]);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", position: "relative", background: INK, color: PAPER, fontFamily: "Texte" }}>
        <div style={{ position: "absolute", left: 0, bottom: 0, width: 1200, height: 300, display: "flex" }}>{art}</div>
        <div style={{ display: "flex", flexDirection: "column", padding: "44px 72px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 28, color: PAPER }}>
            <svg width={38} height={38} viewBox="0 0 24 24" fill="none" stroke={SIGNAL} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 20C6 1 9 3 11 9s4 1 5 0 3 0 5 0" />
            </svg>
            AutoLab Pro
          </div>
          <div style={{ marginTop: 26, fontFamily: "Titres", fontSize: title.length > 26 && !title.includes("\n") ? 66 : 82, lineHeight: 1.04, letterSpacing: "-0.035em", whiteSpace: "pre-wrap" }}>{title}</div>
          <div style={{ marginTop: 16, maxWidth: 960, fontSize: 31, lineHeight: 1.35, color: QUIET }}>{text}</div>
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: "Titres", data: titres, weight: 600 }, { name: "Texte", data: texte, weight: 400 }] },
  );
}
