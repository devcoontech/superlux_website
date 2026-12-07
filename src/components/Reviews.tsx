import Link from "next/link";
import { api } from "@/lib/api";
import { ArrowRight, SealCheck, StarFill } from "@/components/icons";
import { SectionHead } from "./SectionHead";
import { Reveal } from "./Reveal";

type Review = { id: string; name: string; rating: number; comments: string | null; vehicleName: string | null; verified: boolean; featured: boolean; date: string; reply: string | null };
type ReviewsResponse = { items: Review[]; summary: { count: number; average: number | null } };

/** Reviews approved and published by staff (Feedback in the dashboard). Hidden entirely until there is at least one. */
export async function getReviews(limit = 6): Promise<ReviewsResponse | null> {
  try {
    return await api<ReviewsResponse>(`/api/public/reviews?limit=${limit}`, { next: { revalidate: 300, tags: ["reviews"] } });
  } catch {
    return null;
  }
}

function Stars({ n, size = 15 }: { n: number; size?: number }) {
  return (
    <span className="flex gap-0.5" role="img" aria-label={`${n} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => <StarFill key={i} size={size} className={i <= n ? "text-gold" : "text-white/15"} />)}
    </span>
  );
}

const fmtDate = (d: string) => new Date(d).toLocaleDateString("en-GB", { month: "long", year: "numeric" });

export async function ReviewsSection({ cta = true }: { cta?: boolean }) {
  const data = await getReviews(6);
  if (!data?.items.length) return null;
  const { items, summary } = data;
  return (
    <section className="section" aria-label="Client reviews">
      <div className="container-x">
        <SectionHead eyebrow="Client Reviews" title="In our clients' words" sub={summary.average ? `Rated ${summary.average.toFixed(1)} out of 5 from ${summary.count} review${summary.count === 1 ? "" : "s"}.` : undefined} />
        <div className="card-grid">
          {items.map((r) => (
            <Reveal key={r.id} className="h-full">
              <figure className={`card p-7 h-full flex flex-col ${r.featured ? "border-gold/40" : ""}`}>
                <Stars n={r.rating} />
                {r.comments && <blockquote className="text-[15.5px] leading-relaxed mt-5 flex-1 text-white/90">&ldquo;{r.comments.length > 420 ? `${r.comments.slice(0, 417).trimEnd()}…` : r.comments}&rdquo;</blockquote>}
                {r.reply && <p className="text-[13.5px] text-muted mt-4 border-l-2 border-gold/50 pl-3"><span className="text-gold font-semibold">Superluxe replied: </span>{r.reply}</p>}
                <figcaption className="mt-6 pt-5 border-t border-line flex items-end justify-between gap-3">
                  <div>
                    <div className="font-semibold text-[15px]">{r.name}</div>
                    <div className="text-muted-2 text-[12.5px] mt-0.5">{[r.vehicleName, fmtDate(r.date)].filter(Boolean).join(" · ")}</div>
                  </div>
                  {r.verified && <span className="inline-flex items-center gap-1 text-[11.5px] uppercase tracking-wider text-gold shrink-0" title="Left by a customer with a confirmed Superluxe booking"><SealCheck size={15} /> Verified</span>}
                </figcaption>
              </figure>
            </Reveal>
          ))}
        </div>
        {cta && <div className="text-center mt-12"><Link href="/feedback" className="btn btn-outline">Share Your Experience <ArrowRight size={15} /></Link></div>}
      </div>
    </section>
  );
}
