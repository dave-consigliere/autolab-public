import type { Metadata } from "next";
import StatePage from "@/features/etat/components/StatePage";
import Footer from "@/shared/components/Footer";

export const metadata: Metadata = {
  title: "Espace d’état | AutoLab Pro",
  description: "Écrivez les matrices, placez les pôles à la souris, réglez un observateur et voyez tous les états répondre.",
};

export default function Etat() {
  return (
    <>
      <StatePage />
      <Footer />
    </>
  );
}
