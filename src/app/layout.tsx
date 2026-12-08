import type { Metadata, Viewport } from "next";
import "./globals.css";
import { MotionProvider } from "@/components/motion";
import { Ambience, Snow, Spotlight } from "@/components/effects";

export const metadata: Metadata = {
  title: { default: "L'ESCALE Manager", template: "%s · L'ESCALE Manager" },
  description: "Logiciel de gestion de L'ESCALE — food truck de galettes et crêpes.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "L'ESCALE", statusBarStyle: "default" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
};
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#FAF8F3" }, { media: "(prefers-color-scheme: dark)", color: "#0a1220" }], width: "device-width", initialScale: 1, viewportFit: "cover" };

const themeScript = `try{var t=localStorage.getItem('theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}`;
const swScript = `if('serviceWorker' in navigator&&location.hostname!=='localhost'){addEventListener('load',function(){navigator.serviceWorker.register('/sw.js')})}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body className="min-h-dvh antialiased">
        <MotionProvider><Ambience />{children}<Snow /><Spotlight /></MotionProvider>
        <script dangerouslySetInnerHTML={{ __html: swScript }} />
      </body>
    </html>
  );
}
