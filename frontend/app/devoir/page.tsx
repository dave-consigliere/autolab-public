import type { Metadata } from "next";
import HomeworkPage from "@/features/devoir/components/HomeworkPage";
import Footer from "@/shared/components/Footer";

export const metadata: Metadata = {
  title: "Devoir | AutoLab Pro",
  description: "Un devoir d'automatique à faire en ligne, sans compte. Ouvrez-le, répondez, puis envoyez votre copie.",
};

export default function Page() {
  return <><HomeworkPage /><Footer /></>;
}
