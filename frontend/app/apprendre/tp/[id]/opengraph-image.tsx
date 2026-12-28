import { TPS } from "@/features/apprendre/model/tps";
import { CurveArt } from "@/shared/preview/art";
import { card } from "@/shared/preview/card";
import { response } from "@/shared/preview/response";

export { contentType, size } from "@/shared/preview/card";
export const alt = "Travaux pratiques AutoLab Pro";
export const generateStaticParams = () => TPS.map(({ id }) => ({ id }));

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const tp = TPS.find((x) => x.id === id);
  if (!tp) return new Response(null, { status: 404 });
  return card({ title: tp.title, text: tp.text, art: <CurveArt points={response({ ...tp.start, ...tp.steps[0].set })} /> });
}
