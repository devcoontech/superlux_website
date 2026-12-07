import { api } from "./api";
import type { PayOptions } from "@/services/paymentService";
import { POA_VEHICLE, type AvailabilityState, type Vehicle, type VehicleBody } from "@/data/fleet";

/*
 * The fleet, services and extras as staff manage them in the dashboard, loaded on the server for the pages that
 * show them. Responses are cached and refreshed every minute (ISR), so dashboard changes reach the site quickly
 * without every visit calling the API. If the API cannot be reached the pages still render, with an empty fleet.
 */
const REVALIDATE = 60;

type ApiVehicle = {
  id: string; slug: string; make: string; model: string; category: string; body_type: Exclude<VehicleBody, "poa">; seats: number;
  luggage_large: number; luggage_small: number; price_per_hour_pence: number; availability_mode: "instant" | "subject" | "on_request";
  description: string; images: { id: string; url: string; isCover: boolean }[];
};
export type ApiService = {
  id: string; slug: string; title: string; tagline: string | null; icon: string | null; description: string; minHours: number | null;
  pricingBasis: "hourly" | "transfer" | "distance"; allowReturn: boolean;
};
export type ApiExtra = { id: string; name: string; detail: string | null; pricePence: number; pricingType: "fixed" | "per_hour" | "per_unit"; maxQuantity: number };
export type PublicConfig = {
  company: { name: string; supportPhone: string | null; supportEmail: string | null; address: string | null };
  branding?: { wordmarkMain: string; wordmarkAccent: string; tagline: string; logoUrl: string | null };
  /** Category photos uploaded in Dashboard > Settings; null = the standard photo. */
  categoryImages?: Partial<Record<string, string | null>>;
  booking: { timezone: string; openHour: number; closeHour: number; minLeadHours: number; requireApproval: boolean; cancellationFreeHours: number; today: string; slotIntervalMinutes?: number };
  pricing: { includedMiles: number; excessMilePence: number; transferMinHours: number; mileageAllowanceScope?: "booking" | "journey"; showHourlyRates?: boolean };
  waiting?: { graceMinutes: number; blockMinutes: number; blockRateBp: number };
  payment: { mode: "full" | "deposit"; depositPercentBp: number; options?: PayOptions; checkoutHoldMinutes?: number };
};

const AVAIL: Record<ApiVehicle["availability_mode"], AvailabilityState> = { instant: "confirmed", subject: "unconfirmed", on_request: "followup" };
const BRAND_NAMES: Record<string, string> = { mercedes: "Mercedes-Benz", "mercedes-benz": "Mercedes-Benz" };

/** "Mercedes" + "S-Class" reads "Mercedes S-Class"; "Land Rover" + "Range Rover" reads "Range Rover". */
const displayName = (make: string, model: string) => {
  const last = make.trim().split(/\s+/).pop()!.toLowerCase();
  return model.toLowerCase().split(/\s+/).includes(last) ? model : `${make} ${model}`;
};

export const toVehicle = (r: ApiVehicle): Vehicle => ({
  id: r.slug, uuid: r.id, name: displayName(r.make, r.model), cat: r.category, body: r.body_type, pax: r.seats, lgBags: r.luggage_large,
  smBags: r.luggage_small, rate: r.price_per_hour_pence / 100, avail: AVAIL[r.availability_mode] ?? "unconfirmed", desc: r.description,
  image: (r.images.find((i) => i.isCover) ?? r.images[0])?.url ?? null, brand: BRAND_NAMES[r.make.toLowerCase()] ?? r.make,
});

/** The bookable fleet, in the order staff set. */
export async function getFleet(): Promise<Vehicle[]> {
  try {
    const r = await api<{ items: ApiVehicle[] }>("/api/public/vehicles?limit=100&sort=fleet", { next: { revalidate: REVALIDATE } });
    return r.items.map(toVehicle);
  } catch {
    return [];
  }
}

/** The fleet plus the "Other Vehicle" price-on-application option, as the fleet page lists it. */
export const getFleetWithPoa = async () => [...(await getFleet()), POA_VEHICLE];

export async function getServices(): Promise<ApiService[]> {
  try {
    return (await api<{ items: ApiService[] }>("/api/public/event-types", { next: { revalidate: REVALIDATE } })).items;
  } catch {
    return [];
  }
}

export async function getExtras(): Promise<ApiExtra[]> {
  try {
    return (await api<{ items: ApiExtra[] }>("/api/public/addons", { next: { revalidate: REVALIDATE } })).items;
  } catch {
    return [];
  }
}

/** Airports customers can pick, with exact points and the content for the airport pages (Dashboard > Airports). */
export type ApiAirport = {
  id: string; slug: string; name: string; code: string; kind: "commercial" | "private"; address: string; lat: number; lng: number;
  location: string | null; terminals: string | null; distance: string | null; blurb: string | null; about: string | null; tip: string | null; imageUrl: string | null;
};
export async function getAirports(): Promise<ApiAirport[]> {
  try {
    return (await api<{ items: ApiAirport[] }>("/api/public/airports", { next: { revalidate: REVALIDATE } })).items;
  } catch {
    return [];
  }
}
export const findAirport = (list: ApiAirport[], slug: string) => list.find((a) => a.slug === slug);

/** The published Terms & Conditions (figures filled in from the booking system) and the checkbox wording. */
export type PublicTerms = { version: string | null; title: string; body: string | null; publishedAt: string | null; checkbox: string };
export async function getTerms(): Promise<PublicTerms | null> {
  try {
    return await api<PublicTerms>("/api/public/terms", { next: { revalidate: REVALIDATE } });
  } catch {
    return null;
  }
}

export async function getConfig(): Promise<PublicConfig | null> {
  try {
    return await api<PublicConfig>("/api/public/config", { next: { revalidate: REVALIDATE } });
  } catch {
    return null;
  }
}

/** The email address to show customers: the support email set in the dashboard, if any (hidden until it is set). */
export async function contactEmail(): Promise<string | null> {
  return (await getConfig())?.company.supportEmail || null;
}
