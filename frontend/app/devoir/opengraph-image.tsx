import { CurveArt } from "@/shared/preview/art";
import { card } from "@/shared/preview/card";
import { response } from "@/shared/preview/response";

export { contentType, size } from "@/shared/preview/card";
export const alt = "Un devoir d'automatique sur AutoLab Pro";

export default function Image() {
  return card({ title: "Un devoir vous attend", text: "Répondez en ligne, puis envoyez votre copie.", art: <CurveArt points={response({ zeta: 0.3 })} /> });
}
