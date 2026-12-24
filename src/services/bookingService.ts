import { api, apiPost } from "@/lib/api";
import { isSignedIn, withSession } from "@/services/accountService";
import type { BookingState } from "@/store/booking";
import type { OfferedOption, PayOption } from "@/services/paymentService";

/*
 * Booking requests, quotes, lookups and payment links, all handled by the booking API. The website never works out
 * a price itself: every figure shown comes from the same engine that prices the booking staff see.
 */

export type PriceLine = { key: string; label: string; amountPence: number };
export type QuoteLeg = {
  leg: "outbound" | "return" | null; startAt: string; endAt: string; hours: number; lines: PriceLine[]; subtotalPence: number; totalPence: number;
  routeMiles: number | null; driveMinutes: number | null; routeMeasured: boolean | null; available: boolean; unavailableReason: string | null;
};
export type Quote = {
  service: { slug: string; title: string; pricingBasis: string };
  vehicle: { slug: string; name: string; availabilityMode: "instant" | "subject" | "on_request" };
  available: boolean; legs: QuoteLeg[]; subtotalPence: number; discountPence: number; taxPence: number; tax: { enabled: boolean; label: string };
  totalPence: number; depositDuePence: number; paymentMode: "full" | "deposit"; includedMiles: number; includedMilesPerHour: number;
};
export type BookingLeg = {
  ref: string; leg: "outbound" | "return" | null; status: string; startAt: string; endAt: string; hours: number; pickup: string | null; dropoff: string | null;
  stops: string | null; pickupDetails?: string | null; dropoffDetails?: string | null; flightNumber: string | null; terminal: string | null; passengers: number | null; largeBags: number | null; smallBags: number | null;
  childSeats: number | null; includedMiles?: number | null; routeMiles: number | null; chauffeur: string | null; dispatchStatus: string; totalPence: number;
};
export type BookingView = {
  reference: string; status: string; paymentStatus: string; createdAt: string;
  /** How the customer chose to pay: "cash" = cash on the day, or an online option. */
  paymentMethod?: string | null; service: { slug: string; title: string } | null;
  vehicle: { slug: string; name: string } | null; journeyType: "one_way" | "return" | null; leadPassenger: string | null; legs: BookingLeg[];
  extras: { name: string; quantity: number; totalPence: number }[];
  charges?: { description: string; details: string | null; amountPence: number; addedAt: string }[];
  money: { currency: string; totalPence: number; paidPence: number; refundedPence: number; balancePence: number; depositDuePence: number; dueNowPence: number; canPay: boolean; /** Cash still to collect on the day. */ payOnDay?: boolean };
  /** How this booking can be paid now (empty when nothing can be paid online). */
  payOptions?: OfferedOption[];
  onRequest?: boolean;
  /** On a new booking: whether it must be paid now, and the payment page to send the customer to. */
  payment?: { required: boolean; checkoutUrl: string | null; option: PayOption | null; amountPence: number | null; error: string | null };
  holdMinutes?: number | null;
};

export const isHourly = (b: Pick<BookingState, "service">) => b.service === "hourly-hire";
export const isReturn = (b: Pick<BookingState, "service" | "journeyType">) => b.journeyType === "return" && !isHourly(b);

/** The stops as one line ("A → B"), for notes and summaries. */
export const stopsText = (b: Pick<BookingState, "stopList">) => b.stopList.map((s) => s.text.trim()).filter(Boolean).join(" → ");

/** The journey part of the wizard's state, as the API takes it. */
export function journeyOf(b: BookingState) {
  const hourly = isHourly(b);
  return {
    service: b.service, vehicle: b.vehicle, journeyType: isReturn(b) ? "return" : "one_way",
    pickup: b.pickup.trim(), dropoff: hourly ? null : b.dest.trim() || null, stops: hourly ? null : stopsText(b) || null,
    // Chosen stops are measured into the route (and its mileage); typed ones are passed on to staff in the text above.
    stopPoints: hourly ? [] : b.stopList.flatMap((s) => (s.point && s.text.trim() ? [{ address: s.text.trim(), lat: s.point.lat, lng: s.point.lng }] : [])),
    pickupPoint: b.pickupPoint, dropoffPoint: hourly ? null : b.destPoint,
    pickupDetails: b.pickupDetails.trim() || null, dropoffDetails: hourly ? null : b.destDetails.trim() || null,
    date: b.date, time: b.time, returnDate: isReturn(b) ? b.returnDate : null, returnTime: isReturn(b) ? b.returnTime : null,
    hours: hourly ? Number(b.duration) : null, flightNumber: b.flight.trim() || null, terminal: b.terminal.trim() || null,
    passengers: b.pax, largeBags: b.lgBags, smallBags: b.smBags, childSeats: b.childSeats, extras: b.extras, specialRequests: b.special.trim() || null,
  };
}

export const bookingService = {
  quote(b: BookingState) {
    return apiPost<Quote>("/api/public/journeys/quote", journeyOf(b));
  },
  /** Sends the request. The key makes a retried submit (a double click, a dropped connection) return the same booking. */
  create(b: BookingState, idempotencyKey: string, termsVersion: string) {
    // Signed in: the booking goes on the customer's account (and shows under My Account).
    // Signed in: the booking goes on the customer's account (the sign-in cookie is sent). Otherwise a guest booking.
    const base: RequestInit = { method: "POST", cache: "no-store" };
    return api<BookingView>("/api/public/booking-requests", { ...(isSignedIn() ? withSession(base) : base), body: JSON.stringify({
      ...journeyOf(b),
      contact: { name: b.name.trim(), email: b.email.trim(), phone: b.phone.trim(), company: b.company.trim() || null },
      notes: b.notes.trim() || null, onBehalf: b.onBehalf, paymentOption: b.payMode || null, returnUrl: window.location.origin,
      consent: b.consent, termsAccepted: b.termsAccepted, termsVersion, idempotencyKey,
    }) });
  },
  lookup(reference: string, email: string) {
    return apiPost<BookingView>("/api/public/bookings/lookup", { reference: reference.trim(), email: email.trim() });
  },
  /** A secure payment page (Stripe Checkout or PayPal) for the chosen option; the browser is sent there. */
  pay(reference: string, email: string, option?: PayOption) {
    return apiPost<{ url: string; amountPence: number }>("/api/public/bookings/pay", { reference, email, option, returnUrl: window.location.origin });
  },
};
