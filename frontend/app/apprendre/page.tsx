import type { Metadata } from "next";
import LearnHome from "@/features/apprendre/components/LearnHome";
import { sparks } from "@/features/apprendre/model/sparks";
import Footer from "@/shared/components/Footer";

export const metadata: Metadata = {
  title: "Apprendre l’automatique | AutoLab Pro",
  description: "TP guidés, exercices corrigés avec de nouvelles valeurs à chaque essai, et systèmes réels mis en équation pas à pas.",
};

export default function Apprendre() {
  return (
    <>
      <LearnHome curves={sparks()} />
      <Footer />
    </>
  );
}
