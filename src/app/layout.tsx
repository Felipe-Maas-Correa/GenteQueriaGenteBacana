import type { Metadata, Viewport } from "next"
import { Fraunces, Geist_Mono, Instrument_Sans } from "next/font/google"

import { AppProviders } from "@/components/layout/app-providers"
import { adsConfig } from "@/lib/ads"
import { siteConfig } from "@/lib/site"

import "@/styles/globals.css"

const fontDisplay = Fraunces({
  variable: "--font-display",
  subsets: ["latin"],
  axes: ["opsz", "SOFT"],
  style: ["normal", "italic"],
  display: "swap",
})

const fontSans = Instrument_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  display: "swap",
})

const fontMono = Geist_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  display: "swap",
})

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: {
    default: siteConfig.name,
    template: `%s · ${siteConfig.name}`,
  },
  description: siteConfig.description,
  applicationName: siteConfig.name,
  // Comprova ao AdSense que o site é do jornal.
  other: adsConfig.client ? { "google-adsense-account": adsConfig.client } : undefined,
  openGraph: {
    type: "website",
    locale: "pt_BR",
    siteName: siteConfig.name,
    title: siteConfig.name,
    description: siteConfig.description,
  },
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#292929" },
  ],
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      suppressHydrationWarning
      className={`${fontDisplay.variable} ${fontSans.variable} ${fontMono.variable} h-full antialiased print:h-auto`}
    >
      <head>
        {/* Abre a conexão com o banco enquanto a página ainda carrega. */}
        <link rel="preconnect" href="https://firestore.googleapis.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://firestore.googleapis.com" />
      </head>
      <body className="flex min-h-full flex-col print:block print:min-h-0">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  )
}
