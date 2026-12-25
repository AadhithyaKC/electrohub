import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { SpeedInsights } from "@vercel/speed-insights/next";
import MotionProvider from "@/components/MotionProvider";
import Navbar from "@/components/Navbar";
import KeyboardNavigation from "@/components/KeyboardNavigation";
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

export default function RootLayout({ children }: LayoutProps<"/">) {
  const supabaseOrigin = process.env.NEXT_PUBLIC_SUPABASE_URL;

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`dark ${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      {supabaseOrigin && (
        <head>
          <link
            rel="preconnect"
            href={supabaseOrigin}
            crossOrigin="anonymous"
          />
          <link rel="dns-prefetch" href={supabaseOrigin} />
        </head>
      )}
      <body
        suppressHydrationWarning
        className="min-h-full flex flex-col overflow-x-hidden bg-[#FAF9F6] text-[#141517] dark:bg-[#111214] dark:text-[#EEEEF0]"
      >
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem('electrohub-theme');if(t==='light'){document.documentElement.classList.remove('dark');document.documentElement.style.colorScheme='light';}else if(t==='dark'){document.documentElement.classList.add('dark');document.documentElement.style.colorScheme='dark';}}catch(e){}`,
          }}
        />
        <MotionProvider>
          <AuthProvider>
            <KeyboardNavigation />
            <Navbar />
            <main className="w-full min-w-0 flex-1">{children}</main>
          </AuthProvider>
        </MotionProvider>
        <SpeedInsights />
      </body>
    </html>
  );
}
