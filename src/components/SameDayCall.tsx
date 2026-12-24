import { Phone } from "@/components/icons";
import { businessPhone } from "@/lib/business";
import type { PublicConfig } from "@/lib/catalogue";

/** Booking for today is by phone: shown on the home page and above the booking form. */
export function SameDayCall({ config }: { config: PublicConfig | null }) {
  const { phone, href } = businessPhone(config);
  return (
    <section aria-labelledby="same-day-title" className="rounded-lg border-2 border-gold bg-[#14120a] p-5 lg:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div className="min-w-0">
        <h2 id="same-day-title" className="h-serif text-2xl text-white">Need a chauffeur today?</h2>
        <p className="text-white/90 text-[15px] mt-1">To book for today, please call us directly. Same-day bookings are subject to availability.</p>
      </div>
      <a href={href} className="btn btn-gold shrink-0"><Phone size={16} /> Call {phone}</a>
    </section>
  );
}
