import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { Suspense } from "react";
import { LookupForm } from "@/components/LookupForm";
import { PageHero } from "@/components/ui";

// A private tool rather than content, so it is kept out of search results.
export const metadata: Metadata = pageMeta({ title: "Manage Your Booking", path: "/lookup", noindex: true, description: "Retrieve your booking with your reference and email address." });

export default function LookupPage() {
  return (
    <>
      <PageHero title="Manage Your Booking" eyebrow="Booking Lookup" lead="Retrieve your booking with your reference and email address." crumbs={[["Home", "/"], ["Manage Booking"]]} />
      <section className="py-20 lg:py-28"><div className="container-x max-w-[720px]"><Suspense><LookupForm /></Suspense></div></section>
    </>
  );
}
