import type { Metadata } from "next";
import TpWorkspace from "@/features/apprendre/components/TpWorkspace";
import { TPS } from "@/features/apprendre/model/tps";

type Props = { params: Promise<{ id: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => TPS.map(({ id }) => ({ id }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const item = TPS.find((x) => x.id === id);
  return { title: `${item?.title} | AutoLab Pro`, description: item?.text };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  return <TpWorkspace key={id} id={id} />;
}
