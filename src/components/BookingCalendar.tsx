"use client";
import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle, ArrowRight } from "@/components/icons";
import { useBooking } from "@/store/booking";
import { slotService, fmtDate, type Slot } from "@/services/slotService";
import { enquiryService } from "@/services/enquiryService";
import { isHourly } from "@/services/bookingService";
import { ApiError } from "@/lib/api";
import { DatePicker, Select, TimePicker } from "./Pickers";
import { businessPhone, firstOnlineDate } from "@/lib/business";
import { useCatalogue } from "./FleetProvider";
import { isEmail } from "@/lib/format";

const picker = "w-full bg-bg-3 border border-white/15 rounded-lg px-4 h-12 text-[15px] text-white";
const input = "bg-bg-3 border border-white/15 rounded px-4 py-3 text-[14.5px] focus:border-gold focus:outline-none w-full";

/** The vehicle's diary for the chosen day, from the booking system. Re-checked when the car, day or length changes. */
function useDaySlots(vehicle: string, date: string, hours: number, poa: boolean, step: number, open: number, close: number) {
  const [state, setState] = useState<{ slots: Slot[] | null; error: string | null; loading: boolean }>({ slots: null, error: null, loading: false });
  useEffect(() => {
    if (!date) { setState({ slots: null, error: null, loading: false }); return; }
    // A price-on-application request has no vehicle diary yet: every time is a request.
    if (poa || !vehicle) {
      const times: Slot[] = [];
      for (let m = open * 60; m < close * 60; m += step) times.push({ time: `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`, state: "manual" });
      setState({ slots: times, error: null, loading: false });
      return;
    }
    let live = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    slotService.daySlots(vehicle, date, hours)
      .then((slots) => { if (live) setState({ slots, error: null, loading: false }); })
      .catch((e) => { if (live) setState({ slots: null, error: e instanceof ApiError ? e.message : "We couldn't load times just now.", loading: false }); });
    return () => { live = false; };
  }, [vehicle, date, hours, poa, step, open, close]);
  return state;
}

export function BookingCalendar() {
  const b = useBooking();
  const { getVehicle, config } = useCatalogue();
  const vehicle = getVehicle(b.vehicle);
  const hours = isHourly(b) ? Number(b.duration) || 2 : config?.pricing.transferMinHours ?? 3;
  // Pick-up times every 15 minutes (Dashboard > Settings > Booking rules), each checked against the vehicle's diary.
  const day = useDaySlots(b.vehicle, b.date, hours, !!vehicle?.poa, config?.booking.slotIntervalMinutes ?? 15, config?.booking.openHour ?? 7, config?.booking.closeHour ?? 22);
  // A time picked for one car (or length) may be taken for another: drop it, or update whether it needs confirming.
  useEffect(() => {
    if (!day.slots || !b.time) return;
    const st = day.slots.find((s) => s.time === b.time)?.state;
    if (!st || st === "booked" || st === "unavailable") b.set({ time: "", slotState: "" });
    else if (st !== b.slotState) b.set({ slotState: st });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day.slots]);
  const [enquiry, setEnquiry] = useState(false);
  const open = (day.slots ?? []).filter((s) => s.state === "available" || s.state === "manual");
  const { phone, href } = businessPhone(config);

  if (enquiry) return <SlotEnquiry info={{ date: b.date, time: b.time }} onBack={() => setEnquiry(false)} />;

  return (
    <>
      <div className="grid sm:grid-cols-2 gap-3">
        <div className="flex flex-col gap-2 min-w-0">
          <span className="field-label">Date <span className="text-gold">*</span></span>
          <DatePicker className={picker} ariaLabel="Pick-up date" min={firstOnlineDate(config?.booking.timezone)} value={b.date} onChange={(v) => b.set({ date: v, time: "", slotState: "" })} />
        </div>
        <div className="flex flex-col gap-2 min-w-0">
          <span className="field-label">Time <span className="text-gold">*</span></span>
          <Select className={picker} ariaLabel="Pick-up time" value={b.time}
            placeholder={!b.date ? "Choose a date first" : day.loading && !day.slots ? "Checking availability…" : open.length ? "Select time" : "No times free"}
            options={open.map((s) => ({ value: s.time, label: s.state === "manual" ? `${s.time} (on request)` : s.time }))}
            onChange={(t) => b.set({ time: t, slotState: open.find((s) => s.time === t)?.state ?? "" })} />
        </div>
      </div>
      {day.error && <p role="alert" className="text-[#ff8a85] text-[13.5px] mt-2">{day.error}</p>}
      <p className="text-muted text-[13px] mt-3">
        Booking for today? Call <a href={href} className="text-gold font-semibold">{phone}</a> (subject to availability).
        {b.date && <> Time not listed? <button type="button" onClick={() => setEnquiry(true)} className="text-gold font-semibold underline">Ask us</button>.</>}
      </p>
      {b.slotState === "manual" && <div className="flex gap-3 p-4 rounded border border-[#e0a53a]/40 text-[#ecd9b4] text-[13px] mt-3"><AlertTriangle size={18} className="shrink-0 mt-0.5" /><div>This time needs manual confirmation. You can continue, but it will be submitted as a request and no payment is taken until our team confirms.</div></div>}
    </>
  );
}

