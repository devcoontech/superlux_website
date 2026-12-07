"use client";
import Link from "next/link";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { AlertCircle, ArrowRight, ArrowUpDown, Briefcase, Check, CheckCircle, ChevronDown, ChevronLeft, Clock, Gem, Info, Lock, Luggage, MapPin, Minus, Pencil, Phone, Plane, Plus, Presentation, Route, Champagne, Users, X, type IconType } from "@/components/icons";
import { useBooking, type BookingState } from "@/store/booking";
import { VEHICLE_TYPES, type Vehicle } from "@/data/fleet";
import { SERVICES } from "@/data/services";
import { BRAND } from "@/data/brand";
import { bookingService, isHourly, isReturn, stopsText, type Quote } from "@/services/bookingService";
import { enquiryService } from "@/services/enquiryService";
import { analyticsService } from "@/services/analyticsService";
import { EMAIL_REQUIRED } from "@/schemas/booking";
import { gbp, AVAIL_META } from "@/lib/format";
import { ApiError } from "@/lib/api";
import { BookingCalendar } from "./BookingCalendar";
import { DatePicker, TimePicker } from "./Pickers";
import { AddressField } from "./AddressField";
import { VehicleMedia } from "./VehicleArt";
import { useCatalogue } from "./FleetProvider";
import { PaymentOptions } from "./PaymentOptions";
import { ONLINE_OPTIONS, offeredFor } from "@/services/paymentService";
import { useSession } from "@/services/accountService";
import type { PublicConfig } from "@/lib/catalogue";

const STEPS = ["Vehicle", "Journey", "Extras", "Your Details", "Review"];
const LAST = STEPS.length;
const SERVICE_ICONS: Record<string, IconType> = { Plane, Route, Clock, Briefcase, Champagne, Gem, Presentation, "airport-transfers": Plane, "point-to-point": Route, "hourly-hire": Clock, corporate: Briefcase, events: Champagne, weddings: Gem, roadshows: Presentation };

const input = "w-full bg-bg-3 border border-white/15 rounded-lg px-4 h-12 text-[15px] text-white placeholder:text-muted-2 focus:border-gold focus:outline-none";
const textarea = "w-full bg-bg-3 border border-white/15 rounded-lg px-4 py-3 text-[15px] text-white placeholder:text-muted-2 focus:border-gold focus:outline-none";
const selected = (on: boolean) => (on ? "border-gold bg-gold/[0.07]" : "border-white/15 bg-bg-3 hover:border-white/40");

type Errors = Record<string, string>;
const pence = (p: number) => gbp(p / 100);

function journeyErrors(b: BookingState): Errors {
  const e: Errors = {};
  if (!b.service) e.service = "Please choose a service.";
  if (!b.pickup.trim()) e.pickup = "Please enter your pick-up location.";
  else if (!b.pickupPoint && !b.addressSearchDown) e.pickup = "Please choose your pick-up address from the suggestions, so that your chauffeur has the exact location.";
  if (!isHourly(b) && !b.dest.trim()) e.dest = "Please enter your drop-off location.";
  else if (!isHourly(b) && !b.destPoint && !b.addressSearchDown) e.dest = "Please choose your drop-off address from the suggestions.";
  if (!isHourly(b) && !b.addressSearchDown && b.stopList.some((s) => s.text.trim() && !s.point)) e.stops = "Please choose each stop from the suggestions, so that it is included in your route and mileage.";
  if (!b.date || !b.time) e.when = "Please choose a date and pick-up time.";
  if (isReturn(b)) {
    if (!b.returnDate || !b.returnTime) e.ret = "Please choose your return date and time.";
    else if (b.date && `${b.returnDate}T${b.returnTime}` <= `${b.date}T${b.time || "00:00"}`) e.ret = "Your return must be after your pick-up.";
  }
  return e;
}
function stepErrors(b: BookingState): Errors {
  switch (b.step) {
    case 1: return b.vehicle ? {} : { vehicle: "Please choose a vehicle to continue." };
    case 2: return journeyErrors(b);
    case 4: {
      const e: Errors = {};
      if (!b.name.trim()) e.name = "Please enter the lead passenger's name.";
      const emailOk = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.email);
      if (EMAIL_REQUIRED ? !emailOk : b.email && !emailOk) e.email = "Please enter a valid email address.";
      if (!b.phone.trim()) e.phone = "Please enter a mobile number.";
      return e;
    }
    case 5: {
      const e: Errors = {};
      if (!b.consent) e.consent = "Please give your consent so that we can process this booking.";
      if (!b.termsAccepted) e.terms = "Please read and accept our Terms & Conditions to continue.";
      return e;
    }
    default: return {};
  }
}

/** Capacity suits the party (kept separate from availability, which the booking system checks). */
const suitable = (v: Vehicle, pax: number, bags: number) => v.poa || ((v.pax ?? 99) >= pax && ((v.lgBags ?? 0) + (v.smBags ?? 0) >= bags || v.pax == null));
/** Sent as a quote request (no payment): a price-on-application vehicle, one staff confirm by hand, or an on-request time. */
const needsQuote = (b: BookingState, v?: Vehicle) => !v || !!v.poa || v.avail === "quote" || v.avail === "followup" || b.slotState === "manual";
/** An instantly bookable vehicle: secured by paying now online, or confirmed straight away when paying cash on the day. */
const instantBook = (b: BookingState, v: Vehicle | undefined, config: PublicConfig | null) => !needsQuote(b, v) && v?.avail === "confirmed" && !config?.booking.requireApproval;
/** Paid online now: an instantly bookable vehicle, an online option switched on, and the customer didn't choose cash. */
const paysNow = (b: BookingState, v: Vehicle | undefined, config: PublicConfig | null) =>
  instantBook(b, v, config) && b.payMode !== "cash" && ONLINE_OPTIONS.some((k) => config?.payment.options?.[k]);
/** Paying cash on the day: chosen, or the only way to pay that is switched on. */
const paysCash = (b: BookingState, config: PublicConfig | null) => {
  const o = config?.payment.options;
  return b.payMode === "cash" || (!!o?.cash && !ONLINE_OPTIONS.some((k) => o?.[k]));
};
const niceDate = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });

/* ---------- Live price from the booking system ---------- */

type Priced = { quote: Quote | null; error: string | null };
type QuoteState = Priced & { loading: boolean; refresh: () => Promise<Priced> };
const QuoteCtx = createContext<QuoteState>({ quote: null, loading: false, error: null, refresh: async () => ({ quote: null, error: null }) });
const useQuote = () => useContext(QuoteCtx);

