import type { Metadata } from "next";
import Workspace from "@/features/simulation-workspace/components/Workspace";
import Footer from "@/shared/components/Footer";

export const metadata: Metadata = {
  title: "Laboratoire | AutoLab Pro",
  description: "Réglez un système et son PID, et lisez aussitôt la réponse, Bode, Nyquist, Black, le lieu d’Evans et les marges.",
};

export default function Laboratoire() {
  return (
    <>
      <Workspace />
      <Footer />
    </>
  );
}
