"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api } from "@/lib/api";
import { findVehicle, type Vehicle } from "@/data/fleet";
import type { ApiAirport, ApiExtra, ApiService, PublicConfig, PublicTerms } from "@/lib/catalogue";

/**
 * The catalogue loaded on the server (lib/catalogue.ts) made available to browser components: the booking flow,
 * the vehicle quick view and the navigation. One load per page render, shared by every component.
 */
type Catalogue = { fleet: Vehicle[]; services: ApiService[]; extras: ApiExtra[]; config: PublicConfig | null; airports: ApiAirport[]; terms: PublicTerms | null };
const Ctx = createContext<Catalogue>({ fleet: [], services: [], extras: [], config: null, airports: [], terms: null });

// The server copy of the settings can be up to a minute old (it is cached). Fetched fresh once per visit in the
// browser, so a change in the dashboard (payment options, approval) shows straight away.
let fresh: Promise<PublicConfig | null> | null = null;
const freshConfig = () => (fresh ??= api<PublicConfig>("/api/public/config", { cache: "no-store" }).catch(() => null));

export function FleetProvider({ value, children }: { value: Catalogue; children: ReactNode }) {
  const [config, setConfig] = useState(value.config);
  useEffect(() => {
    let live = true;
    freshConfig().then((c) => { if (live && c) setConfig(c); });
    return () => { live = false; };
  }, []);
  return <Ctx.Provider value={config === value.config ? value : { ...value, config }}>{children}</Ctx.Provider>;
}

export function useCatalogue() {
  const c = useContext(Ctx);
  return { ...c, getVehicle: (id: string) => findVehicle(c.fleet, id) };
}
