// Supplied section/service/airport photography (ASSET-MAP.md).
export const SERVICE_IMAGE: Record<string, string> = {
  "airport-transfers": "/assets/images/services/airport-transfers.webp",
  "point-to-point": "/assets/images/services/point-to-point.webp",
  "hourly-hire": "/assets/images/services/hourly-hire.webp",
  "corporate": "/assets/images/services/corporate.webp",
  "events": "/assets/images/services/events.webp",
  "weddings": "/assets/images/services/weddings.webp",
  "roadshows": "/assets/images/services/roadshows.webp",
};
export const AIRPORT_IMAGE: Record<string, string> = {
  "heathrow": "/assets/images/airports/heathrow.webp",
  "gatwick": "/assets/images/airports/gatwick.webp",
  "stansted": "/assets/images/airports/stansted.webp",
  "luton": "/assets/images/airports/luton.webp",
  "london-city": "/assets/images/airports/london-city.webp",
  "farnborough": "/assets/images/airports/farnborough.webp",
  "biggin-hill": "/assets/images/airports/biggin-hill.webp",
  "raf-northolt": "/assets/images/airports/raf-northolt.webp",
};
export const SECTION_IMAGE: Record<string, string> = {
  about: "/assets/images/sections/about.webp",
  experience: "/assets/images/sections/experience.webp",
};
export const serviceImage = (id: string) => SERVICE_IMAGE[id] || null;
export const airportImage = (id: string) => AIRPORT_IMAGE[id] || null;
export const sectionImage = (k: string) => SECTION_IMAGE[k] || null;
