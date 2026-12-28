import { defaults, systemForm, SYSTEMS } from "@/features/apprendre/model/systems";
import { CurveArt } from "@/shared/preview/art";
import { card } from "@/shared/preview/card";
import { response } from "@/shared/preview/response";

export { contentType, size } from "@/shared/preview/card";
export const alt = "Système réel AutoLab Pro";
export const generateStaticParams = () => SYSTEMS.map(({ id }) => ({ id }));

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const system = SYSTEMS.find((x) => x.id === id);
  if (!system) return new Response(null, { status: 404 });
  return card({ title: system.title, text: system.text, art: <CurveArt points={response(systemForm(system, defaults(system)))} /> });
}
