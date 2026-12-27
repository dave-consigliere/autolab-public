import type { Metadata } from "next";
import DigitalPage from "@/features/numerique/components/DigitalPage";
import Footer from "@/shared/components/Footer";

export const metadata: Metadata = {
  title: "Commande numérique | AutoLab Pro",
  description: "Échantillonnez un PID, voyez l'effet de la période et récupérez le programme Arduino.",
};

export default function Numerique() {
  return (
    <>
      <DigitalPage />
      <Footer />
    </>
  );
}
