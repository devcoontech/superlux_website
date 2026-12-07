import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { PageHero } from "@/components/ui";
import { AccountPanel } from "@/components/account/AccountPanel";

// A private area rather than content, so it is kept out of search results.
export const metadata: Metadata = pageMeta({ title: "My Account", path: "/account", noindex: true, description: "Sign in to see your bookings and manage your account." });

export default function AccountPage() {
  return (
    <>
      <PageHero title="My Account" eyebrow="Your Bookings" lead="Sign in to see your bookings, their status and what is left to pay." crumbs={[["Home", "/"], ["My Account"]]} />
      <section className="py-20 lg:py-28"><div className="container-x max-w-[760px]"><AccountPanel /></div></section>
    </>
  );
}
