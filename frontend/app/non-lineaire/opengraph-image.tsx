import { PhaseArt } from "@/shared/preview/art";
import { card } from "@/shared/preview/card";

export { contentType, size } from "@/shared/preview/card";
export const alt = "Systèmes non linéaires avec AutoLab Pro";

export default function Image() {
  return card({ title: "Systèmes non linéaires", text: "Touchez le plan de phase, la trajectoire se dessine.", art: <PhaseArt /> });
}
