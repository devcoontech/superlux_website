"use client";
import { createContext, useContext, type ReactNode } from "react";
import { findVehicle, type Vehicle } from "@/data/fleet";
import type { ApiAirport, ApiExtra, ApiService, PublicConfig, PublicTerms } from "@/lib/catalogue";

/**
 * The catalogue loaded on the server (lib/catalogue.ts) made available to browser components: the booking flow,
 * the vehicle quick view and the navigation. One load per page render, shared by every component.
 */
type Catalogue = { fleet: Vehicle[]; services: ApiService[]; extras: ApiExtra[]; config: PublicConfig | null; airports: ApiAirport[]; terms: PublicTerms | null };
const Ctx = createContext<Catalogue>({ fleet: [], services: [], extras: [], config: null, airports: [], terms: null });

export function FleetProvider({ value, children }: { value: Catalogue; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCatalogue() {
  const c = useContext(Ctx);
  return { ...c, getVehicle: (id: string) => findVehicle(c.fleet, id) };
}
