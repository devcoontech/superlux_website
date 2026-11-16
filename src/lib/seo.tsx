import type { Metadata } from "next";
import { BRAND } from "@/data/brand";

/*
 * Per-page search metadata and structured data. Every page states its own canonical address, so search engines index
 * each page in its own right (filter and tracking query strings resolve to the clean path), and its own share preview.
 */
const DEFAULT_IMAGE = "/assets/images/hero-poster.webp";

export const absUrl = (path: string) => (/^https?:\/\//.test(path) ? path : `${BRAND.domain}${path === "/" ? "" : path}`);

export function pageMeta({ title, description, path, image, absoluteTitle, noindex }: {
  title: string; description?: string; path: string; image?: string | null; absoluteTitle?: boolean; noindex?: boolean;
}): Metadata {
  const shareTitle = absoluteTitle ? title : `${title} — ${BRAND.name}`;
  const images = [{ url: image || DEFAULT_IMAGE, alt: title }];
  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    // Next.js replaces (does not merge) openGraph from the layout, so the site-wide fields are repeated here.
    openGraph: { type: "website", siteName: BRAND.name, locale: "en_GB", url: path, title: shareTitle, description, images },
    twitter: { card: "summary_large_image", title: shareTitle, description, images: images.map((i) => i.url) },
    ...(noindex ? { robots: { index: false, follow: true } } : {}),
  };
}

export function JsonLd({ data }: { data: object }) {
  // "<" is escaped so that text from the dashboard can never close the script tag.
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

export const breadcrumbLd = (crumbs: [string, string?][]) => ({
  "@context": "https://schema.org", "@type": "BreadcrumbList",
  itemListElement: crumbs.map(([name, href], i) => ({ "@type": "ListItem", position: i + 1, name, ...(href ? { item: absUrl(href) } : {}) })),
});

export const faqLd = (faqs: { q: string; a: string }[]) => ({
  "@context": "https://schema.org", "@type": "FAQPage",
  mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
});

const provider = { "@type": "LocalBusiness", name: BRAND.name, url: BRAND.domain, telephone: BRAND.phone };

export const serviceLd = ({ name, description, path, image, serviceType }: { name: string; description?: string; path: string; image?: string | null; serviceType: string }) => ({
  "@context": "https://schema.org", "@type": "Service", name, description, serviceType, url: absUrl(path),
  ...(image ? { image: absUrl(image) } : {}), provider, areaServed: { "@type": "Country", name: "United Kingdom" },
});

export const vehicleLd = ({ name, description, path, image, brand, ratePerHour }: { name: string; description?: string; path: string; image?: string | null; brand?: string | null; ratePerHour?: number | null }) => ({
  ...serviceLd({ name: `${name} Chauffeur Hire`, description, path, image, serviceType: "Chauffeur hire" }),
  ...(brand ? { brand: { "@type": "Brand", name: brand } } : {}),
  ...(ratePerHour ? {
    offers: {
      "@type": "Offer", url: absUrl(path), priceCurrency: "GBP", price: ratePerHour.toFixed(2),
      priceSpecification: { "@type": "UnitPriceSpecification", price: ratePerHour.toFixed(2), priceCurrency: "GBP", unitCode: "HUR", unitText: "hour" },
    },
  } : {}),
});
