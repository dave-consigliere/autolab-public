import type { Metadata } from "next";
import MeasuresPage from "@/features/mesures/components/MeasuresPage";
import Footer from "@/shared/components/Footer";

export const metadata: Metadata = {
  title: "Partir de vos mesures | AutoLab Pro",
  description: "Importez un essai réel en CSV, obtenez son modèle et réglez un PID dessus.",
};

export default function Mesures() {
  return (
    <>
      <MeasuresPage />
      <Footer />
    </>
  );
}