/** Re-prices the journey whenever it changes (debounced), once there is enough to price. */
function useLiveQuote(b: BookingState, v?: Vehicle): QuoteState {
  const [state, setState] = useState<Omit<QuoteState, "refresh">>({ quote: null, loading: false, error: null });
  const ready = !!v && !v.poa && Object.keys(journeyErrors(b)).length === 0;
  const key = ready ? JSON.stringify([b.vehicle, b.service, b.journeyType, b.pickup, b.dest, b.pickupPoint, b.destPoint, b.stopList, b.date, b.time, b.returnDate, b.returnTime, b.duration, b.extras, b.pax, b.lgBags, b.smBags]) : "";
  const seq = useRef(0);
  const run = async (): Promise<Priced> => {
    const n = ++seq.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const q = await bookingService.quote(useBooking.getState());
      if (n === seq.current) setState({ quote: q, loading: false, error: null });
      return { quote: q, error: null };
    } catch (e) {
      const error = e instanceof ApiError ? e.message : "We couldn't price this journey just now.";
      if (n === seq.current) setState({ quote: null, loading: false, error });
      return { quote: null, error };
    }
  };
  useEffect(() => {
    if (!key) { seq.current++; setState({ quote: null, loading: false, error: null }); return; }
    const t = setTimeout(run, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { ...state, refresh: run };
}

export function BookingWizard() {
  const b = useBooking();
  const { getVehicle, services } = useCatalogue();
  const params = useSearchParams();
  const [mounted, setMounted] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const live = useLiveQuote(b, getVehicle(b.vehicle));

  // Runs once. The vehicle comes first because pick-up times depend on it, so a link from a car
  // (fleet card, vehicle page, quick view) pre-selects it and opens straight on the journey step.
  useEffect(() => {
    setMounted(true);
    const s = useBooking.getState();
    const vehicle = params.get("vehicle"); const service = params.get("service");
    if (vehicle || service) {
      if (s.reference) s.reset();
      const current = useBooking.getState();
      const patch: Partial<BookingState> = {};
      if (vehicle && getVehicle(vehicle)) Object.assign(patch, { vehicle, slotState: "" });
      const known = services.length ? services.some((x) => x.slug === service) : SERVICES.some((x) => x.id === service);
      if (service) patch.service = known ? service : "point-to-point";
      const merged = { ...current, ...patch };
      patch.step = !merged.vehicle ? 1 : Object.keys(journeyErrors(merged)).length ? 2 : 3;
      current.set(patch);
    } else {
      // A saved session can be from an older flow: never resume past what has been completed.
      const furthest = !s.vehicle ? 1 : Object.keys(journeyErrors(s)).length ? 2 : LAST;
      if (s.step > furthest) s.set({ step: furthest });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const firstRender = useRef(true);
  useEffect(() => {
    if (!mounted) return;
    if (firstRender.current) { firstRender.current = false; return; }
    top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [b.step, b.reference, mounted]);

  if (!mounted) return <p className="text-muted">Loading booking…</p>;
  if (b.reference) return <Confirmation b={b} />;
  return (
    <QuoteCtx.Provider value={live}>
      <div ref={top} className="scroll-mt-28">
        <Stepper b={b} />
        <div className="grid lg:grid-cols-[minmax(0,1fr)_370px] gap-6 lg:gap-8 items-start mt-6 lg:mt-8">
          <div className="lg:hidden"><details className="group card !rounded-lg"><summary className="flex items-center justify-between gap-3 p-4 cursor-pointer list-none [&::-webkit-details-marker]:hidden"><span className="label-caps !tracking-[0.18em]">Your booking</span><span className="inline-flex items-center gap-2 text-gold font-semibold"><SummaryPrice b={b} /><ChevronDown size={16} className="transition-transform group-open:rotate-180" /></span></summary><div className="px-4 pb-4"><SummaryBody b={b} /></div></details></div>
          <Panel key={b.step} b={b} />
          <aside className="hidden lg:block lg:sticky lg:top-[100px]"><div className="card !rounded-lg p-6"><h3 className="h-serif text-2xl mb-4">Your booking</h3><SummaryBody b={b} /></div></aside>
        </div>
      </div>
    </QuoteCtx.Provider>
  );
}

function Stepper({ b }: { b: BookingState }) {
  return (
    <nav aria-label="Booking progress">
      <div className="sm:hidden">
        <div className="flex items-baseline justify-between mb-2"><span className="h-serif text-xl">{STEPS[b.step - 1]}</span><span className="text-muted text-[13px]">Step {b.step} of {LAST}</span></div>
        <div className="h-1 rounded-full bg-white/15 overflow-hidden"><div className="h-full bg-gold transition-all duration-500" style={{ width: `${(b.step / LAST) * 100}%` }} /></div>
      </div>
      <ol className="hidden sm:flex items-center">
        {STEPS.map((label, i) => {
          const n = i + 1; const done = n < b.step; const on = n === b.step;
          const dot = <span className={`w-8 h-8 rounded-full flex items-center justify-center text-[13px] font-bold shrink-0 border-2 transition-colors ${on ? "bg-gold border-gold text-black" : done ? "border-gold text-gold" : "border-white/25 text-white/70"}`}>{done ? <Check size={15} /> : n}</span>;
          const text = <span className={`text-[14px] font-semibold whitespace-nowrap ${on ? "text-white" : done ? "text-white/90" : "text-white/60"}`}>{label}</span>;
          return (
            <li key={label} className={`flex items-center ${n < LAST ? "flex-1" : ""}`} aria-current={on ? "step" : undefined}>
              {done
                ? <button type="button" onClick={() => b.set({ step: n })} className="flex items-center gap-2.5 hover:opacity-80">{dot}{text}</button>
                : <span className="flex items-center gap-2.5">{dot}{text}</span>}
              {n < LAST && <span className={`flex-1 h-px mx-3 lg:mx-4 min-w-3 ${done ? "bg-gold" : "bg-white/20"}`} />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function Panel({ b }: { b: BookingState }) {
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const { getVehicle, services, terms } = useCatalogue();
  const q = useQuote();
  const v = getVehicle(b.vehicle);
  const errors = stepErrors(b);
  const shown = tried ? errors : {};

  const next = async () => {
    if (Object.keys(errors).length) { setTried(true); return; }
    setFailure(null);
    // Leaving the journey step: the booking system checks the times, notice period and route before going on.
    if (b.step === 2 && v && !v.poa) {
      setBusy(true);
      const priced = await q.refresh();
      setBusy(false);
      if (!priced.quote) { setFailure(priced.error ?? "We couldn't check this journey just now. Please try again."); return; }
    }
    if (b.step < LAST) { b.set({ step: b.step + 1 }); return; }
    setBusy(true);
    try {
      if (!v || v.poa) {
        // Price on application: the request goes to the team as a quote enquiry, with the whole journey.
        const service = services.find((s) => s.slug === b.service)?.title ?? SERVICES.find((s) => s.id === b.service)?.name ?? b.service;
        const r = await enquiryService.submit({
          kind: "quote", name: b.name, email: b.email, phone: b.phone, service, vehicleLabel: "Other vehicle (price on application)",
          pickup: b.pickup, dest: isHourly(b) ? undefined : b.dest, date: b.date, time: b.time, pax: b.pax, luggage: b.lgBags + b.smBags,
          notes: [b.special && `Vehicle and requests: ${b.special}`, isReturn(b) && `Return: ${b.returnDate} at ${b.returnTime}`, isHourly(b) && `${b.duration} hours`,
            stopsText(b) && `Stops: ${stopsText(b)}`, b.flight && `Flight ${b.flight} ${b.terminal}`, b.company && `Company: ${b.company}`, b.notes].filter(Boolean).join("\n"),
          consent: true,
        });
        analyticsService.track("quote_submitted");
        b.set({ reference: r.reference, result: null });
      } else {
        const key = b.requestKey || (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
        if (!b.requestKey) b.set({ requestKey: key });
        if (!terms?.version) { setFailure("Our Terms & Conditions are being updated. Please call us to book."); return; }
        const r = await bookingService.create(useBooking.getState(), key, terms.version);
        analyticsService.track("booking_completed");
        b.set({ reference: r.reference, result: r });
        // Instantly bookable vehicles are secured by paying now: off to Stripe or PayPal.
        if (r.payment?.checkoutUrl) { window.location.href = r.payment.checkoutUrl; return; }
      }
    } catch (e) {
      setFailure(e instanceof ApiError
        ? (e.code === "terms_changed" ? "Our Terms & Conditions have just been updated. Please reload this page to read and accept the latest version." : e.message)
        : "Something went wrong sending your request. Please try again, or call us.");
    } finally {
      setBusy(false);
    }
  };
  const quote = needsQuote(b, v);
  const { config } = useCatalogue();
  const payNow = paysNow(b, v, config);
  const cashBook = !quote && paysCash(b, config) && instantBook(b, v, config);
  const label = b.step === LAST ? (busy ? (payNow ? "Opening secure payment…" : "Sending…") : quote ? "Submit Quote Request" : payNow ? "Continue to Secure Payment" : cashBook ? "Confirm Booking" : "Confirm Booking Request") : busy ? "Checking…" : `Continue to ${STEPS[b.step]}`;

  return (
    <div className="min-w-0 rounded-lg border border-line bg-bg-2 p-5 sm:p-7 lg:p-9">
      {b.step === 1 && <StepVehicle b={b} e={shown} />}
      {b.step === 2 && <StepJourney b={b} e={shown} />}
      {b.step === 3 && <StepExtras b={b} />}
      {b.step === 4 && <StepDetails b={b} e={shown} />}
      {b.step === 5 && <StepReview b={b} e={shown} />}
      {tried && Object.keys(errors).length > 0 && <p role="alert" className="flex items-center gap-2 text-[#ff8a85] text-[14px] mt-6"><AlertCircle size={16} className="shrink-0" /> Please check the highlighted details above.</p>}
      {failure && <p role="alert" className="flex items-start gap-2 text-[#ff8a85] text-[14px] mt-6"><AlertCircle size={16} className="shrink-0 mt-0.5" /> {failure}</p>}
      <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-3 mt-7 pt-6 border-t border-line">
        {b.step > 1 ? <button type="button" className="btn btn-ghost" onClick={() => b.set({ step: b.step - 1 })}><ChevronLeft size={15} /> Back</button> : <span className="hidden sm:block" />}
        <button type="button" className="btn btn-gold disabled:opacity-60" disabled={busy} onClick={next}>{label} <ArrowRight size={15} /></button>
      </div>
    </div>
  );
}

function Head({ title, sub }: { title: string; sub: string }) {
  return <div className="mb-7"><h2 className="h-serif text-3xl leading-tight">{title}</h2><p className="text-muted text-[15px] mt-1.5">{sub}</p></div>;
}
function Err({ text }: { text?: string }) {
  return text ? <span role="alert" className="flex items-center gap-1.5 text-[#ff8a85] text-[13px]"><AlertCircle size={14} className="shrink-0" />{text}</span> : null;
}
function Field({ label, req, error, children }: { label: string; req?: boolean; error?: string; children: ReactNode }) {
  return <label className="flex flex-col gap-2 min-w-0"><span className="field-label">{label}{req && <span className="text-gold"> *</span>}</span>{children}<Err text={error} /></label>;
}
function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="mb-7 last:mb-0"><h3 className="field-label mb-3">{title}</h3>{children}</section>;
}

/** The services customers can book, from the booking system (falling back to the site's list if it is unavailable). */
function useServiceList() {
  const { services } = useCatalogue();
  return services.length
    ? services.map((s) => ({ id: s.slug, name: s.title, icon: s.icon, allowReturn: s.allowReturn }))
    : SERVICES.map((s) => ({ id: s.id, name: s.name, icon: s.icon, allowReturn: s.id !== "hourly-hire" }));
}

function StepJourney({ b, e }: { b: BookingState; e: Errors }) {
  const hourly = isHourly(b); const airport = b.service === "airport-transfers";
  const { getVehicle, services, airports } = useCatalogue();
  const list = useServiceList();
  const v = getVehicle(b.vehicle);
  const minHours = services.find((s) => s.slug === "hourly-hire")?.minHours ?? 2;
  const returnable = list.find((s) => s.id === b.service)?.allowReturn ?? !hourly;
  return (
    <>
      <Head title="Where are you going?" sub="Tell us about your journey and when you'd like to travel." />
      {v && (
        <div className="flex items-center gap-4 rounded-lg border border-gold/30 bg-gold/[0.04] p-2.5 pr-4 mb-7">
          <div className="w-[96px] sm:w-[120px] aspect-[4/3] rounded-md overflow-hidden shrink-0"><VehicleMedia v={v} /></div>
          <div className="min-w-0 flex-1">
            <span className="text-[11px] font-bold tracking-[0.16em] uppercase text-gold">Your vehicle</span>
            <p className="h-serif text-[19px] leading-snug text-white truncate">{v.name}</p>
            {!v.poa && <p className="text-muted text-[13px]">{v.pax} seats · {v.lgBags} large · {v.smBags} small bags</p>}
          </div>
          <button type="button" onClick={() => b.set({ step: 1 })} className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-gold hover:underline shrink-0"><Pencil size={13} /> Change</button>
        </div>
      )}
      <Section title="Service">
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5">
          {list.map((s) => { const Icon = SERVICE_ICONS[s.icon ?? ""] || SERVICE_ICONS[s.id] || Route; const on = b.service === s.id;
            return <button key={s.id} type="button" aria-pressed={on} onClick={() => b.set({ service: s.id, ...(s.id === "hourly-hire" && b.duration < minHours ? { duration: minHours } : {}) })} className={`flex items-center gap-2.5 rounded-lg border px-3 py-3 text-left transition-colors ${selected(on)}`}><Icon size={18} className="text-gold shrink-0" /><span className="text-[13.5px] font-semibold leading-tight text-white">{s.name}</span></button>; })}
        </div>
        <div className="mt-2"><Err text={e.service} /></div>
      </Section>

      {!hourly && returnable && (
        <Section title="Trip type">
          <div className="inline-flex rounded-lg border border-white/15 p-1 bg-bg-3">
            {([["one-way", "One way"], ["return", "Return"]] as const).map(([id, name]) => <button key={id} type="button" aria-pressed={b.journeyType === id} onClick={() => b.set({ journeyType: id })} className={`px-5 h-10 rounded-md text-[14px] font-semibold transition-colors ${b.journeyType === id ? "bg-gold text-black" : "text-white hover:text-gold"}`}>{name}</button>)}
          </div>
        </Section>
      )}

      <Section title="Route">
        <div className="space-y-3">
          <Field label="Pick-up address" req error={e.pickup}>
            <AddressField className={input} airports={airports} placeholder="Start typing an address, hotel or airport" value={b.pickup} point={b.pickupPoint} invalid={!!e.pickup}
              onChange={(text, point) => b.set({ pickup: text, pickupPoint: point })} onSearchDown={(d) => b.set({ addressSearchDown: d })} />
            <input className={`${input} mt-2`} placeholder="Building name, flat number or pick-up instructions (optional)" maxLength={300} value={b.pickupDetails} onChange={(x) => b.set({ pickupDetails: x.target.value })} />
          </Field>
          {!hourly && <div className="flex justify-end -my-1"><button type="button" onClick={() => b.set({ pickup: b.dest, dest: b.pickup, pickupPoint: b.destPoint, destPoint: b.pickupPoint, pickupDetails: b.destDetails, destDetails: b.pickupDetails })} className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-white hover:text-gold"><ArrowUpDown size={14} className="text-gold" /> Swap</button></div>}
          {!hourly && (
            <Field label="Drop-off address" req error={e.dest}>
              <AddressField className={input} airports={airports} placeholder="Start typing an address, hotel or airport" value={b.dest} point={b.destPoint} invalid={!!e.dest}
                onChange={(text, point) => b.set({ dest: text, destPoint: point })} onSearchDown={(d) => b.set({ addressSearchDown: d })} />
              <input className={`${input} mt-2`} placeholder="Building name, flat number or drop-off instructions (optional)" maxLength={300} value={b.destDetails} onChange={(x) => b.set({ destDetails: x.target.value })} />
            </Field>
          )}
          {b.stopList.map((s, i) => {
            const put = (patch: Partial<typeof s> | null) => b.set({ stopList: patch ? b.stopList.map((x, j) => (j === i ? { ...x, ...patch } : x)) : b.stopList.filter((_, j) => j !== i) });
            return (
              <Field key={i} label={`Stop ${i + 1}${hourly ? "" : " (added to your route and mileage)"}`} error={i === 0 ? e.stops : undefined}>
                <div className="flex items-start gap-2">
                  <div className="flex-1 min-w-0"><AddressField className={input} airports={airports} placeholder="Start typing the address of the stop" value={s.text} point={s.point} invalid={!!e.stops && !!s.text.trim() && !s.point}
                    onChange={(text, point) => put({ text, point })} onSearchDown={(d) => b.set({ addressSearchDown: d })} /></div>
                  <button type="button" aria-label={`Remove stop ${i + 1}`} onClick={() => put(null)} className="h-12 w-12 shrink-0 flex items-center justify-center rounded-lg border border-white/15 text-white hover:text-gold hover:border-gold"><X size={16} /></button>
                </div>
              </Field>
            );
          })}
          {b.stopList.length < 5 && <button type="button" onClick={() => b.set({ stopList: [...b.stopList, { text: "", point: null }] })} className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-white hover:text-gold"><Plus size={15} className="text-gold" /> Add a stop</button>}
          {hourly && <div><span className="field-label block mb-2">Hours required</span><Counter label="Hours required" value={b.duration} min={minHours} max={24} onChange={(n) => b.set({ duration: n })} /></div>}
          {airport && <div className="grid sm:grid-cols-2 gap-3"><Field label="Flight number"><input className={input} placeholder="e.g. BA117" value={b.flight} onChange={(x) => b.set({ flight: x.target.value })} /></Field><Field label="Terminal"><input className={input} placeholder="e.g. Terminal 5" value={b.terminal} onChange={(x) => b.set({ terminal: x.target.value })} /></Field></div>}
        </div>
      </Section>

      <Section title="Pick-up date and time">
        <BookingCalendar />
        <div className="mt-2"><Err text={e.when} /></div>
      </Section>

      {isReturn(b) && returnable && (
        <Section title="Your return journey">
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Return date" req><DatePicker min={b.date || undefined} className={input} ariaLabel="Return date" value={b.returnDate} onChange={(v) => b.set({ returnDate: v })} /></Field>
            <Field label="Return time" req><TimePicker step={15} className={input} ariaLabel="Return time" value={b.returnTime} onChange={(v) => b.set({ returnTime: v })} /></Field>
          </div>
          <div className="mt-2"><Err text={e.ret} /></div>
        </Section>
      )}
    </>
  );
}

function Counter({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  const btn = "w-11 h-11 flex items-center justify-center text-gold hover:bg-white/5 disabled:opacity-30";
  return (
    <div className="inline-flex items-center rounded-lg border border-white/15 bg-bg-3">
      <button type="button" className={btn} aria-label={`Fewer: ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)}><Minus size={16} /></button>
      <span className="w-9 text-center font-semibold text-white" aria-live="polite">{value}</span>
      <button type="button" className={btn} aria-label={`More: ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}><Plus size={16} /></button>
    </div>
  );
}

function StepVehicle({ b, e }: { b: BookingState; e: Errors }) {
  const { fleet, getVehicle } = useCatalogue();
  const bags = b.lgBags + b.smBags;
  const [type, setType] = useState("all");
  const suitableList = fleet.filter((v) => suitable(v, b.pax, bags));
  const shown = suitableList.filter((v) => type === "all" || v.body === type);
  const hidden = fleet.length - suitableList.length;
  const chosen = getVehicle(b.vehicle);
  const tooSmall = chosen && !suitableList.some((v) => v.id === chosen.id);
  const tab = (on: boolean) => `inline-flex items-center h-10 px-4 rounded-full border text-[13.5px] font-semibold whitespace-nowrap transition-colors ${on ? "bg-gold text-black border-gold" : "border-white/20 text-white hover:border-gold hover:text-gold"}`;
  return (
    <>
      <Head title="Choose your vehicle" sub="Tell us who's travelling, then pick your car. Pick-up times are shown for the car you choose." />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-lg border border-line bg-bg-3 p-4 mb-6">
        {([["pax", "Passengers", 1, Users], ["lgBags", "Large bags", 0, Luggage], ["smBags", "Small bags", 0, Briefcase]] as const).map(([k, name, min, Icon]) => (
          <div key={k} className="flex sm:flex-col items-center sm:items-start justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-[14px] font-semibold text-white"><Icon size={16} className="text-gold" />{name}</span>
            <Counter label={name} value={b[k]} min={min} max={16} onChange={(n) => b.set({ [k]: n } as Partial<BookingState>)} />
          </div>
        ))}
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1 mb-5 -mx-1 px-1" role="group" aria-label="Vehicle type">
        <button type="button" aria-pressed={type === "all"} onClick={() => setType("all")} className={tab(type === "all")}>All vehicles</button>
        {VEHICLE_TYPES.map((t) => <button key={t.id} type="button" aria-pressed={type === t.id} onClick={() => setType(t.id)} className={tab(type === t.id)}>{t.name}</button>)}
      </div>
      {tooSmall && <p className="flex items-start gap-2 text-[#ffd27a] text-[14px] mb-5"><Info size={16} className="shrink-0 mt-0.5" /> The {chosen!.name} may be too small for this party. Please choose another vehicle, or continue and our team will advise.</p>}
      {fleet.length <= 1 && <p className="flex items-start gap-2 text-[#ffd27a] text-[14px] mb-5"><Info size={16} className="shrink-0 mt-0.5" /> We can&apos;t show our fleet right now. Please try again shortly, or <a href={BRAND.phoneHref} className="text-gold">call us</a> to book.</p>}
      <div className="grid sm:grid-cols-2 gap-4" role="group" aria-label="Vehicles">
        {shown.map((v) => {
          const on = b.vehicle === v.id; const am = AVAIL_META[v.avail];
          return (
            <button key={v.id} type="button" aria-pressed={on} onClick={() => b.set({ vehicle: v.id, slotState: "" })} className={`group relative flex flex-col rounded-lg border overflow-hidden text-left transition-colors ${selected(on)}`}>
              <div className="relative aspect-[16/10] overflow-hidden">
                <VehicleMedia v={v} className="transition-transform duration-700 group-hover:scale-[1.04]" />
                <span className={`absolute top-3 right-3 h-8 rounded-full flex items-center gap-1.5 px-3 text-[12px] font-bold uppercase tracking-[0.1em] ${on ? "bg-gold text-black" : "bg-black/60 text-white backdrop-blur-sm"}`}>{on ? <><Check size={14} /> Selected</> : "Select"}</span>
              </div>
              <div className="flex flex-col flex-1 p-4 sm:p-5">
                <span className="text-[11px] font-bold tracking-[0.16em] uppercase text-gold">{v.cat}</span>
                <h4 className="h-serif text-[21px] leading-snug text-white mt-1">{v.name}</h4>
                {!v.poa && (
                  <div className="grid grid-cols-3 border-y border-line my-3.5 divide-x divide-line text-[13px] text-white/90">
                    <span className="flex items-center justify-center gap-1.5 py-2"><Users size={14} className="text-gold" />{v.pax} seats</span>
                    <span className="flex items-center justify-center gap-1.5 py-2"><Luggage size={14} className="text-gold" />{v.lgBags} large</span>
                    <span className="flex items-center justify-center gap-1.5 py-2"><Briefcase size={14} className="text-gold" />{v.smBags} small</span>
                  </div>
                )}
                <div className="mt-auto flex items-end justify-between gap-3 pt-1">
                  <span className={`text-[12.5px] font-semibold ${am.cls}`}>{am.label}</span>
                  <span className="text-right shrink-0">{v.poa ? <b className="h-serif text-xl text-gold">POA</b> : v.rate ? <><span className="block text-[11px] text-muted">From</span><b className="h-serif text-xl text-gold">{gbp(v.rate)}</b><span className="text-[12px] text-muted"> /hr</span></> : null}</span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
      {shown.length === 0 && <p className="text-muted text-[14.5px] text-center py-8">No {VEHICLE_TYPES.find((t) => t.id === type)?.name.toLowerCase()} fit this party. Try another type, or <a href={BRAND.phoneHref} className="text-gold">call us</a> and we&apos;ll help.</p>}
      {hidden > 0 && <p className="flex items-center gap-2 text-muted text-[13.5px] mt-4"><Info size={15} className="text-gold shrink-0" />{hidden} {hidden === 1 ? "vehicle is" : "vehicles are"} hidden because {hidden === 1 ? "it is" : "they are"} too small for {b.pax} {b.pax === 1 ? "passenger" : "passengers"} and {bags} {bags === 1 ? "bag" : "bags"}.</p>}
      <div className="mt-3"><Err text={e.vehicle} /></div>
    </>
  );
}

/** The price lines from the booking system: each journey's hours and mileage, then the extras. */
function PriceRows({ quote }: { quote: Quote }) {
  const two = quote.legs.length > 1;
  const rows: [string, string][] = quote.legs.flatMap((l) => l.lines.map((x): [string, string] => [
    two && !x.key.startsWith("addon:") ? `${l.leg === "return" ? "Return" : "Outbound"}: ${x.label}` : x.label, pence(x.amountPence)]));
  if (quote.discountPence) rows.push(["Discount", `−${pence(quote.discountPence)}`]);
  if (quote.taxPence) rows.push([quote.tax.label || "Tax", pence(quote.taxPence)]);
  return (
    <div className="rounded-lg border border-line bg-bg-3 overflow-hidden">
      {rows.map(([k, val], i) => <div key={`${k}${i}`} className="flex justify-between gap-4 px-5 py-3 border-b border-line text-[14px]"><span className="text-muted">{k}</span><span className="text-white font-medium">{val}</span></div>)}
      <div className="flex justify-between items-baseline gap-4 px-5 py-4"><span className="font-semibold text-white">Estimated total</span><b className="h-serif text-3xl text-gold">{pence(quote.totalPence)}</b></div>
    </div>
  );
}

function priceNote(b: BookingState, q: Quote, scope: "booking" | "journey" = "booking", depositOnline = true) {
  const parts: string[] = [];
  if (isHourly(b)) parts.push(`Based on ${b.duration} hours of hire.`);
  else {
    const miles = q.legs[0]?.routeMiles;
    parts.push(miles != null ? `Based on a route of about ${Math.round(miles)} miles${isReturn(b) ? " each way" : ""}, with ${q.includedMiles} miles included ${!isReturn(b) ? "per booking" : scope === "journey" ? "per journey" : "across both journeys"}.` : "We'll confirm the mileage for your route.");
  }
  if (depositOnline && q.paymentMode === "deposit" && q.depositDuePence < q.totalPence) parts.push(`A deposit of ${pence(q.depositDuePence)} secures the booking once confirmed.`);
  parts.push("Your final price is confirmed by our team.");
  return parts.join(" ");
}

function StepExtras({ b }: { b: BookingState }) {
  const { getVehicle, extras, config } = useCatalogue();
  const q = useQuote();
  const v = getVehicle(b.vehicle);
  const quote = needsQuote(b, v);
  if (!v) return null;
  return (
    <>
      <Head title="Personalise your journey" sub="Add any extras, and check your estimated price." />
      {extras.length > 0 && (
        <Section title="Optional extras">
          <div className="grid sm:grid-cols-2 gap-2.5">
            {extras.map((x) => { const on = b.extras.includes(x.id);
              return <button key={x.id} type="button" aria-pressed={on} onClick={() => b.set({ extras: on ? b.extras.filter((y) => y !== x.id) : [...b.extras, x.id] })} className={`flex items-center gap-3 rounded-lg border p-4 text-left transition-colors ${selected(on)}`}>
                <span className={`w-5 h-5 rounded flex items-center justify-center border shrink-0 ${on ? "bg-gold border-gold text-black" : "border-white/40"}`}>{on && <Check size={13} />}</span>
                <span className="flex-1 text-[14.5px] font-semibold text-white">{x.name}</span>
                <span className="text-gold text-[14px] font-semibold">+{pence(x.pricePence)}</span>
              </button>; })}
          </div>
        </Section>
      )}
      <Section title="Special requests">
        <textarea rows={3} className={textarea} placeholder="Anything else we should know, such as a female chauffeur or accessibility needs" value={b.special} onChange={(x) => b.set({ special: x.target.value })} />
      </Section>
      <Section title="Your price">
        {v.poa
          ? <p className="flex items-start gap-2.5 rounded-lg border border-gold/40 p-4 text-[14.5px] text-white"><Info size={18} className="text-gold shrink-0 mt-0.5" /><span>This vehicle is priced on application. We&apos;ll send you a tailored quotation, and no payment is needed yet.</span></p>
          : q.quote
            ? <>
                {!q.quote.available && <p className="flex items-start gap-2.5 rounded-lg border border-[#e0a53a]/40 p-4 text-[14.5px] text-[#ecd9b4] mb-3"><Info size={18} className="shrink-0 mt-0.5" /><span>{q.quote.legs.find((l) => !l.available)?.unavailableReason ?? "This vehicle is no longer free at that time."} Please choose another time, or send your request and our team will look for an alternative.</span></p>}
                {quote && <p className="flex items-start gap-2.5 rounded-lg border border-gold/40 p-4 text-[14.5px] text-white mb-3"><Info size={18} className="text-gold shrink-0 mt-0.5" /><span>Our team needs to confirm availability for this booking. We&apos;ll confirm your price, and no payment is needed yet.</span></p>}
                <PriceRows quote={q.quote} />
                <p className="text-muted text-[13px] mt-3">{priceNote(b, q.quote, config?.pricing.mileageAllowanceScope, !!config?.payment.options?.deposit)}</p>
              </>
            : q.error
              ? <p role="alert" className="flex items-start gap-2.5 rounded-lg border border-[#ff8a85]/40 p-4 text-[14.5px] text-[#ffb3ae]"><AlertCircle size={18} className="shrink-0 mt-0.5" /><span>{q.error}</span></p>
              : <p className="text-muted text-[14.5px]">{q.loading ? "Working out your price…" : "Complete your journey details to see your price."}</p>}
      </Section>
    </>
  );
}

function StepDetails({ b, e }: { b: BookingState; e: Errors }) {
  // Signed in: start from the account's details (the customer can still change them for another passenger).
  const session = useSession();
  useEffect(() => {
    const c = session?.customer;
    if (!c) return;
    const fill: Partial<BookingState> = {};
    if (!b.name.trim()) fill.name = c.name;
    if (!b.email.trim()) fill.email = c.email;
    if (!b.phone.trim() && c.phone) fill.phone = c.phone;
    if (Object.keys(fill).length) b.set(fill);
  }, [session?.customer.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <Head title="Who's travelling?" sub={session ? `Booking as ${session.customer.email}. This booking will appear in My Account.` : "We'll use these details to confirm your booking."} />
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Lead passenger name" req error={e.name}><input className={input} autoComplete="name" value={b.name} onChange={(x) => b.set({ name: x.target.value })} /></Field>
        <Field label={`Email${EMAIL_REQUIRED ? "" : " (optional)"}`} req={EMAIL_REQUIRED} error={e.email}><input type="email" autoComplete="email" className={input} value={b.email} onChange={(x) => b.set({ email: x.target.value })} /></Field>
        <Field label="Mobile number" req error={e.phone}><input type="tel" autoComplete="tel" className={input} placeholder="+44" value={b.phone} onChange={(x) => b.set({ phone: x.target.value })} /></Field>
        <Field label="Company (optional)"><input className={input} autoComplete="organization" value={b.company} onChange={(x) => b.set({ company: x.target.value })} /></Field>
      </div>
      <div className="mt-4"><Field label="Notes for your chauffeur"><textarea rows={3} className={textarea} value={b.notes} onChange={(x) => b.set({ notes: x.target.value })} /></Field></div>
      <label className="flex items-center gap-2.5 mt-4"><input type="checkbox" checked={b.onBehalf} onChange={(x) => b.set({ onBehalf: x.target.checked })} /><span className="text-white/90 text-[14.5px]">I&apos;m booking on behalf of another passenger</span></label>
    </>
  );
}

function ReviewBlock({ title, step, b, children }: { title: string; step: number; b: BookingState; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-line bg-bg-3 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3 mb-2"><h3 className="field-label">{title}</h3><button type="button" onClick={() => b.set({ step })} className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-gold hover:underline"><Pencil size={13} /> Edit</button></div>
      <div className="text-[14.5px] text-white/95 space-y-1 break-words">{children}</div>
    </div>
  );
}

/** The waiting time and mileage policies, with the figures from the booking system, shown before the customer confirms. */
function Policies() {
  const { config } = useCatalogue();
  const w = config?.waiting; const p = config?.pricing;
  if (!w || !p) return null;
  const pct = `${w.blockRateBp / 100}%`;
  return (
    <div className="rounded-lg border border-line bg-bg-3 p-4 sm:p-5 mb-6 text-[14px] text-white/90 space-y-2">
      <h3 className="field-label mb-1">Good to know before you book</h3>
      <p className="flex items-start gap-2"><Clock size={15} className="text-gold shrink-0 mt-0.5" /><span><b className="text-white">Waiting time:</b> {w.graceMinutes} minutes of complimentary waiting from your pick-up time. After that, {pct} of the vehicle&apos;s hourly rate for every {w.blockMinutes} minutes or part of {w.blockMinutes} minutes, which may be added after your journey.</span></p>
      <p className="flex items-start gap-2"><Route size={15} className="text-gold shrink-0 mt-0.5" /><span><b className="text-white">Mileage:</b> up to {p.includedMiles} miles {p.mileageAllowanceScope === "journey" ? "per journey" : "per booking"} included, then {gbp(p.excessMilePence / 100)} per mile. Extra stops or route changes on the day may add mileage.</span></p>
    </div>
  );
}

function StepReview({ b, e }: { b: BookingState; e: Errors }) {
  const { getVehicle, extras: allExtras, terms } = useCatalogue();
  const v = getVehicle(b.vehicle);
  const quote = needsQuote(b, v);
  const service = useServiceList().find((s) => s.id === b.service)?.name;
  const extras = b.extras.map((id) => allExtras.find((x) => x.id === id)?.name).filter(Boolean).join(", ");
  return (
    <>
      <Head title="Review your booking" sub="Check everything looks right, then send us your request." />
      <div className="space-y-3 mb-7">
        <ReviewBlock title="Vehicle and passengers" step={1} b={b}>
          <p className="font-semibold">{v?.name}</p>
          <p>{b.pax} {b.pax === 1 ? "passenger" : "passengers"} · {b.lgBags} large · {b.smBags} small bags</p>
        </ReviewBlock>
        <ReviewBlock title="Journey" step={2} b={b}>
          <p className="font-semibold">{service}</p>
          <p>{b.pickup}{b.pickupDetails && <span className="text-muted"> ({b.pickupDetails})</span>}{!isHourly(b) && <> → {b.dest}{b.destDetails && <span className="text-muted"> ({b.destDetails})</span>}</>}</p>
          {stopsText(b) && <p className="text-muted">Stops: {stopsText(b)}</p>}
          <p>{niceDate(b.date)} at {b.time}{isHourly(b) && ` · ${b.duration} hours`}</p>
          {isReturn(b) && <p>Return: {niceDate(b.returnDate)} at {b.returnTime}</p>}
          {b.flight && <p className="text-muted">Flight {b.flight}{b.terminal && ` · ${b.terminal}`}</p>}
        </ReviewBlock>
        {(extras || b.special) && <ReviewBlock title="Extras and requests" step={3} b={b}>{extras && <p>{extras}</p>}{b.special && <p className="text-muted">{b.special}</p>}</ReviewBlock>}
        <ReviewBlock title="Your details" step={4} b={b}>
          <p className="font-semibold">{b.name}</p><p>{b.email} · {b.phone}</p>{b.company && <p>{b.company}</p>}
          {b.onBehalf && <p className="text-muted">Booking on behalf of another passenger</p>}
        </ReviewBlock>
      </div>
      {!quote && <StepPayment b={b} e={e} />}
      {quote && <p className="flex items-start gap-2.5 rounded-lg border border-gold/40 p-4 text-[14.5px] text-white mb-7"><Info size={18} className="text-gold shrink-0 mt-0.5" /> We&apos;ll send this as a quote request, and no payment is needed yet.</p>}
      {!quote && <Policies />}
      <label className="flex items-start gap-2.5"><input type="checkbox" className="mt-1" checked={b.consent} onChange={(x) => b.set({ consent: x.target.checked })} /><span className="text-white/90 text-[14.5px]">I consent to my data being processed for this booking, per the <Link href="/privacy" className="text-gold">privacy policy</Link>. <span className="text-gold">*</span></span></label>
      <div className="mt-2"><Err text={e.consent} /></div>
      {!quote && (
        <>
          <label className="flex items-start gap-2.5 mt-4"><input type="checkbox" className="mt-1" checked={b.termsAccepted} onChange={(x) => b.set({ termsAccepted: x.target.checked })} />
            <span className="text-white/90 text-[14.5px]">{terms?.checkbox ?? "I confirm that I have read and agree to the Terms & Conditions."} <Link href="/terms" target="_blank" className="text-gold underline">Read the Terms &amp; Conditions</Link>. <span className="text-gold">*</span></span></label>
          <div className="mt-2"><Err text={e.terms} /></div>
        </>
      )}
    </>
  );
}

/** Payment: card deposit or full amount, or financing with Klarna / PayPal. No booking is confirmed until paid. */
function StepPayment({ b, e }: { b: BookingState; e: Errors }) {
  const { getVehicle, config } = useCatalogue();
  const q = useQuote();
  const v = getVehicle(b.vehicle);
  const now = paysNow(b, v, config);
  const total = q.quote?.totalPence ?? 0;
  const options = q.quote ? offeredFor(config?.payment.options, total, q.quote.depositDuePence) : [];
  // Keep the choice on an option that is actually offered (the first one, unless the customer picked another).
  useEffect(() => {
    if (options.length && !options.some((o) => o.option === b.payMode)) b.set({ payMode: options[0].option });
  }, [options.map((o) => o.option).join(), b.payMode]); // eslint-disable-line react-hooks/exhaustive-deps
  const hold = config?.payment.checkoutHoldMinutes ?? 30;
  const instant = instantBook(b, v, config);
  if (!options.length) {
    return <p className="flex items-start gap-2.5 rounded-lg border border-gold/40 p-4 text-[14.5px] text-white mb-7"><Info size={18} className="text-gold shrink-0 mt-0.5" /> No payment is taken now. Our team will confirm your journey and let you know how to pay.</p>;
  }
  return (
    <Section title={now || b.payMode === "cash" ? "How would you like to pay?" : "How would you like to pay once confirmed?"}>
      <PaymentOptions options={options} value={b.payMode} onChange={(o) => b.set({ payMode: o })} totalPence={total} />
      <div className="mt-2"><Err text={e.payMode} /></div>
      <p className="text-muted text-[13.5px] mt-3 flex items-start gap-2"><Lock size={14} className="text-gold shrink-0 mt-0.5" />
        {b.payMode === "cash"
          ? (instant
            ? `No payment is taken now. Your booking is confirmed as soon as you book, and you pay ${pence(total)} in cash to your chauffeur on the day.`
            : `No payment is taken now. Our team confirms this vehicle first, then you pay ${pence(total)} in cash to your chauffeur on the day.`)
          : now
          ? `You'll pay on a secure ${b.payMode === "paypal" ? "PayPal" : "Stripe"} page. We hold your vehicle for ${hold} minutes while you pay, and your booking is confirmed as soon as payment is received.`
          : "This vehicle is confirmed by our team first. We'll then email you a secure payment link, and your booking is confirmed once payment is received."}
      </p>
    </Section>
  );
}

function SummaryPrice({ b }: { b: BookingState }) {
  const { getVehicle } = useCatalogue();
  const q = useQuote();
  const v = getVehicle(b.vehicle);
  if (!v) return <span>Choose a vehicle</span>;
  if (v.poa) return <span>Quote</span>;
  if (q.quote) return <span>{pence(q.quote.totalPence)}</span>;
  return <span>{v.rate ? `From ${gbp(v.rate)}/hr` : "Priced per journey"}</span>;
}

function SummaryBody({ b }: { b: BookingState }) {
  const { getVehicle } = useCatalogue();
  const q = useQuote();
  const v = getVehicle(b.vehicle);
  const service = useServiceList().find((s) => s.id === b.service)?.name;
  const poa = !!v?.poa;
  return (
    <>
      {v && <div className="aspect-[16/9] rounded-lg overflow-hidden mb-4"><VehicleMedia v={v} /></div>}
      {v && <p className="h-serif text-xl text-white mb-3">{v.name}</p>}
      {service && <p className="text-gold-soft text-[14px] mb-3">{service}</p>}
      {(b.pickup || b.dest) && (
        <ul className="relative space-y-3 mb-4 text-[14px] text-white">
          {b.pickup && <li className="flex items-start gap-2.5 min-w-0"><MapPin size={15} className="text-gold shrink-0 mt-0.5" /><span className="break-words min-w-0">{b.pickup}</span></li>}
          {b.dest && !isHourly(b) && <li className="flex items-start gap-2.5 min-w-0"><MapPin size={15} className="text-gold shrink-0 mt-0.5" /><span className="break-words min-w-0">{b.dest}</span></li>}
        </ul>
      )}
      {b.date && <p className="text-[14px] text-white/95 mb-1">{niceDate(b.date)}{b.time && ` at ${b.time}`}</p>}
      {isReturn(b) && b.returnDate && <p className="text-[14px] text-white/95 mb-1">Return: {niceDate(b.returnDate)}{b.returnTime && ` at ${b.returnTime}`}</p>}
      {isHourly(b) && <p className="text-[14px] text-white/95 mb-1">{b.duration} hours</p>}
      {v && <p className="text-muted text-[14px]">{b.pax} {b.pax === 1 ? "passenger" : "passengers"}</p>}
      {!v && !b.pickup && !service && <p className="text-muted text-[14px]">Your journey details will appear here as you go.</p>}
      <div className="flex justify-between items-baseline mt-4 pt-4 border-t border-gold/30">
        <span className="text-[14px] text-muted">{poa ? "Pricing" : q.quote ? "Estimated total" : v?.rate ? "Guide rate" : "Price"}</span>
        <span className="h-serif text-3xl text-gold">{!v ? "—" : poa ? "Quote" : q.quote ? pence(q.quote.totalPence) : q.loading ? "…" : v.rate ? `${gbp(v.rate)}/hr` : "On your journey"}</span>
      </div>
      {v && !poa && <p className="text-muted-2 text-[12.5px] mt-2">{q.quote ? "Your final price is confirmed by our team." : "Add your journey to see your price."}</p>}
      <a href={BRAND.phoneHref} className="flex items-center gap-2 mt-4 pt-4 border-t border-line text-[14px] text-white hover:text-gold"><Phone size={15} className="text-gold" /> Need help? {BRAND.phone}</a>
    </>
  );
}

function Confirmation({ b }: { b: BookingState }) {
  const { getVehicle, terms } = useCatalogue();
  const services = useServiceList();
  const v = getVehicle(b.vehicle);
  const r = b.result;
  const enquiry = !r;
  const quote = enquiry || !!r.onRequest || b.slotState === "manual";
  // A booking that had to be paid now but wasn't (the payment page couldn't open, or the customer came back).
  const held = !!r?.payment?.required && r.money.paidPence === 0 && r.status === "awaiting_payment";
  // Cash on the day: confirmed at once for an instantly bookable vehicle, otherwise once the team has checked it.
  const cash = r?.paymentMethod === "cash";
  const confirmed = !!r && ["confirmed", "driver_assigned"].includes(r.status);
  const service = r?.service?.title || services.find((s) => s.id === b.service)?.name || "—";

  const legs = r?.legs ?? [];
  const at = (iso: string) => new Date(iso).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
  const rows: [string, string][] = [
    ["Service", service], ["Vehicle", r?.vehicle?.name || v?.name || "—"],
    ...(legs.length
      ? legs.flatMap((l): [string, string][] => [[legs.length > 1 ? (l.leg === "return" ? "Return pick-up" : "Outbound pick-up") : "Date and time", at(l.startAt)], ...(legs.length > 1 ? [] : [["Pick-up", l.pickup ?? ""] as [string, string], ...(l.dropoff ? [["Drop-off", l.dropoff] as [string, string]] : [])])])
      : [["Date and time", `${niceDate(b.date)} at ${b.time}`] as [string, string], ["Pick-up", b.pickup] as [string, string], ...(!isHourly(b) ? [["Drop-off", b.dest] as [string, string]] : [])]),
    ...(legs.length > 1 ? [["Route", `${legs[0].pickup} ⇄ ${legs[0].dropoff}`] as [string, string]] : []),
    ["Lead passenger", b.name],
    ...(r && terms?.version ? [["Terms accepted", `Version ${terms.version}`] as [string, string]] : []),
    ...(r ? [["Estimated total", pence(r.money.totalPence)] as [string, string]] : []),
    ["Payment", cash ? `Cash on the day (${pence(r!.money.balancePence)} to pay)` : r?.payment?.required ? (r.money.paidPence > 0 ? "Received" : "Not yet paid") : "No payment taken yet"],
  ];
  return (
    <div className="max-w-[720px] mx-auto text-center rounded-lg border border-line bg-bg-2 p-6 sm:p-10" role="status">
      <CheckCircle size={52} className="text-gold mx-auto mb-5" />
      <h2 className="h-serif text-3xl md:text-4xl mb-3">{enquiry || (quote && !r) ? "Quote request received" : held ? "Your vehicle is held" : confirmed ? "Booking confirmed" : "Booking request received"}</h2>
      <p className="text-muted text-[16px] max-w-[520px] mx-auto">{enquiry ? "Thank you. Our team will prepare your tailored quotation and be in touch shortly."
        : cash && confirmed ? `Thank you. Your journey is booked. Please pay ${pence(r!.money.balancePence)} in cash to your chauffeur on the day. Keep your reference to manage your booking.`
        : cash ? "Thank you. Our team will check availability and confirm your journey. Payment is by cash to your chauffeur on the day."
        : quote ? "Thank you. Our team will prepare your tailored quotation and be in touch shortly."
        : held ? `Complete your payment within ${r?.holdMinutes ?? 30} minutes to confirm this booking. ${r?.payment?.error ?? ""}`
        : "Thank you. Our team will confirm your journey and email you a secure payment link. Your booking is confirmed once payment is received."}</p>
      {held && <Link href={`/lookup?ref=${encodeURIComponent(b.reference)}`} className="btn btn-gold mt-6">Complete Payment</Link>}
      <p className="label-caps mt-7 mb-1 !tracking-[0.2em]">Your reference</p>
      <p className="h-serif text-3xl text-gold tracking-wider">{b.reference}</p>
      <dl className="text-left rounded-lg border border-line bg-bg-3 mt-7 px-5">
        {rows.map(([k, val]) => <div key={k} className="flex justify-between gap-4 py-3 border-b border-line last:border-b-0 text-[14px]"><dt className="text-muted shrink-0">{k}</dt><dd className="text-white text-right break-words min-w-0">{val}</dd></div>)}
      </dl>
      {!enquiry && <p className="text-muted text-[13.5px] mt-4">You can check this booking at any time under <Link href={`/lookup?ref=${encodeURIComponent(b.reference)}`} className="text-gold">Manage Booking</Link>, with your reference and email address.</p>}
      <div className="mt-7 flex gap-3 justify-center flex-wrap">
        <Link href="/" className="btn btn-gold">Return Home</Link>
        <button type="button" className="btn btn-outline" onClick={() => b.reset()}>Start a New Booking</button>
      </div>
    </div>
  );
}
