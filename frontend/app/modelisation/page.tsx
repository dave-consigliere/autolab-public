import type { Metadata } from "next";
import ModelingPage from "@/features/modelisation/components/ModelingPage";
import Footer from "@/shared/components/Footer";

export const metadata: Metadata = {
  title: "Modélisation par blocs | AutoLab Pro",
  description: "Construisez un schéma-bloc avec boucles, sommateurs et perturbations, et voyez sa réponse se mettre à jour en direct.",
};

export default function Modelisation() {
  return (
    <>
      <ModelingPage />
      <Footer />
    </>
  );
}
