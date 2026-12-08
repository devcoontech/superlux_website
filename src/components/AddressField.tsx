"use client";
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { MapPin, Plane, Check } from "@/components/icons";
import { api } from "@/lib/api";
import type { ApiAirport } from "@/lib/catalogue";
import { usePopover, scrollWithin } from "./Pickers";

export type Point = { lat: number; lng: number };
type Suggestion = { label: string; placeId?: string; lat?: number; lng?: number; secondary?: string };
type Row = { kind: "airport"; a: ApiAirport } | { kind: "place"; s: Suggestion };

/** One search session per field (Google bills typing + the chosen place as one). */
const newSession = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : null);

/**
 * A pick-up or drop-off address the customer must choose from the suggestions: Google Places (or OpenStreetMap)
 * results through our booking API, with our airports first. Choosing one gives the exact point the journey is
 * measured from. If address search is unavailable the customer can type the full address instead (onSearchDown).
 */
export function AddressField({ value, point, onChange, airports, placeholder, className = "", onSearchDown, invalid, floatingNotes }: {
  value: string; point: Point | null; onChange: (text: string, point: Point | null) => void; airports: ApiAirport[];
  placeholder?: string; className?: string; onSearchDown?: (down: boolean) => void; invalid?: boolean;
  /** For a fixed-height box (the home page search): notes float under the box instead of pushing into it. */
  floatingNotes?: boolean;
}) {
  const note = floatingNotes
    ? "absolute left-0 right-0 top-full mt-2 z-20 rounded-md border border-[#e58a86]/40 bg-[#141416] px-3.5 py-2.5 text-[12.5px] leading-snug shadow-lg"
    : "text-[12.5px] mt-1.5";
  const { open, setOpen, close, place, triggerRef, popRef, portal } = usePopover<HTMLInputElement>();
  const [places, setPlaces] = useState<Suggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(-1);
  const [down, setDown] = useState(false);
  /** Set when the chosen address is outside the postcodes we serve (Settings > Google APIs > Service area). */
  const [outside, setOutside] = useState<string | null>(null);
  const session = useRef<string | null>(null);
  const listId = useId();

  const q = value.trim().toLowerCase();
  const airportRows: Row[] = airports
    .filter((a) => !q || point || `${a.name} ${a.code} ${a.address}`.toLowerCase().includes(q) || q.includes(a.code.toLowerCase()))
    .slice(0, q && !point ? 4 : 8).map((a) => ({ kind: "airport", a }));
  const rows: Row[] = point ? [] : [...airportRows, ...places.map((s): Row => ({ kind: "place", s }))];
  const searchDown = down && !point && value.trim().length >= 3;
  // In the compact home-page box the "search unavailable" note sits in the dropdown instead of under the field.
  const show = open && !point && (rows.length > 0 || loading || (!!floatingNotes && searchDown));

  // Suggestions while typing (debounced), from the booking API so the map key stays on the server.
  useEffect(() => {
    if (point || value.trim().length < 3) { setPlaces([]); return; }
    session.current ??= newSession();
    let live = true;
    setLoading(true);
    const t = setTimeout(() => {
      api<{ items: Suggestion[] }>(`/api/public/places?q=${encodeURIComponent(value.trim())}${session.current ? `&session=${session.current}` : ""}`, { cache: "no-store" })
        .then((r) => { if (live) { setPlaces(r.items); setDown(false); onSearchDown?.(false); } })
        .catch(() => { if (live) { setPlaces([]); setDown(true); onSearchDown?.(true); } })
        .finally(() => { if (live) setLoading(false); });
    }, 300);
    return () => { live = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, point]);

  useEffect(() => { setActive(-1); }, [value]);
  useLayoutEffect(() => { if (show) place(); }, [show, rows.length, place]);
  useEffect(() => { if (show && active >= 0) scrollWithin(popRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)); }, [show, active, popRef]);

  const choose = async (r: Row) => {
    close();
    setOutside(null);
    if (r.kind === "airport") { onChange(r.a.address, { lat: r.a.lat, lng: r.a.lng }); return; }
    if (r.s.lat != null && r.s.lng != null) { onChange(r.s.label, { lat: r.s.lat, lng: r.s.lng }); return; }
    try {
      const d = await api<{ label: string; lat: number; lng: number; outsideArea?: string }>(`/api/public/places/details?id=${encodeURIComponent(r.s.placeId!)}${session.current ? `&session=${session.current}` : ""}`, { cache: "no-store" });
      onChange(d.label, { lat: d.lat, lng: d.lng });
      setOutside(d.outsideArea ?? null);
    } catch {
      onChange(r.s.label, null);
    } finally {
      session.current = null; // the next search is a new session
    }
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((i) => Math.min(rows.length - 1, i + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
    else if (e.key === "Enter" && show && active >= 0) { e.preventDefault(); choose(rows[active]); }
    else if (e.key === "Tab" || e.key === "Escape") close();
  };

  return (
    <>
      <div className="relative">
        <input ref={triggerRef} role="combobox" aria-autocomplete="list" aria-expanded={show} aria-controls={show ? listId : undefined}
          aria-activedescendant={show && active >= 0 ? `${listId}-${active}` : undefined} aria-invalid={invalid || (!!outside && !!point) || undefined}
          value={value} placeholder={placeholder} autoComplete="off" className={`${className} ${point ? "pr-11" : ""}`}
          onChange={(e) => { onChange(e.target.value, null); setOutside(null); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={onKey} />
        {point && <Check size={18} aria-label="Address confirmed" className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#3fb27f]" />}
      </div>
      {outside && point && <p role="alert" className={`${note} text-[#e58a86]`}>{outside}</p>}
      {searchDown && !floatingNotes && <p className={`${note} text-[#ecd9b4]`}>Address search isn&apos;t available right now. Please type the full address, including the postcode.</p>}
      {show && portal(
        <ul className="relative py-1.5 max-h-[300px] overflow-y-auto pick-scroll">
          {rows.map((r, i) => {
            const label = r.kind === "airport" ? `${/(RAF|Airport|Aerodrome|Airfield)/i.test(r.a.name) ? r.a.name : `${r.a.name} Airport`} (${r.a.code})` : r.s.label;
            const sub = r.kind === "airport" ? (r.a.kind === "private" ? "Private aviation" : r.a.location ?? "Airport") : r.s.secondary;
            const Icon = r.kind === "airport" ? Plane : MapPin;
            return (
              <li key={`${r.kind}-${label}-${i}`} id={`${listId}-${i}`} data-index={i} role="option" aria-selected={i === active}
                onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setActive(i)} onClick={() => choose(r)}
                className={`flex items-start gap-3 px-4 py-2.5 cursor-pointer transition-colors ${i === active ? "bg-white/[0.06]" : ""}`}>
                <Icon size={16} className="text-gold shrink-0 mt-1" />
                <span className="min-w-0"><span className={`block text-[14.5px] ${i === active ? "text-gold" : "text-white/90"}`}>{label}</span>{sub && <span className="block text-[12px] text-muted-2">{sub}</span>}</span>
              </li>
            );
          })}
          {loading && <li className="px-4 py-2.5 text-[13px] text-muted">Searching addresses…</li>}
          {floatingNotes && searchDown && !loading && (
            <li className="flex items-start gap-3 px-4 py-2.5 text-[13px] leading-snug text-muted-2">
              <MapPin size={16} className="text-gold/70 shrink-0 mt-0.5" />
              <span>Address suggestions aren&apos;t available right now. Type the full address, including the postcode.</span>
            </li>
          )}
        </ul>,
        { id: listId, role: "listbox" },
      )}
    </>
  );
}
