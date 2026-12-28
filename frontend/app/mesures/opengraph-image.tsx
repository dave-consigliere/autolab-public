import { MeasuredArt } from "@/shared/preview/art";
import { card } from "@/shared/preview/card";
import { response } from "@/shared/preview/response";

export { contentType, size } from "@/shared/preview/card";
export const alt = "Partir de vos mesures avec AutoLab Pro";

export default function Image() {
  return card({
    title: "Partir de vos mesures",
    text: "Un fichier CSV devient un modèle, puis un PID réglé.",
    art: <MeasuredArt points={response({ zeta: 0.6 }, 60)} />,
  });
}
