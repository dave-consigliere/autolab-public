import { CurveArt } from "@/shared/preview/art";
import { card } from "@/shared/preview/card";
import { response } from "@/shared/preview/response";

export { contentType, size } from "@/shared/preview/card";
export const alt = "Apprendre l'automatique avec AutoLab Pro";

export default function Image() {
  return card({
    title: "Apprendre l'automatique",
    text: "TP guidés, exercices corrigés et systèmes réels.",
    art: <CurveArt points={response({ kind: "first" })} />,
  });
}
