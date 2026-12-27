import type { Metadata } from "next";
import ExercisePage from "@/features/apprendre/components/ExercisePage";
import { EXERCISES } from "@/features/apprendre/model/exercises";

type Props = { params: Promise<{ id: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => EXERCISES.map(({ id }) => ({ id }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const item = EXERCISES.find((x) => x.id === id);
  return { title: `${item?.title} | AutoLab Pro`, description: item?.text };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  return <ExercisePage key={id} id={id} />;
}
