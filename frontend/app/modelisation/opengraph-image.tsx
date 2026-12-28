import { DiagramArt } from "@/shared/preview/art";
import { card } from "@/shared/preview/card";

export { contentType, size } from "@/shared/preview/card";
export const alt = "Atelier de blocs AutoLab Pro";

export default function Image() {
  return card({ title: "Atelier de blocs", text: "Posez des blocs, reliez-les : la courbe apparaît.", art: <DiagramArt /> });
}
