import type { Metadata } from "next";
import { Suspense } from "react";
import { pageMeta } from "@/lib/seo";
import { PageHero } from "@/components/ui";
import { FeedbackForm } from "@/components/FeedbackForm";
import { ReviewsSection } from "@/components/Reviews";

export const metadata: Metadata = pageMeta({ title: "Feedback & Reviews", path: "/feedback", description: "Tell us about your journey with Superluxe Chauffeurs and read what our clients say." });

export default function FeedbackPage() {
  return (
    <>
      <PageHero title="Your Feedback" eyebrow="Feedback & Reviews" lead="Tell us how your journey went. Every response is read by our team." crumbs={[["Home", "/"], ["Feedback"]]} />
      <section className="py-20 lg:py-28 border-b border-line"><div className="container-x max-w-[760px]"><Suspense><FeedbackForm /></Suspense></div></section>
      <ReviewsSection cta={false} />
    </>
  );
}
