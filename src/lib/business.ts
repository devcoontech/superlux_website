import { BRAND } from "@/data/brand";
import type { PublicConfig } from "@/lib/catalogue";

/** The business phone number set in the dashboard (Settings > Business details), with its dialling link. */
export function businessPhone(config: PublicConfig | null | undefined) {
  const phone = config?.company.supportPhone || BRAND.phone;
  const digits = phone.replace(/[^\d+]/g, "");
  return { phone, href: `tel:${digits.startsWith("0") ? `+44${digits.slice(1)}` : digits}` };
}

/**
 * The first date that can be booked online: tomorrow in the business's time zone. Today is by phone only (the
 * booking system refuses it too).
 */
export function firstOnlineDate(timezone = "Europe/London") {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(new Date());
  const next = new Date(`${today}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}
