/**
 * How a customer can pay. No card or account details are taken on this site: the customer pays on Stripe's secure
 * Checkout page (cards, Apple Pay, Google Pay and Klarna) or on PayPal. Every booking is secured by a payment, so
 * there is no "pay later" option. Klarna and PayPal are financing options: they pay us the full amount and the
 * customer spreads the cost with them, subject to their eligibility checks. Cash is paid on the day: nothing is
 * taken online, so it needs no payment provider (the business switches it on or off in the dashboard).
 */
export type PayOption = "deposit" | "full" | "klarna" | "paypal" | "cash";
/** The options that take a payment online now (cash is collected on the day). */
export const ONLINE_OPTIONS: PayOption[] = ["deposit", "full", "klarna", "paypal"];
export type PayOptions = Record<PayOption, boolean>;
export type OfferedOption = { option: PayOption; amountPence: number; financing: boolean };

export const PAY_OPTION_INFO: Record<PayOption, { label: string; detail: string; financing: boolean }> = {
  deposit: { label: "Pay a deposit by card", detail: "Secure your booking now and pay the balance before your journey.", financing: false },
  full: { label: "Pay in full by card", detail: "Visa, Mastercard and Amex, plus Apple Pay or Google Pay on supported devices.", financing: false },
  klarna: { label: "Klarna", detail: "Pay in instalments or later with Klarna. Subject to Klarna's eligibility checks.", financing: true },
  paypal: { label: "PayPal", detail: "Pay with PayPal, or spread the cost with PayPal Pay in 3 where you're eligible.", financing: true },
  cash: { label: "Pay by cash on the day", detail: "Nothing to pay now. Pay your chauffeur in cash at pick-up.", financing: false },
};

const ORDER: PayOption[] = ["deposit", "full", "klarna", "paypal", "cash"];

/** The options to show for a price before the booking exists, from what the business has switched on. */
export function offeredFor(on: Partial<PayOptions> | undefined, totalPence: number, depositPence: number): OfferedOption[] {
  if (!on) return [];
  return ORDER.filter((k) => on[k] && (k !== "deposit" || (depositPence > 0 && depositPence < totalPence)))
    .map((k) => ({ option: k, amountPence: k === "deposit" ? depositPence : totalPence, financing: PAY_OPTION_INFO[k].financing }));
}
