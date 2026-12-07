import { getAirports, type ApiAirport } from "@/lib/catalogue";
import { airportImage } from "@/data/media";

/**
 * An airport as the website's pages show it. The list, codes, content and photos are managed in Dashboard >
 * Airports and loaded from the booking API (refreshed every minute); nothing here is fixed.
 */
export interface Airport {
  id: string; name: string; /** "Heathrow Airport", but "RAF Northolt" as it is. */ fullName: string; code: string; kind: "commercial" | "private"; terminals: string; distance: string; location: string;
  blurb: string; about: string; tip: string; image: string | null;
}

export const toAirport = (a: ApiAirport): Airport => ({
  id: a.slug, name: a.name, fullName: /(RAF|Airport|Aerodrome|Airfield)/i.test(a.name) ? a.name : `${a.name} Airport`, code: a.code, kind: a.kind, terminals: a.terminals ?? "", distance: a.distance ?? "", location: a.location ?? "",
  blurb: a.blurb ?? "", about: a.about ?? "", tip: a.tip ?? "", image: a.imageUrl || airportImage(a.slug),
});

export const loadAirports = async () => (await getAirports()).map(toAirport);
export const getAirport = (list: Airport[], id: string) => list.find((a) => a.id === id);
