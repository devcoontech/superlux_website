import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { LegalPlaceholder } from "@/components/ui";
export const metadata: Metadata = pageMeta({ title: "Privacy Policy", path: "/privacy" });
export default function Privacy() { return <LegalPlaceholder title="Privacy Policy" />; }
