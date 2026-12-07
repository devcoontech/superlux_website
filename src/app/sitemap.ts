import type { MetadataRoute } from "next";
import { BRAND } from "@/data/brand";
import { getFleetWithPoa } from "@/lib/catalogue";
import { SERVICES, EXTRA_SERVICE_PAGES } from "@/data/services";
import { loadAirports } from "@/data/airports";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [FLEET, AIRPORTS] = await Promise.all([getFleetWithPoa(), loadAirports()]);

  const base = BRAND.domain;
  const routes = ["", "/fleet", "/services", "/about", "/faq", "/contact", "/feedback", "/privacy", "/terms"];
  const dyn = [
    ...FLEET.map((v) => `/fleet/${v.id}`),
    ...SERVICES.map((s) => `/services/${s.id}`),
    ...Object.keys(EXTRA_SERVICE_PAGES).map((id) => `/services/${id}`),
    ...AIRPORTS.map((a) => `/airports/${a.id}`),
  ];
  // No lastModified: stamping every page with the time of the request tells search engines nothing, and they
  // learn to ignore the field. /lookup is left out because it is not indexed.
  return [...routes, ...dyn].map((r) => ({ url: `${base}${r}` }));
}
