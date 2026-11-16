"use client";
import { useCatalogue } from "./FleetProvider";

/**
 * The Superluxe wordmark, as on superluxe.uk: "SUPER" in a bold Didone, "LUXE" in italic, and the spaced
 * "CHAUFFEURS LONDON" line beneath. The words come from Dashboard > Settings > Business (branding), and an uploaded
 * logo for dark backgrounds replaces the wordmark entirely.
 */
export function Logo({ height = 44 }: { height?: number }) {
  const { config } = useCatalogue();
  const b = config?.branding;
  if (b?.logoUrl) return <img src={b.logoUrl} alt={config?.company.name ?? "Superluxe Chauffeurs"} style={{ height, width: "auto", display: "block" }} />;
  return <Wordmark height={height} main={b?.wordmarkMain ?? "SUPER"} accent={b?.wordmarkAccent ?? "LUXE"} tagline={b?.tagline ?? "CHAUFFEURS LONDON"} />;
}

export function Wordmark({ height = 44, main, accent, tagline }: { height?: number; main: string; accent: string; tagline: string }) {
  const serif = "var(--font-serif), 'Playfair Display', Didot, 'Bodoni 72', Georgia, serif";
  const sans = "var(--font-sans), Inter, Arial, sans-serif";
  return (
    <svg viewBox="0 0 268 74" role="img" aria-label={`${main}${accent} ${tagline}`.trim()} style={{ height, width: "auto", display: "block" }}>
      <text x="1" y="42" fill="#fff" fontFamily={serif} fontSize="45" fontWeight="800" letterSpacing="-0.5" textLength="264" lengthAdjust="spacingAndGlyphs">
        {main}<tspan fontStyle="italic" fontWeight="500">{accent}</tspan>
      </text>
      {tagline && <text x="3" y="68" fill="#c4c4c4" fontFamily={sans} fontSize="12" fontWeight="600" textLength="260" lengthAdjust="spacing">{tagline}</text>}
    </svg>
  );
}
