"use client";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Search, AlertTriangle, CheckCircle } from "@/components/icons";
import { bookingService, type BookingView } from "@/services/bookingService";
import { ApiError } from "@/lib/api";
import { BookingCard } from "./BookingCard";
import { isEmail } from "@/lib/format";

const input = "bg-bg-2 border border-line rounded px-4 py-3 text-[14.5px] focus:border-gold focus:outline-none w-full";

export function LookupForm() {
  const params = useSearchParams();
  const [status, setStatus] = useState<null | "notfound" | "invalid" | "error">(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [booking, setBooking] = useState<BookingView | null>(null);
  const [email, setEmail] = useState("");
  const paid = params.get("paid") === "1";
  const returned = params.get("payment");
  const find = async (ref: string, mail: string) => {
    setLoading(true); setStatus(null); setBooking(null);
    try {
      setBooking(await bookingService.lookup(ref, mail));
      setEmail(mail);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) setStatus("notfound");
      else { setStatus("error"); setError(e instanceof ApiError ? e.message : "Something went wrong. Please try again."); }
    } finally {
      setLoading(false);
    }
  };
  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    const ref = String(f.get("ref") || "").trim(); const mail = String(f.get("email") || "").trim();
    if (!ref || !isEmail(mail)) { setStatus("invalid"); setBooking(null); return; }
    await find(ref, mail);
  };
  return (
    <div>
      {paid && <div className="flex gap-3 p-4 rounded border border-[rgba(63,178,127,.4)] text-[#bfe8d3] text-[13px] mb-7"><CheckCircle size={18} className="shrink-0 mt-0.5" /><div><b>Thank you. We&apos;re confirming your payment.</b> Your booking is confirmed once it shows here as paid, which can take a minute, and you&apos;ll get a receipt by email. Please don&apos;t pay again. Enter your email address below to check.</div></div>}
      {returned === "cancelled" && <div className="flex gap-3 p-4 rounded border border-[#e0a53a]/40 text-[#ecd9b4] text-[13px] mb-7"><AlertTriangle size={18} className="shrink-0 mt-0.5" /><div><b>Payment not completed.</b> Your booking isn&apos;t confirmed until it&apos;s paid. Enter your email address below to pay, or choose another way to pay.</div></div>}
      {returned === "failed" && <div role="alert" className="flex gap-3 p-4 rounded border border-[#d9534f]/40 text-[#ffb3ae] text-[13px] mb-7"><AlertTriangle size={18} className="shrink-0 mt-0.5" /><div><b>The payment didn&apos;t go through.</b> No booking is confirmed without payment. Please try again below, or choose another way to pay.</div></div>}
      <form onSubmit={onSubmit} noValidate>
        <label className="flex flex-col gap-2 mb-4"><span className="text-[12.5px]">Booking reference <span className="text-gold">*</span></span><input name="ref" className={input} placeholder="e.g. SLX-50001" defaultValue={params.get("ref") ?? ""} /></label>
        <label className="flex flex-col gap-2 mb-4"><span className="text-[12.5px]">Email address <span className="text-gold">*</span></span><input name="email" type="email" autoComplete="email" className={input} /></label>
        <button className="btn btn-gold" disabled={loading}><Search size={15} /> {loading ? "Searching…" : "Find My Booking"}</button>
      </form>
      {booking && <BookingCard booking={booking} email={email} className="mt-7" />}
      {status === "notfound" && <div className="flex gap-3 p-4 rounded border border-[#e0a53a]/40 text-[#ecd9b4] text-[13px] mt-7"><AlertTriangle size={18} className="shrink-0 mt-0.5" /><div><b>Booking not found.</b> Please check your reference and the email address you booked with, and try again.</div></div>}
      {status === "invalid" && <div className="flex gap-3 p-4 rounded border border-[#e0a53a]/40 text-[#ecd9b4] text-[13px] mt-7"><AlertTriangle size={18} className="shrink-0 mt-0.5" /><div><b>Invalid details.</b> Please enter your booking reference and a valid email address.</div></div>}
      {status === "error" && <div role="alert" className="flex gap-3 p-4 rounded border border-[#d9534f]/40 text-[#ffb3ae] text-[13px] mt-7"><AlertTriangle size={18} className="shrink-0 mt-0.5" /><div>{error}</div></div>}
    </div>
  );
}
