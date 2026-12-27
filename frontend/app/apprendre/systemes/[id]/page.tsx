import type { Metadata } from "next";
import SystemPage from "@/features/apprendre/components/SystemPage";
import { SYSTEMS } from "@/features/apprendre/model/systems";

type Props = { params: Promise<{ id: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => SYSTEMS.map(({ id }) => ({ id }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const item = SYSTEMS.find((x) => x.id === id);
  return { title: `${item?.title} | AutoLab Pro`, description: item?.text };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  return <SystemPage key={id} id={id} />;
}
