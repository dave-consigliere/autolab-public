import type { Metadata } from "next";
import LearnHome from "@/features/apprendre/components/LearnHome";
import Footer from "@/shared/components/Footer";

export const metadata: Metadata = {
  title: "Apprendre l'automatique | AutoLab Pro",
  description: "TP guidés, exercices corrigés avec de nouvelles valeurs à chaque essai, et systèmes réels mis en équation pas à pas.",
};

export default function Apprendre() {
  return (
    <>
      <LearnHome />
      <Footer />
    </>
  );
}
