import { PolesArt } from "@/shared/preview/art";
import { card } from "@/shared/preview/card";

export { contentType, size } from "@/shared/preview/card";
export const alt = "Espace d'état avec AutoLab Pro";

export default function Image() {
  return card({ title: "Espace d'état", text: "Placez les pôles à la souris, les états répondent.", art: <PolesArt /> });
}
