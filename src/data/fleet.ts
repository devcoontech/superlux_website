/*
 * Fleet types and presentation helpers. The vehicles themselves (names, rates, capacities, availability, photos)
 * come from the booking API and are managed in the admin dashboard: see lib/catalogue.ts (server) and
 * components/FleetProvider.tsx (browser). Only the "Other Vehicle" price-on-application option lives here: it is
 * an enquiry route, not a bookable vehicle.
 */
export type AvailabilityState = "confirmed" | "unconfirmed" | "followup" | "quote";
export type VehicleBody = "saloon" | "limo" | "suv" | "van" | "poa";

export interface Vehicle {
  /** URL slug, e.g. "mercedes-s-class" (the website's /fleet/<id> pages). */
  id: string;
  /** The vehicle's id in the booking system. */
  uuid?: string;
  name: string;
  cat: string;
  body: VehicleBody;
  pax: number | null;
  lgBags: number | null;
  smBags: number | null;
  /** Hourly rate in pounds, as the booking system prices it. null for POA. */
  rate: number | null;
  avail: AvailabilityState;
  poa?: boolean;
  desc: string;
  /** Cover photo URL from the booking system. */
  image?: string | null;
  /** Manufacturer as shown in the brand scroller, e.g. "Mercedes-Benz". */
  brand?: string | null;
}

export const POA_VEHICLE: Vehicle = {
  id: "other-vehicle", name: "Other Vehicle", cat: "Price on Application", body: "poa", pax: null, lgBags: null, smBags: null, rate: null,
  avail: "quote", poa: true,
  desc: "Looking for something specific or a vehicle not listed? Tell us your requirements and our team will prepare a tailored quotation.",
};

export const brandOf = (v: Vehicle) => v.brand ?? null;
export const brandSlug = (b: string) => b.toLowerCase().replace(/[^a-z0-9]+/g, "-");

/* Manufacturer logos we hold (public/assets/logos/brands). A brand in the fleet without one is shown by name. */
const BRAND_LOGOS: Record<string, [file: string, logoHeight: number]> = {
  "Mercedes-Benz": ["mercedes", 68], "Rolls-Royce": ["rollsroyce", 76], Bentley: ["bentley", 48], BMW: ["bmw", 68], "Land Rover": ["landrover", 104], Cadillac: ["cadillac", 104],
};
const BRAND_ORDER = Object.keys(BRAND_LOGOS);

export type Manufacturer = { name: string; slug: string; logo: string | null; logoHeight: number; count: number };

/** Every manufacturer we hold a logo for, in display order, whether or not the fleet has one of its cars yet. */
export const LOGO_BRANDS = BRAND_ORDER.map((name) => ({
  name, slug: brandSlug(name), logo: `/assets/logos/brands/${BRAND_LOGOS[name][0]}.svg`, logoHeight: BRAND_LOGOS[name][1],
}));

/** The manufacturers in the current fleet, for the brand scroller and the fleet filter. */
export function manufacturers(fleet: Vehicle[]): Manufacturer[] {
  const names = [...new Set(fleet.map(brandOf).filter((b): b is string => !!b))];
  names.sort((a, b) => (BRAND_ORDER.indexOf(a) + 1 || 99) - (BRAND_ORDER.indexOf(b) + 1 || 99) || a.localeCompare(b));
  return names.map((name) => ({
    name, slug: brandSlug(name), logo: BRAND_LOGOS[name] ? `/assets/logos/brands/${BRAND_LOGOS[name][0]}.svg` : null,
    logoHeight: BRAND_LOGOS[name]?.[1] ?? 60, count: fleet.filter((v) => brandOf(v) === name).length,
  }));
}

/* Vehicle types used by the home search and the fleet filter. */
export const VEHICLE_TYPES: { id: Exclude<VehicleBody, "poa">; name: string; tagline: string; image: string }[] = [
  { id: "saloon", name: "Executive Saloons", tagline: "Refined & discreet", image: "/assets/images/classes/saloon.webp" },
  { id: "limo", name: "Ultra-Luxury", tagline: "The grandest arrivals", image: "/assets/images/classes/limo.webp" },
  { id: "suv", name: "Luxury SUVs", tagline: "Space & presence", image: "/assets/images/classes/suv.webp" },
  { id: "van", name: "People Carriers", tagline: "Group travel", image: "/assets/images/classes/van.webp" },
];
export const vehiclesOfType = (fleet: Vehicle[], type: VehicleBody) => fleet.filter((v) => v.body === type);

export const vehImage = (v: Vehicle) => (v.poa ? null : v.image || null);
export const findVehicle = (fleet: Vehicle[], id: string) => fleet.find((v) => v.id === id || v.uuid === id);
