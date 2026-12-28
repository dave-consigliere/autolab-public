import { EXERCISES } from "@/features/apprendre/model/exercises";
import { CurveArt } from "@/shared/preview/art";
import { card } from "@/shared/preview/card";
import { response } from "@/shared/preview/response";

export { contentType, size } from "@/shared/preview/card";
export const alt = "Exercice corrigé AutoLab Pro";
export const generateStaticParams = () => EXERCISES.map(({ id }) => ({ id }));

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const exercise = EXERCISES.find((x) => x.id === id);
  if (!exercise) return new Response(null, { status: 404 });
  return card({ title: exercise.title, text: exercise.text, art: <CurveArt points={response({ zeta: 0.3 })} /> });
}
