"use client";
import { PAY_OPTION_INFO, type OfferedOption, type PayOption } from "@/services/paymentService";
import { gbp } from "@/lib/format";

const pence = (p: number) => gbp(p / 100);

/**
 * The payment choice, in two clearly separate groups: paying by card (a deposit, or the full amount) and spreading
 * the cost with a financing provider (which always covers the full amount).
 */
export function PaymentOptions({ options, value, onChange, totalPence }: {
  options: OfferedOption[]; value: string; onChange: (o: PayOption) => void; totalPence: number;
}) {
  const card = options.filter((o) => !o.financing && o.option !== "cash");
  const cash = options.filter((o) => o.option === "cash");
  const finance = options.filter((o) => o.financing);
  const Option = ({ o }: { o: OfferedOption }) => {
    const info = PAY_OPTION_INFO[o.option];
    const on = value === o.option;
    return (
      <label className={`flex items-start gap-3 rounded-lg border p-4 cursor-pointer transition-colors ${on ? "border-gold bg-gold/[0.06]" : "border-line hover:border-white/30"}`}>
        <input type="radio" name="pay-option" className="mt-1 accent-[#FFD700]" checked={on} onChange={() => onChange(o.option)} />
        <span className="flex-1 min-w-0">
          <span className="flex flex-wrap items-baseline justify-between gap-x-3">
            <span className="text-white font-semibold text-[14.5px]">{info.label}</span>
            <span className="text-gold font-semibold text-[14.5px]">{pence(o.amountPence)}{o.option === "deposit" ? " now" : o.option === "cash" ? " on the day" : ""}</span>
          </span>
          <span className="block text-muted text-[13px] mt-1">
            {o.option === "deposit" ? `${info.detail} Balance of ${pence(totalPence - o.amountPence)} to pay later.` : info.detail}
          </span>
        </span>
      </label>
    );
  };
  return (
    <div className="space-y-5">
      {card.length > 0 && (
        <div>
          <p className="field-label mb-2.5">Pay by card</p>
          <div className="space-y-2.5">{card.map((o) => <Option key={o.option} o={o} />)}</div>
        </div>
      )}
      {finance.length > 0 && (
        <div>
          <p className="field-label mb-1">Spread the cost <span className="ml-1.5 rounded-full border border-gold/40 px-2 py-0.5 text-[10.5px] text-gold normal-case tracking-normal">Financing</span></p>
          <p className="text-muted text-[12.5px] mb-2.5">The full amount is paid to us now by the provider. You repay them on their terms.</p>
          <div className="space-y-2.5">{finance.map((o) => <Option key={o.option} o={o} />)}</div>
        </div>
      )}
      {cash.length > 0 && (
        <div>
          {(card.length > 0 || finance.length > 0) && <p className="field-label mb-2.5">Pay on the day</p>}
          <div className="space-y-2.5">{cash.map((o) => <Option key={o.option} o={o} />)}</div>
        </div>
      )}
    </div>
  );
}
