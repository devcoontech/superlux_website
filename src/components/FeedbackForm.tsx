"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Camera, CheckCircle, StarFill, X } from "@/components/icons";
import { Select } from "./Pickers";
import { useCatalogue } from "./FleetProvider";
import { API_URL } from "@/lib/api";
import { isEmail } from "@/lib/format";

const input = "bg-bg-2 border border-line rounded px-4 py-3 text-[14.5px] focus:border-gold focus:outline-none w-full";
const RATINGS = [
  ["ratingOverall", "Overall experience", true],
  ["ratingChauffeur", "Chauffeur professionalism", false],
  ["ratingVehicle", "Vehicle cleanliness & condition", false],
  ["ratingPunctuality", "Punctuality", false],
  ["ratingBooking", "Booking experience", false],
  ["ratingCommunication", "Communication", false],
  ["ratingValue", "Value for money", false],
] as const;
type RatingKey = (typeof RATINGS)[number][0];
const WORDS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];
const MAX_PHOTO = 6 * 1024 * 1024;

const MESSAGES: Record<string, string> = {
  booking_not_matched: "We couldn't find a booking with that reference and email address. Please check both, or leave the reference blank.",
  duplicate_feedback: "Thank you, we already have your feedback for this journey.",
  comment_required: "We're sorry it wasn't right. Please tell us what went wrong so we can put it right.",
  feedback_disabled: "Online feedback is paused at the moment. Please email or call us instead.",
  file_too_large: "That photo is too large. Please choose one under 6 MB.",
  invalid_image: "Please attach a JPG, PNG or WebP photo.",
};

