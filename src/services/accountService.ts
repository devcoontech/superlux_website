"use client";
import { useSyncExternalStore } from "react";
import { api, apiPost } from "@/lib/api";
import type { BookingView } from "@/services/bookingService";

/*
 * Customer accounts on the website: sign up, sign in, forgot / reset / change password, and the customer's bookings.
 * The sign-in itself lives in an HttpOnly cookie set by the booking API (12 hours), which page scripts cannot read.
 * This browser only remembers who is signed in (name, email, when it ends) to draw the page; every call sends the
 * cookie with the `x-session: cookie` header, and a 401 from the API means signed out.
 */

const KEY = "slx_customer";
const OLD_KEY = "slx_customer_token"; // earlier versions kept the token itself here
export type Customer = { id: string; email: string; name: string; phone?: string | null };
type Session = { customer: Customer; expiresAt: string };

const listeners = new Set<() => void>();
let cached: { raw: string | null; session: Session | null } = { raw: null, session: null };

function read(): Session | null {
  if (typeof window === "undefined") return null;
  let raw: string | null = null;
  try { localStorage.removeItem(OLD_KEY); raw = localStorage.getItem(KEY); } catch { return null; }
  if (raw === cached.raw) return cached.session;
  let session: Session | null = null;
  try {
    const s = raw ? JSON.parse(raw) as Session : null;
    session = s?.customer && Date.parse(s.expiresAt) > Date.now() ? s : null;
  } catch { session = null; }
  cached = { raw, session };
  return session;
}
function write(s: Session | null) {
  try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); } catch { /* storage blocked */ }
  listeners.forEach((l) => l());
}
if (typeof window !== "undefined") window.addEventListener("storage", (e) => { if (e.key === KEY) listeners.forEach((l) => l()); });

/** The signed-in customer (null when signed out). Re-renders on sign-in / sign-out, in every tab. */
export function useSession() {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, read, () => null);
}
export const isSignedIn = () => !!read();

/** Options for a call that should carry the sign-in cookie. */
export const withSession = (init: RequestInit = {}): RequestInit =>
  ({ cache: "no-store", ...init, credentials: "include", headers: { "x-session": "cookie", ...init.headers } });

const authed = <T,>(path: string, init: RequestInit = {}) => api<T>(path, withSession(init));
const signIn = (r: { customer: Customer; expiresAt: string }) => { write({ customer: r.customer, expiresAt: r.expiresAt }); return r.customer; };
const post = (body: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(body) });

export const accountService = {
  async register(b: { name: string; email: string; phone?: string; password: string }) {
    return signIn(await authed("/api/auth/customer/register", post({ ...b, phone: b.phone || undefined })));
  },
  async login(email: string, password: string) {
    return signIn(await authed("/api/auth/customer/login", post({ email, password })));
  },
  async logout() {
    write(null);
    await authed("/api/auth/customer/logout", post({})).catch(() => undefined);
  },
  /** Always answers the same way whether or not the email has an account. `emailDelivery: false` = no email can be sent yet. */
  forgot(email: string) {
    return apiPost<{ ok: true; emailDelivery: boolean; message: string }>("/api/auth/customer/forgot", { email });
  },
  reset(email: string, code: string, password: string) {
    return apiPost<{ ok: true }>("/api/auth/customer/reset", { email, code, password });
  },
  async changePassword(currentPassword: string, newPassword: string) {
    const r = await authed<{ ok: true; expiresAt: string }>("/api/me/password", post({ currentPassword, newPassword }));
    const s = read();
    if (s) write({ ...s, expiresAt: r.expiresAt });
  },
  profile() { return authed<Customer & { phone: string | null }>("/api/me"); },
  bookings() { return authed<{ items: BookingView[] }>("/api/me/website-bookings"); },
};

/** The same rule the booking API applies to a new password. Returns the problem, or null when it is acceptable. */
export function passwordProblem(p: string) {
  if (p.length < 8) return "Use at least 8 characters.";
  if (!/[A-Za-z]/.test(p)) return "Include at least one letter.";
  if (!/\d/.test(p)) return "Include at least one number.";
  return null;
}
