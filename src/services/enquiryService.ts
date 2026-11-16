import { apiPost } from "@/lib/api";
import type { EnquiryInput } from "@/schemas/booking";

/**
 * Website enquiries (contact form, home-page query, price-on-application quotes, requests for a time the calendar
 * shows as taken). They reach the team in the dashboard under Enquiries, and by email.
 */
export type EnquiryKind = "contact" | "query" | "quote" | "slot";

export const enquiryService = {
  submit(input: EnquiryInput & { kind: EnquiryKind; vehicle?: string | null; vehicleLabel?: string | null }) {
    return apiPost<{ reference: string }>("/api/public/enquiries", {
      kind: input.kind, name: input.name.trim(), email: input.email.trim(), phone: input.phone.trim(),
      service: input.service || null, vehicle: input.vehicle || null, vehicleLabel: input.vehicleLabel || null,
      pickup: input.pickup || null, dropoff: input.dest || null, date: input.date || null, time: input.time || null,
      passengers: input.pax ?? null, luggage: input.luggage ?? null, message: input.notes || null, consent: input.consent,
    });
  },
};
