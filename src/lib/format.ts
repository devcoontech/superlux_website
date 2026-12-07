import { BRAND } from "@/data/brand";
export const gbp = (n: number) =>
  BRAND.symbol + Number(n).toLocaleString("en-GB", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
/** An amount in pence (as the booking API sends it) shown in pounds, e.g. 21050 -> "£210.5". */
export const pence = (p: number) => gbp(p / 100);
/** A light check that a string looks like an email address (the API validates it properly). */
export const isEmail = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e.trim());

export const AVAIL_META: Record<string, { cls: string; label: string }> = {
  confirmed: { cls: "text-[#3fb27f]", label: "Availability confirmed" },
  unconfirmed: { cls: "text-[#e0a53a]", label: "Subject to availability" },
  followup: { cls: "text-[#d9534f]", label: "On request — team will confirm" },
  quote: { cls: "text-[#5b8bd0]", label: "Quote required" },
};
