import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { LegalPlaceholder, PageHero } from "@/components/ui";
import { Markdown } from "@/components/Markdown";
import { getTerms } from "@/lib/catalogue";

export const metadata: Metadata = pageMeta({ title: "Terms & Conditions", path: "/terms", description: "The terms that apply to every Superluxe Chauffeurs booking: deposits and payment, mileage, waiting time, cleaning and damage, cancellations and refunds." });
// The published version from Dashboard > Terms & Conditions, refreshed every minute.
export const revalidate = 60;

export default async function Terms() {
  const t = await getTerms();
  if (!t?.body) return <LegalPlaceholder title="Terms & Conditions" />;
  const published = t.publishedAt ? new Date(t.publishedAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : null;
  return (
    <>
      <PageHero title={t.title} eyebrow="Legal" crumbs={[["Home", "/"], [t.title]]} />
      <section className="py-16 lg:py-24"><div className="container-x max-w-[820px]">
        <p className="text-muted-2 text-[13px] mb-8">Version {t.version}{published && ` · in effect from ${published}`}</p>
        <Markdown source={t.body} />
      </div></section>
    </>
  );
}
