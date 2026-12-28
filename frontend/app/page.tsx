import { HomePage } from "@/features/accueil/components/HomePage";
import { LAB, PREFIX } from "@/features/simulation-workspace/model/link";
import Footer from "@/shared/components/Footer";

// Le laboratoire occupait cette adresse : les liens déjà envoyés portent un réglage et y mènent toujours.
const oldLinks = `if(location.hash.startsWith(${JSON.stringify(PREFIX)}))location.replace(${JSON.stringify(LAB)}+location.hash)`;

export default function Home() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: oldLinks }} />
      <HomePage />
      <Footer />
    </>
  );
}
