import { SampledArt } from "@/shared/preview/art";
import { card } from "@/shared/preview/card";
import { response } from "@/shared/preview/response";

export { contentType, size } from "@/shared/preview/card";
export const alt = "Commande numérique avec AutoLab Pro";

export default function Image() {
  return card({
    title: "Commande numérique",
    text: "Échantillonnez un PID et emportez le programme Arduino.",
    art: <SampledArt points={response({ zeta: 0.4 })} />,
  });
}
