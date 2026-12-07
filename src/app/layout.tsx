import type { Metadata } from "next";
import { Inter, Playfair_Display } from "next/font/google";
import "./globals.css";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { ChatWidget } from "@/components/ChatWidget";
import { CookieBanner } from "@/components/CookieBanner";
import { VehicleModal } from "@/components/VehicleModal";
import { BRAND } from "@/data/brand";
import { FleetProvider } from "@/components/FleetProvider";
import { SiteLoader, SiteLoaderMarkup } from "@/components/SiteLoader";
import { getAirports, getConfig, getExtras, getFleetWithPoa, getServices, getTerms } from "@/lib/catalogue";

// Fonts are self-hosted by next/font (no request to Google, no layout shift while they load). They set the
// --font-serif and --font-sans variables that globals.css and the Tailwind config use.
const serif = Playfair_Display({ subsets: ["latin"], style: ["normal", "italic"], variable: "--font-serif", display: "swap" });
const sans = Inter({ subsets: ["latin"], style: ["normal", "italic"], variable: "--font-sans", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(BRAND.domain),
  title: { default: "Superluxe Chauffeurs — Luxury Chauffeur Service UK", template: "%s — Superluxe Chauffeurs" },
  description: "Exceptional chauffeur-driven travel across the UK. Arrive in a class of your own.",
  // Each page sets its own canonical address and share preview (lib/seo.tsx); these are the fallbacks.
  openGraph: { type: "website", siteName: BRAND.name, locale: "en_GB", title: "Superluxe Chauffeurs", description: "Luxury chauffeur service across the UK.", images: ["/assets/images/hero-poster.webp"] },
  twitter: { card: "summary_large_image" },
};

const orgJsonLd = {
  "@context": "https://schema.org", "@type": "LocalBusiness", name: BRAND.name,
  url: BRAND.domain, areaServed: "United Kingdom", priceRange: "£££",
  telephone: BRAND.phone, sameAs: [BRAND.instagram, BRAND.tiktok],
  address: { "@type": "PostalAddress", streetAddress: "Mayfair Place", addressLocality: "London", postalCode: "W1J 8AJ", addressCountry: "GB" },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // The live catalogue from the booking system, shared with the booking flow, quick view and navigation.
  const [fleet, services, extras, config, airports, terms] = await Promise.all([getFleetWithPoa(), getServices(), getExtras(), getConfig(), getAirports(), getTerms()]);
  return (
    <html lang="en-GB" className={`${serif.variable} ${sans.variable}`} suppressHydrationWarning>
      <body className="font-sans antialiased">
        <SiteLoaderMarkup />
        <SiteLoader />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(orgJsonLd).replace(/</g, "\\u003c") }} />
        <FleetProvider value={{ fleet, services, extras, config, airports, terms }}>
          <Nav />
          <main id="main">{children}</main>
          <Footer />
          <ChatWidget />
          <CookieBanner />
          <VehicleModal />
        </FleetProvider>

      </body>
    </html>
  );
}
