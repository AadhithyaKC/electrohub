import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { SpeedInsights } from "@vercel/speed-insights/next";
import Navbar from "@/components/Navbar";
import { AuthProvider } from "@/context/AuthContext";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const SITE_URL = "https://electrohub-gamma.vercel.app";
const SITE_TITLE = "Electrohub — ECE & Engineering Club Community";
const SITE_DESCRIPTION =
  "ECE & engineering student collective for hardware builds, hackathon teams, workshops, and faculty problem matching.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    siteName: "Electrohub",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
};

const themeInitScript = `
(function () {
  try {
    var theme = localStorage.getItem('electrohub-theme');
    if (!theme) {
      var prefsRaw = localStorage.getItem('electrohub-preferences-v1');
      if (prefsRaw) {
        var prefs = JSON.parse(prefsRaw);
        if (prefs && prefs.theme) theme = prefs.theme;
      }
    }
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-full flex flex-col overflow-x-hidden bg-[#FAF9F6] text-[#141517] dark:bg-[#111214] dark:text-[#EEEEF0] transition-colors duration-150">
        <AuthProvider>
          <Navbar />
          <main className="w-full min-w-0 flex-1">{children}</main>
        </AuthProvider>
        <SpeedInsights />
      </body>
    </html>
  );
}
