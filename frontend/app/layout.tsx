import type { Metadata } from "next";
import { Geist, Geist_Mono, STIX_Two_Text } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
/** Caractères mathématiques des formules. */
const math = STIX_Two_Text({ variable: "--font-stix", subsets: ["latin", "greek"], style: ["normal", "italic"] });

export const metadata: Metadata = {
  title: "AutoLab Pro : laboratoire d'automatique",
  description:
    "Simulez et analysez un système asservi en temps réel, sans code : réponse temporelle, Bode, Nyquist, Black, lieu d'Evans et marges de stabilité.",
};

// Applique le thème avant le premier affichage.
const themeScript = `try{var t=localStorage.getItem("theme")}catch(e){}
document.documentElement.dataset.theme=t||(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light")`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className={`${geistSans.variable} ${geistMono.variable} ${math.variable} font-sans antialiased`}>{children}</body>
    </html>
  );
}
