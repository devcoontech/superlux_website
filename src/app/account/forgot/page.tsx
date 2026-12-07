import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { PageHero } from "@/components/ui";
import { ForgotPassword } from "@/components/account/ForgotPassword";

export const metadata: Metadata = pageMeta({ title: "Reset Your Password", path: "/account/forgot", noindex: true, description: "Reset the password for your Superluxe account." });

export default function ForgotPage() {
  return (
    <>
      <PageHero title="Reset Your Password" eyebrow="My Account" lead="We'll email you a code to choose a new password." crumbs={[["Home", "/"], ["My Account", "/account"], ["Reset password"]]} />
      <section className="py-20 lg:py-28"><div className="container-x max-w-[620px]"><ForgotPassword /></div></section>
    </>
  );
}
