"use client";
import { useEffect, useState } from "react";
import { Check, Info, MapPin, Calendar, Users } from "@/components/icons";
import { bookingService, type BookingView } from "@/services/bookingService";
import { ApiError } from "@/lib/api";
import { pence } from "@/lib/format";
import { BRAND } from "@/data/brand";
import { PaymentOptions } from "./PaymentOptions";
import type { PayOption } from "@/services/paymentService";

/** What each booking status means to the customer. */
export const STATUS: Record<string, { label: string; cls: string; text: string }> = {
  pending: { label: "Request received", cls: "text-[#e0a53a]", text: "Our team is checking your journey. We'll email you to confirm it, with a secure payment link. Your booking is confirmed once payment is received." },
  awaiting_payment: { label: "Payment needed", cls: "text-[#e0a53a]", text: "Your vehicle is held for you. Pay securely below to confirm your booking." },
  payment_failed: { label: "Payment failed", cls: "text-[#d9534f]", text: "Your last payment didn't go through. Please try again below, or choose another way to pay." },
  confirmed: { label: "Confirmed", cls: "text-[#3fb27f]", text: "Your booking is confirmed. We'll share your chauffeur's details before pick-up." },
  driver_assigned: { label: "Chauffeur assigned", cls: "text-[#3fb27f]", text: "Your booking is confirmed and your chauffeur has been assigned." },
  in_progress: { label: "Journey under way", cls: "text-[#3fb27f]", text: "Your journey is under way." },
  completed: { label: "Completed", cls: "text-[#5b8bd0]", text: "Thank you for travelling with us." },
  cancellation_requested: { label: "Cancellation requested", cls: "text-[#e0a53a]", text: "We've received your cancellation request and will confirm it shortly." },
  cancelled: { label: "Cancelled", cls: "text-[#d9534f]", text: "This booking has been cancelled." },
  rejected: { label: "Not available", cls: "text-[#d9534f]", text: "Sorry, we couldn't accept this booking. Please contact us and we'll help you find an alternative." },
};
const at = (iso: string) => new Date(iso).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });

/** Cash bookings read differently: nothing is paid online, the chauffeur collects the cash on the day. */
const CASH_STATUS: Record<string, string> = {
  pending: "Our team is checking your journey and will confirm it shortly. Payment is by cash to your chauffeur on the day.",
  confirmed: "Your booking is confirmed. Please pay in cash to your chauffeur on the day. We'll share your chauffeur's details before pick-up.",
  driver_assigned: "Your booking is confirmed and your chauffeur has been assigned. Please pay in cash on the day.",
};

/**
 * One booking as the customer sees it (Manage Booking and My Account): journey, status, money, and paying what is
 * due online when an online option is open. `email` is the address the booking was made with (needed to pay).
 */
