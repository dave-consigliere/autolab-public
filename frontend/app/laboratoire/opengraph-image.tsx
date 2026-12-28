import { CurveArt } from "@/shared/preview/art";
import { card } from "@/shared/preview/card";
import { response } from "@/shared/preview/response";

export { contentType, size } from "@/shared/preview/card";
export const alt = "Laboratoire AutoLab Pro";

export default function Image() {
  return card({
    title: "Laboratoire",
    text: "Réglez un système et son PID, la réponse suit.",
    art: <CurveArt points={response({ zeta: 0.35 })} />,
  });
}
