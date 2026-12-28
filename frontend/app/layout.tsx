import type { Metadata, Viewport } from "next";
import { Geist_Mono, Instrument_Sans, STIX_Two_Text } from "next/font/google";
import "./globals.css";

/** Textes et titres. Sans police de secours intégrée : les lettres grecques (ζ, ω) viennent ainsi de la police des formules. */
const text = Instrument_Sans({ variable: "--font-instrument", subsets: ["latin"], adjustFontFallback: false });
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
/** Caractères mathématiques des formules. */
const math = STIX_Two_Text({ variable: "--font-stix", subsets: ["latin", "greek"], style: ["normal", "italic"], adjustFontFallback: false });

/** Adresse publique du site, pour les liens absolus des aperçus. Vercel fournit ces variables. */
const host = process.env.VERCEL_ENV === "production" ? process.env.VERCEL_PROJECT_PRODUCTION_URL : process.env.VERCEL_BRANCH_URL ?? process.env.VERCEL_URL;

export const metadata: Metadata = {
  metadataBase: new URL(host ? `https://${host}` : "http://localhost:3000"),
  title: "AutoLab Pro : laboratoire d'automatique",
  description:
    "Simulez et analysez un système asservi en temps réel, sans code : réponse temporelle, Bode, Nyquist, Black, lieu d'Evans et marges de stabilité.",
  // Aperçu d'un lien partagé. L'adresse, le titre et l'image de chaque page s'y ajoutent.
  openGraph: { type: "website", siteName: "AutoLab Pro", locale: "fr_FR", url: "./" },
  twitter: { card: "summary_large_image" },
};

// La barre du bas tient compte de la zone réservée aux gestes du téléphone.
export const viewport: Viewport = { viewportFit: "cover", themeColor: "#101216" };

// Applique le thème avant le premier affichage.
const themeScript = `try{var t=localStorage.getItem("theme")}catch(e){}
document.documentElement.dataset.theme=t||(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light")`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className={`${text.variable} ${mono.variable} ${math.variable} font-sans antialiased`}>{children}</body>
    </html>
  );
}