export function BookingCard({ booking, email, className = "" }: { booking: BookingView; email: string; className?: string }) {
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState("");
  const [option, setOption] = useState<PayOption | "">("");
  // Keep the payment choice on an option this booking offers (the first, unless the customer picked another).
  useEffect(() => {
    const opts = booking.payOptions ?? [];
    if (opts.length && !opts.some((o) => o.option === option)) setOption(opts[0].option);
  }, [booking, option]);
  const pay = async () => {
    setPaying(true); setPayError("");
    try {
      const r = await bookingService.pay(booking.reference, email, option || undefined);
      window.location.href = r.url;
    } catch (e) {
      setPayError(e instanceof ApiError ? (["stripe_not_configured", "paypal_not_configured", "payments_unavailable"].includes(e.code) ? `Online payment isn't available right now. Please call us on ${BRAND.phone} to pay.` : e.message) : "We couldn't open the payment page. Please try again.");
      setPaying(false);
    }
  };
  const cash = booking.paymentMethod === "cash";
  const base = STATUS[booking.status] ?? { label: booking.status, cls: "text-white", text: "" };
  const s = cash && CASH_STATUS[booking.status] ? { ...base, text: CASH_STATUS[booking.status] } : base;
  return (
    <div className={`card p-7 ${className}`}>
          <div className="flex justify-between items-center flex-wrap gap-3 mb-2"><h3 className="h-serif text-xl">Booking {booking.reference}</h3><span className={`${s.cls} text-xs font-semibold inline-flex items-center gap-1.5`}><Check size={14} /> {s.label}</span></div>
          <p className="text-muted text-sm mb-5">{s.text}</p>
          <dl className="rounded-lg border border-line bg-bg-3 px-5 mb-5">
            {[["Service", booking.service?.title ?? "—"], ["Vehicle", booking.vehicle?.name ?? "—"], ...(booking.leadPassenger ? [["Lead passenger", booking.leadPassenger]] : [])].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-3 border-b border-line last:border-b-0 text-[14px]"><dt className="text-muted shrink-0">{k}</dt><dd className="text-white text-right break-words min-w-0">{v}</dd></div>
            ))}
          </dl>
          <div className="space-y-3 mb-5">
            {booking.legs.map((l) => (
              <div key={l.ref} className="rounded-lg border border-line bg-bg-3 p-4 text-[14px] text-white/95 space-y-1.5">
                {booking.legs.length > 1 && <p className="field-label">{l.leg === "return" ? "Return journey" : "Outbound journey"} · {l.ref}</p>}
                <p className="flex items-start gap-2"><Calendar size={15} className="text-gold shrink-0 mt-0.5" />Pick-up {at(l.startAt)}{!l.dropoff && ` · ${l.hours} hours`}{l.includedMiles != null && ` · up to ${l.includedMiles} miles`}</p>
                <p className="flex items-start gap-2"><MapPin size={15} className="text-gold shrink-0 mt-0.5" /><span className="break-words min-w-0">{l.pickup}{l.pickupDetails && <span className="text-muted"> ({l.pickupDetails})</span>}{l.dropoff && <> → {l.dropoff}{l.dropoffDetails && <span className="text-muted"> ({l.dropoffDetails})</span>}</>}</span></p>
                {l.passengers != null && <p className="flex items-start gap-2"><Users size={15} className="text-gold shrink-0 mt-0.5" />{l.passengers} {l.passengers === 1 ? "passenger" : "passengers"}{l.flightNumber && ` · Flight ${l.flightNumber}`}</p>}
                {l.chauffeur && <p className="text-muted">Your chauffeur: {l.chauffeur}</p>}
                {["cancelled", "rejected"].includes(l.status) && booking.legs.length > 1 && <p className="text-[#d9534f]">{STATUS[l.status].label}</p>}
              </div>
            ))}
          </div>
          {(booking.charges?.length ?? 0) > 0 && (
            <div className="rounded-lg border border-line bg-bg-3 px-5 py-3 mb-5">
              <p className="field-label mb-2">Additional charges</p>
              {booking.charges!.map((c, i) => (
                <div key={i} className="py-2 border-t border-line first:border-t-0 text-[14px]">
                  <div className="flex justify-between gap-4"><span className="text-white">{c.description}</span><span className="text-white shrink-0">{pence(c.amountPence)}</span></div>
                  {c.details && <p className="text-muted text-[13px] mt-1 whitespace-pre-line">{c.details}</p>}
                </div>
              ))}
            </div>
          )}
          <dl className="rounded-lg border border-line bg-bg-3 px-5">
            {[["Total", pence(booking.money.totalPence)], ["Paid", pence(booking.money.paidPence - booking.money.refundedPence)], ["Still to pay", pence(booking.money.balancePence)], ...(cash ? [["Payment method", booking.money.payOnDay ? "Cash on the day" : "Cash"]] : [])].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-3 border-b border-line last:border-b-0 text-[14px]"><dt className="text-muted">{k}</dt><dd className="text-white">{v}</dd></div>
            ))}
          </dl>
          {booking.money.canPay && (booking.payOptions?.length ?? 0) > 0 && (
            <div className="mt-6">
              <p className="h-serif text-xl mb-4">{booking.money.paidPence > booking.money.refundedPence ? "Pay your balance" : "Secure your booking"}</p>
              <PaymentOptions options={booking.payOptions!} value={option} onChange={setOption} totalPence={booking.money.balancePence} />
              <button type="button" className="btn btn-gold disabled:opacity-60 mt-5" disabled={paying || !option} onClick={pay}>
                {paying ? "Opening secure payment…" : `Pay ${pence(booking.payOptions!.find((o) => o.option === option)?.amountPence ?? booking.money.dueNowPence)} ${option === "paypal" ? "with PayPal" : option === "klarna" ? "with Klarna" : "securely"}`}
              </button>
              {payError && <p role="alert" className="text-[#ff8a85] text-[13.5px] mt-3">{payError}</p>}
            </div>
          )}
          {booking.money.payOnDay && <p className="text-white/90 text-[14px] mt-5 flex items-start gap-2"><Info size={15} className="text-gold shrink-0 mt-0.5" /> Please pay {pence(booking.money.balancePence)} in cash to your chauffeur on the day.{(booking.payOptions?.length ?? 0) > 0 ? " Or pay now online below." : ""}</p>}
      {booking.money.canPay && !booking.money.payOnDay && !(booking.payOptions?.length) && <p className="text-muted text-[13.5px] mt-5">Online payment isn&apos;t available right now. Please call us on <a href={BRAND.phoneHref} className="text-gold">{BRAND.phone}</a> to pay.</p>}
          <p className="text-muted text-[13px] mt-5 flex items-start gap-2"><Info size={14} className="text-gold shrink-0 mt-0.5" /> To change or cancel this booking, please call us on <a href={BRAND.phoneHref} className="text-gold">{BRAND.phone}</a>.</p>
        </div>
  );
}
