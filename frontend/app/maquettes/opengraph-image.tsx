import { RigArt } from "@/shared/preview/art";
import { card } from "@/shared/preview/card";

export { contentType, size } from "@/shared/preview/card";
export const alt = "Maquettes animées AutoLab Pro";

export default function Image() {
  return card({ title: "Maquettes animées", text: "Poussez le pendule, la boucle le rattrape.", art: <RigArt /> });
}
