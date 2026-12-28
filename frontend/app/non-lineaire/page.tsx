import type { Metadata } from "next";
import NonlinearPage from "@/features/nonlineaire/components/NonlinearPage";
import Footer from "@/shared/components/Footer";

export const metadata: Metadata = {
  title: "Systèmes non linéaires | AutoLab Pro",
  description: "Touchez le plan de phase pour lancer une trajectoire, voyez les équilibres, les cycles limites et le modèle linéarisé.",
};

export default function Page() {
  return <><NonlinearPage /><Footer /></>;
}
