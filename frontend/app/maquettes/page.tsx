import type { Metadata } from "next";
import RigsPage from "@/features/maquettes/components/RigsPage";
import Footer from "@/shared/components/Footer";

export const metadata: Metadata = {
  title: "Maquettes animées | AutoLab Pro",
  description: "Pendule, moteur, cuve et suspension en mouvement : réglez le PID, poussez la maquette et voyez la boucle réagir.",
};

export default function Maquettes() {
  return (
    <>
      <RigsPage />
      <Footer />
    </>
  );
}
