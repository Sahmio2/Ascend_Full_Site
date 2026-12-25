import type { Metadata, Viewport } from "next";
import "@/globals.css";
import "../../design/ascend-color-tokens.css";
import "@/styles/ascend-fonts.css";
import "@/styles/ascend-shared.css";

export const metadata: Metadata = {
  title: "ASCEND — Personalised Online Physique Coaching",
  description:
    "Personalised online coaching for gym beginners. Structured workouts, practical Nigerian nutrition and twice-monthly reviews with Sahmi El.",
  icons: {
    icon: "/favicon.svg",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#F4EFE3",
  colorScheme: "light dark",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning data-scroll-behavior="smooth">
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var m=(localStorage.getItem('ascend_public_theme') || localStorage.getItem('ascend_access_theme'))==='dark'?'dark':'light';document.documentElement.setAttribute('data-theme',m);}catch(e){}})();`,
          }}
        />
      </head>
      <body>
        {children}
      </body>
    </html>
  );
}