function Stars({ value, onChange, label, required }: { value: number; onChange: (n: number) => void; label: string; required: boolean }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3.5 border-b border-line last:border-b-0">
      <span className="text-[14.5px]">{label}{required && <span className="text-gold"> *</span>}</span>
      <div className="flex items-center gap-3">
        <div role="radiogroup" aria-label={label} className="flex gap-1" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} star${n > 1 ? "s" : ""}`}
              onMouseEnter={() => setHover(n)} onClick={() => onChange(value === n && !required ? 0 : n)}
              className={`p-0.5 transition-colors ${n <= shown ? "text-gold" : "text-white/20 hover:text-white/40"}`}>
              <StarFill size={22} />
            </button>
          ))}
        </div>
        <span className="text-muted-2 text-[12.5px] w-[70px]">{WORDS[shown]}</span>
      </div>
    </div>
  );
}

export function FeedbackForm() {
  const params = useSearchParams();
  const { fleet } = useCatalogue();
  const linkRef = params.get("ref") ?? "", linkEmail = params.get("email") ?? "", token = params.get("t") ?? "";
  // A star clicked in one of our emails arrives as ?rating=1..5 and pre-selects the overall rating.
  const linkRating = Math.min(5, Math.max(0, Math.trunc(Number(params.get("rating")) || 0)));
  const startedAt = useRef(Date.now());
  const [ctx, setCtx] = useState<{ verified: boolean; name?: string; vehicle?: string | null; vehicleId?: string | null; alreadySubmitted?: boolean } | null>(null);
  const [ratings, setRatings] = useState<Record<RatingKey, number>>({ ratingOverall: linkRating, ratingChauffeur: 0, ratingVehicle: 0, ratingPunctuality: 0, ratingBooking: 0, ratingCommunication: 0, ratingValue: 0 });
  const [name, setName] = useState(""); const [email, setEmail] = useState(linkEmail); const [ref, setRef] = useState(linkRef);
  const [vehicleId, setVehicleId] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<{ name: string; published: boolean } | null>(null);

  // A signed link from one of our emails: confirm the booking and prefill the name and vehicle.
  useEffect(() => {
    if (!linkRef || !linkEmail || !token) return;
    const q = new URLSearchParams({ ref: linkRef, email: linkEmail, t: token });
    fetch(`${API_URL}/api/public/feedback/context?${q}`).then((r) => r.ok ? r.json() : null).then((c) => {
      if (!c) return;
      setCtx(c);
      if (c.verified) { if (c.name) setName(c.name); if (c.vehicleId) setVehicleId(c.vehicleId); }
    }).catch(() => undefined);
  }, [linkRef, linkEmail, token]);

  const verified = !!ctx?.verified;
  const vehicleOptions = [{ value: "", label: "Not sure / prefer not to say" }, ...fleet.filter((v) => v.uuid).map((v) => ({ value: v.uuid as string, label: v.name }))];

  const pickPhoto = (f: File | undefined) => {
    setErr(null);
    if (!f) return setPhoto(null);
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { setErr(MESSAGES.invalid_image); return; }
    if (f.size > MAX_PHOTO) { setErr(MESSAGES.file_too_large); return; }
    setPhoto(f);
  };

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const comments = String(f.get("comments") || "").trim(), chauffeur = String(f.get("chauffeurFeedback") || "").trim();
    if (name.trim().length < 2) return setErr("Please enter your name.");
    if (!isEmail(email.trim())) return setErr("Please enter a valid email address.");
    if (!ratings.ratingOverall) return setErr("Please give your overall experience a star rating.");
    if (ratings.ratingOverall <= 2 && !comments && !chauffeur) return setErr(MESSAGES.comment_required);
    setErr(null); setBusy(true);
    const body = new FormData();
    body.set("name", name.trim()); body.set("email", email.trim());
    if (ref.trim()) body.set("bookingRef", ref.trim());
    if (verified && token) body.set("token", token);
    if (vehicleId) body.set("vehicleId", vehicleId);
    for (const [k] of RATINGS) if (ratings[k]) body.set(k, String(ratings[k]));
    if (chauffeur) body.set("chauffeurFeedback", chauffeur);
    if (comments) body.set("comments", comments);
    body.set("publishConsent", f.get("publishConsent") ? "true" : "false");
    body.set("source", verified ? "email_link" : "website");
    body.set("website", String(f.get("website") || "")); // honeypot: left empty by people
    body.set("startedAt", String(startedAt.current));
    if (photo) body.set("photo", photo, photo.name); // files last, after the fields
    try {
      const res = await fetch(`${API_URL}/api/public/feedback`, { method: "POST", body, headers: { accept: "application/json" } });
      const out = await res.json().catch(() => null);
      if (!res.ok) {
        const code = out?.error?.code as string | undefined;
        if (res.status === 429) setErr("You've sent several submissions in a short time. Please wait a few minutes and try again.");
        else setErr((code && MESSAGES[code]) || out?.error?.details?.[0]?.message || out?.error?.message || "We couldn't send your feedback just now. Please try again.");
        return;
      }
      setDone({ name: name.trim().split(/\s+/)[0], published: !!f.get("publishConsent") });
    } catch {
      setErr("We couldn't reach our system just now. Please try again in a moment.");
    } finally {
      setBusy(false);
    }
  };

  if (done) return (
    <div className="text-center py-10"><div className="w-20 h-20 rounded-full bg-[rgba(63,178,127,.1)] border border-[rgba(63,178,127,.4)] flex items-center justify-center mx-auto mb-6 text-[#3fb27f]"><CheckCircle size={38} /></div>
      <h2 className="h-serif text-2xl mb-2.5">Thank you, {done.name}</h2>
      <p className="text-muted max-w-[460px] mx-auto">Your feedback has reached our team. {done.published ? "If approved, your review may appear on our website with your first name and initial only." : "It will be kept private and used to improve our service."}</p>
      <Link href="/" className="btn btn-gold mt-7">Return Home <ArrowRight size={15} /></Link></div>
  );

  if (ctx?.verified && ctx.alreadySubmitted) return (
    <div className="text-center py-10"><h2 className="h-serif text-2xl mb-2.5">Feedback already received</h2>
      <p className="text-muted max-w-[440px] mx-auto">Thank you, we already have your feedback for booking {linkRef}. If there is anything else, please <Link href="/contact" className="text-gold">contact our team</Link>.</p></div>
  );

  return (
    <form onSubmit={onSubmit} noValidate>
      {verified && <div className="rounded border border-gold/30 bg-gold/5 px-4 py-3 mb-6 text-[14px]">Feedback for booking <span className="text-gold font-semibold">{linkRef}</span>{ctx?.vehicle ? <> · {ctx.vehicle}</> : null}</div>}
      <div className="grid sm:grid-cols-2 gap-4">
        <label className="flex flex-col gap-2 mb-4"><span className="field-label">Full name <span className="text-gold">*</span></span><input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className={input} /></label>
        <label className="flex flex-col gap-2 mb-4"><span className="field-label">Email <span className="text-gold">*</span></span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} readOnly={verified} autoComplete="email" className={`${input} ${verified ? "opacity-70" : ""}`} /></label>
        <label className="flex flex-col gap-2 mb-4"><span className="field-label">Booking reference</span><input value={ref} onChange={(e) => setRef(e.target.value)} readOnly={verified} placeholder="Optional, e.g. SLX-1234" className={`${input} ${verified ? "opacity-70" : ""}`} /></label>
        <label className="flex flex-col gap-2 mb-4"><span className="field-label">Vehicle</span><Select value={vehicleId} onChange={setVehicleId} options={vehicleOptions} ariaLabel="Vehicle" className={input} /></label>
      </div>
      {/* Hidden from people; bots that fill every field are quietly discarded. */}
      <div aria-hidden="true" className="absolute -left-[9999px] w-px h-px overflow-hidden"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>

      <div className="card px-5 py-2 my-4">
        {RATINGS.map(([k, label, req]) => <Stars key={k} label={label} required={req} value={ratings[k]} onChange={(n) => setRatings((r) => ({ ...r, [k]: n }))} />)}
      </div>

      <label className="flex flex-col gap-2 mb-4 mt-6"><span className="field-label">About your chauffeur</span><textarea name="chauffeurFeedback" rows={3} maxLength={2000} className={input} /></label>
      <label className="flex flex-col gap-2 mb-4"><span className="field-label">Your comments</span><textarea name="comments" rows={5} maxLength={5000} placeholder="Tell us about your journey" className={input} /></label>

      <div className="mb-5">
        <span className="field-label block mb-2">Photo (optional)</span>
        {photo
          ? <div className="flex items-center gap-3 text-[14px]"><span className="text-muted truncate max-w-[280px]">{photo.name}</span><button type="button" onClick={() => setPhoto(null)} className="text-muted-2 hover:text-gold" aria-label="Remove photo"><X size={16} /></button></div>
          : <label className="inline-flex items-center gap-2 border border-line rounded px-4 py-2.5 text-[14px] cursor-pointer hover:border-gold/50"><Camera size={16} className="text-gold" /> Add a photo<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => pickPhoto(e.target.files?.[0])} /></label>}
        <p className="text-muted-2 text-[12.5px] mt-1.5">JPG, PNG or WebP, up to 6 MB. Photos are seen by our team only.</p>
      </div>

      <label className="flex items-start gap-3 mb-5"><input type="checkbox" name="publishConsent" className="mt-1" /><span className="text-muted text-sm">You may publish my review on the Superluxe website, showing my first name and initial only. Your email and booking details are never shown.</span></label>
      {err && <p role="alert" className="text-[#d9534f] text-[13px] mb-4">{err}</p>}
      <button className="btn btn-gold disabled:opacity-60" disabled={busy}>{busy ? "Sending…" : "Send Feedback"} <ArrowRight size={15} /></button>
      <p className="text-muted-2 text-[12.5px] mt-4">Read how we handle your data in our <Link href="/privacy" className="text-gold">privacy policy</Link>.</p>
    </form>
  );
}
