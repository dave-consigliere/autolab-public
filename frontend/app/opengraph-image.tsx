import { CurveArt } from "@/shared/preview/art";
import { card } from "@/shared/preview/card";
import { response } from "@/shared/preview/response";

export { contentType, size } from "@/shared/preview/card";
export const alt = "AutoLab Pro, le laboratoire d'automatique";

export default function Image() {
  return card({
    title: "L’automatique,\nsans une ligne de code",
    text: "Réglez, observez, comprenez : la réponse suit chaque geste.",
    art: <CurveArt points={response({ zeta: 0.22 })} />,
  });
}
