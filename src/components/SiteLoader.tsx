"use client";
import { useEffect } from "react";

/*
 * Full-screen loader shown while the site first starts.
 *
 * The overlay markup is in the server HTML (SiteLoaderMarkup), so it paints immediately. Page content and the live
 * catalogue (fleet, services, prices) are already server-rendered underneath it, so the loader only waits for what
 * makes the first screen look right:
 *   - the web fonts (no flash of fallback type),
 *   - the first-screen images: the hero photo or video poster and any other non-lazy images above the fold,
 *   - the app to be interactive (this component running means React has hydrated).
 * Below-the-fold images stay lazy and are not waited for. It never stays longer than MAX_WAIT, shows at most once
 * per browser session, never on in-app navigation (the layout persists), and is skipped without JavaScript.
 */
const MAX_WAIT = 3500;
const SEEN = "slx-loaded";

function whenImageReady(img: HTMLImageElement) {
  if (img.complete) return Promise.resolve();
  return new Promise<void>((resolve) => { img.addEventListener("load", () => resolve(), { once: true }); img.addEventListener("error", () => resolve(), { once: true }); });
}

function criticalImages(): Promise<void>[] {
  const fold = window.innerHeight * 1.1;
  const imgs = Array.from(document.querySelectorAll<HTMLImageElement>("main img:not([loading=lazy])"))
    .filter((i) => i.getBoundingClientRect().top < fold).slice(0, 4);
  const posters = Array.from(document.querySelectorAll<HTMLVideoElement>("main video[poster]")).slice(0, 1).map((v) => {
    const p = new Image(); p.src = v.poster; return p;
  });
  return [...imgs, ...posters].map(whenImageReady);
}

export function SiteLoader() {
  useEffect(() => {
    const el = document.getElementById("site-loader");
    if (!el) return;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      try { sessionStorage.setItem(SEEN, "1"); } catch { /* private mode */ }
      el.classList.add("is-done");
      window.setTimeout(() => el.remove(), 600);
    };
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts?.ready.then(() => undefined) ?? Promise.resolve();
    const slow = window.setTimeout(() => el.classList.add("is-slow"), 2000);
    const cap = window.setTimeout(finish, MAX_WAIT);
    Promise.all([fonts, ...criticalImages()]).then(finish, finish);
    return () => { window.clearTimeout(slow); window.clearTimeout(cap); };
  }, []);
  return null;
}

/** Server-rendered overlay. Hidden straight away (before paint) for repeat loads in the same session. */
export function SiteLoaderMarkup() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: `try{if(sessionStorage.getItem("${SEEN}"))document.documentElement.classList.add("slx-skip-loader")}catch(e){}` }} />
      <noscript><style>{"#site-loader{display:none!important}"}</style></noscript>
      <div id="site-loader" role="status" aria-live="polite" aria-label="Loading Superluxe Chauffeurs">
        <div className="site-loader__ring" aria-hidden="true">
          <span className="site-loader__mark">S<i>L</i></span>
        </div>
        <div className="site-loader__word" aria-hidden="true">SUPER<i>LUXE</i></div>
        <div className="site-loader__slow">Preparing your experience…</div>
      </div>
    </>
  );
}