function SlotEnquiry({ info, onBack }: { info: { date: string; time: string }; onBack: () => void }) {
  const b = useBooking();
  const { getVehicle, services } = useCatalogue();
  const v = getVehicle(b.vehicle);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | false>(false);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ name: b.name, email: b.email, phone: b.phone, date: info.date, time: info.time, pickup: b.pickup, dest: b.dest, msg: "" });
  const up = (k: string, val: string) => setF((s) => ({ ...s, [k]: val }));
  if (done) return (
    <div className="text-center py-3">
      <div className="w-20 h-20 rounded-full bg-[rgba(63,178,127,.1)] border border-[rgba(63,178,127,.4)] flex items-center justify-center mx-auto mb-5 text-[#3fb27f]"><CheckCircle size={38} /></div>
      <h3 className="h-serif text-xl mb-2">Enquiry received</h3>
      <p className="text-muted max-w-[460px] mx-auto">Thank you, {f.name}. Our team will contact you to arrange your preferred time.</p>
      <button type="button" onClick={onBack} className="btn btn-outline mt-5">Choose another time</button>
    </div>
  );
  const submit = async () => {
    const emailOk = isEmail(f.email);
    if (!f.name || !emailOk || !f.phone || !f.date || !f.time) { setErr("Please complete name, a valid email, phone, date and time."); return; }
    setErr(false); setBusy(true);
    try {
      await enquiryService.submit({
        kind: "slot", name: f.name, email: f.email, phone: f.phone, vehicle: v && !v.poa ? v.id : null, vehicleLabel: v?.name ?? null,
        service: services.find((s) => s.slug === b.service)?.title ?? (b.service || undefined), date: f.date, time: f.time, pickup: f.pickup, dest: f.dest,
        pax: b.pax, luggage: b.lgBags + b.smBags, notes: f.msg, consent: true,
      });
      setDone(true);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "We couldn't send your enquiry just now. Please try again, or call us.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      <div className="flex gap-3 p-4 rounded border border-[#e0a53a]/40 text-[#ecd9b4] text-[13px] mb-5"><AlertTriangle size={18} className="shrink-0 mt-0.5" /><div><b>Need another time?</b> Send us your details and our team will contact you to arrange it.</div></div>
      <div className="grid sm:grid-cols-2 gap-4">
        <label className="flex flex-col gap-2"><span className="field-label">Full name <span className="text-gold">*</span></span><input className={input} value={f.name} onChange={(e) => up("name", e.target.value)} /></label>
        <label className="flex flex-col gap-2"><span className="field-label">Email <span className="text-gold">*</span></span><input type="email" className={input} value={f.email} onChange={(e) => up("email", e.target.value)} /></label>
        <label className="flex flex-col gap-2"><span className="field-label">Phone (with country code) <span className="text-gold">*</span></span><input className={input} value={f.phone} onChange={(e) => up("phone", e.target.value)} placeholder="+44..." /></label>
        <label className="flex flex-col gap-2"><span className="field-label">Selected vehicle</span><input className={input} value={v ? v.name : "To be advised"} readOnly /></label>
        <label className="flex flex-col gap-2"><span className="field-label">Requested date <span className="text-gold">*</span></span><DatePicker className={input} ariaLabel="Requested date" min={fmtDate(new Date())} value={f.date} onChange={(v) => up("date", v)} /></label>
        <label className="flex flex-col gap-2"><span className="field-label">Requested pickup time <span className="text-gold">*</span></span><TimePicker step={15} className={input} ariaLabel="Requested pickup time" value={f.time} onChange={(v) => up("time", v)} /></label>
        <label className="flex flex-col gap-2"><span className="field-label">Pickup address</span><input className={input} value={f.pickup} onChange={(e) => up("pickup", e.target.value)} /></label>
        <label className="flex flex-col gap-2"><span className="field-label">Drop-off address</span><input className={input} value={f.dest} onChange={(e) => up("dest", e.target.value)} /></label>
      </div>
      <label className="flex flex-col gap-2 mt-4"><span className="field-label">Additional requirements / message</span><textarea rows={3} className={input} value={f.msg} onChange={(e) => up("msg", e.target.value)} /></label>
      {err && <p role="alert" className="text-[#d9534f] text-[13px] mt-3">{err}</p>}
      <p className="text-muted text-[12.5px] mt-3">By sending this enquiry you agree to us using these details to reply to you, per our privacy policy.</p>
      <div className="flex gap-3 flex-wrap mt-4">
        <button type="button" onClick={submit} disabled={busy} className="btn btn-gold disabled:opacity-60">{busy ? "Sending…" : "Submit Enquiry"} <ArrowRight size={15} /></button>

        <button type="button" onClick={onBack} className="btn btn-ghost">Back to calendar</button>
      </div>
    </div>
  );
}
