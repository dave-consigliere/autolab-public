import { ImageResponse } from "next/og";
import { Mark } from "@/shared/preview/card";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Icône de l'écran d'accueil : iOS arrondit lui-même les coins. */
export default function AppleIcon() {
  return new ImageResponse(<Mark size={180} radius={0} />, size);
}
