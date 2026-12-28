import type { Metadata } from "next";
import TeacherPage from "@/features/devoir/components/TeacherPage";
import Footer from "@/shared/components/Footer";

export const metadata: Metadata = {
  title: "Espace enseignant | AutoLab Pro",
  description: "Composez un devoir d’automatique, partagez-le par un lien et recevez des copies déjà corrigées. Sans compte.",
};

export default function Page() {
  return <><TeacherPage /><Footer /></>;
}
