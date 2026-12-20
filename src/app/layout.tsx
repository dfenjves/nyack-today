import type { Metadata, Viewport } from "next";
import { serializeJsonLd } from '@/lib/utils/json-ld'
import localFont from "next/font/local";
import { Analytics } from "@vercel/analytics/react";
import "./globals.css";

// Fonts are self-hosted: on Vercel's build machines Google Fonts serves them
// from fonts.gstatic.com/l/font?kit=...&skey=... URLs, which Turbopack's
// next/font/google loader can't resolve, failing the build. Each file is the
// same latin variable-weight file Google serves for the weights we use.

// Weights 400-700.
const plusJakartaSans = localFont({
  src: "./fonts/plus-jakarta-sans-latin.woff2",
  variable: "--font-jakarta",
  weight: "400 700",
  display: "swap",
  adjustFontFallback: "Arial",
  fallback: ["sans-serif"],
});

// Weights 500-700.
const fraunces = localFont({
  src: "./fonts/fraunces-latin.woff2",
  variable: "--font-fraunces",
  weight: "500 700",
  display: "swap",
  adjustFontFallback: "Times New Roman",
  fallback: ["serif"],
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://nyacktoday.com';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Nyack Today - What's Happening in Nyack",
    template: "%s | Nyack Today",
  },
  description: "Find events, shows, and things to do in and around Nyack, NY. Tonight's events, weekend activities, and more.",
  keywords: ["Nyack", "events", "things to do", "Hudson Valley", "concerts", "shows", "family activities", "Nyack NY", "Rockland County", "live music", "comedy shows"],
  authors: [{ name: "Nyack Today" }],
  creator: "Nyack Today",
  publisher: "Nyack Today",
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: siteUrl,
    siteName: "Nyack Today",
    title: "Nyack Today - What's Happening in Nyack",
    description: "Find events, shows, and things to do in and around Nyack, NY. Tonight's events, weekend activities, and more.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Nyack Today - What's Happening in Nyack",
    description: "Find events, shows, and things to do in and around Nyack, NY.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon.ico", sizes: "any" },
    ],
    shortcut: "/favicon-16x16.png",
    apple: "/apple-touch-icon.png",
  },
  manifest: "/site.webmanifest",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#1E3A2F",
};

const websiteJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: 'Nyack Today',
  url: 'https://nyacktoday.com',
  description: "Find events, shows, and things to do in and around Nyack, NY.",
  potentialAction: {
    '@type': 'SearchAction',
    target: {
      '@type': 'EntryPoint',
      urlTemplate: 'https://nyacktoday.com/?q={search_term_string}',
    },
    'query-input': 'required name=search_term_string',
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(websiteJsonLd) }}
        />
      </head>
      <body
        className={`${plusJakartaSans.variable} ${fraunces.variable} antialiased min-h-screen`}
      >
        {children}
        <Analytics />
      </body>
    </html>
  );
}
