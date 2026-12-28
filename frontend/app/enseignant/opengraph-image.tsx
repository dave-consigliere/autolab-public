import { CurveArt } from "@/shared/preview/art";
import { card } from "@/shared/preview/card";
import { response } from "@/shared/preview/response";

export { contentType, size } from "@/shared/preview/card";
export const alt = "Espace enseignant d'AutoLab Pro";

export default function Image() {
  return card({ title: "Espace enseignant", text: "Un devoir par lien, les copies corrigées d'un coup.", art: <CurveArt points={response({ kind: "first" })} /> });
}
