"use client";
import Link from "next/link";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { AlertTriangle, ArrowRight, CheckCircle } from "@/components/icons";
import { accountService, passwordProblem, useSession, type Customer } from "@/services/accountService";
import type { BookingView } from "@/services/bookingService";
import { ApiError } from "@/lib/api";
import { BookingCard } from "@/components/BookingCard";

export const input = "bg-bg-2 border border-line rounded px-4 py-3 text-[14.5px] focus:border-gold focus:outline-none w-full";
const emailOk = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e.trim());

export function Field({ label, error, children }: { label: string; error?: string | null; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-2 mb-4">
      <span className="text-[12.5px]">{label}</span>
      {children}
      {error && <span role="alert" className="text-[#ff8a85] text-[13px]">{error}</span>}
    </label>
  );
}
export function Notice({ kind, children }: { kind: "error" | "ok" | "warn"; children: ReactNode }) {
  const cls = kind === "error" ? "border-[#d9534f]/40 text-[#ffb3ae]" : kind === "ok" ? "border-[rgba(63,178,127,.4)] text-[#bfe8d3]" : "border-[#e0a53a]/40 text-[#ecd9b4]";
  return <div role={kind === "error" ? "alert" : "status"} className={`flex gap-3 p-4 rounded border text-[13.5px] mb-5 ${cls}`}>{kind === "ok" ? <CheckCircle size={18} className="shrink-0 mt-0.5" /> : <AlertTriangle size={18} className="shrink-0 mt-0.5" />}<div>{children}</div></div>;
}
const message = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong. Please try again.");

/** Signed out: sign in or create an account. Signed in: the customer's bookings, change password and sign out. */
export function AccountPanel() {
  const session = useSession();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  if (!ready) return <p className="text-muted">Loading…</p>;
  return session ? <Dashboard customer={session.customer} /> : <SignIn />;
}

function SignIn() {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ReactNode>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const v = (k: string) => String(f.get(k) ?? "").trim();
    const bad: Record<string, string> = {};
    if (!emailOk(v("email"))) bad.email = "Enter a valid email address.";
    if (mode === "login" && !String(f.get("password") ?? "")) bad.password = "Enter your password.";
    if (mode === "register") {
      if (!v("name")) bad.name = "Enter your name.";
      const p = passwordProblem(String(f.get("password") ?? ""));
      if (p) bad.password = p;
      else if (f.get("password") !== f.get("confirm")) bad.confirm = "The passwords don't match.";
    }
    setErrs(bad); setError(null);
    if (Object.keys(bad).length) return;
    setBusy(true);
    try {
      if (mode === "login") await accountService.login(v("email"), String(f.get("password")));
      else await accountService.register({ name: v("name"), email: v("email"), phone: v("phone"), password: String(f.get("password")) });
    } catch (x) {
      setError(x instanceof ApiError && (x.code === "guest_account" || x.code === "email_taken")
        ? <>{x.message} <Link href="/account/forgot" className="text-gold underline">Reset your password</Link>.</> : message(x));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card p-7">
      <div className="flex gap-2 mb-6" role="tablist">
        {(["login", "register"] as const).map((m) => (
          <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setError(null); setErrs({}); }}
            className={`btn !py-2.5 !px-5 ${mode === m ? "btn-gold" : "btn-ghost"}`}>{m === "login" ? "Sign in" : "Create account"}</button>
        ))}
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      <form onSubmit={submit} noValidate key={mode}>
        {mode === "register" && <Field label="Full name *" error={errs.name}><input name="name" autoComplete="name" className={input} /></Field>}
        <Field label="Email address *" error={errs.email}><input name="email" type="email" autoComplete="email" className={input} /></Field>
        {mode === "register" && <Field label="Mobile number (optional)"><input name="phone" type="tel" autoComplete="tel" className={input} /></Field>}
        <Field label="Password *" error={errs.password}><input name="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} className={input} /></Field>
        {mode === "register" && <>
          <Field label="Confirm password *" error={errs.confirm}><input name="confirm" type="password" autoComplete="new-password" className={input} /></Field>
          <p className="text-muted text-[12.5px] -mt-2 mb-4">At least 8 characters, with a letter and a number.</p>
        </>}
        <div className="flex flex-wrap items-center justify-between gap-4 mt-2">
          <button className="btn btn-gold disabled:opacity-60" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"} <ArrowRight size={15} /></button>
          {mode === "login" && <Link href="/account/forgot" className="text-gold text-[14px]">Forgot password?</Link>}
        </div>
      </form>
      <p className="text-muted text-[13px] mt-6">Booked without an account? You can still find any booking under <Link href="/lookup" className="text-gold">Manage Booking</Link> with its reference and email address.</p>
    </div>
  );
}

function Dashboard({ customer }: { customer: Customer }) {
  const [bookings, setBookings] = useState<BookingView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    accountService.bookings().then((r) => live && setBookings(r.items)).catch((e) => {
      if (!live) return;
      // The session ended on the server (expired, or the password was changed elsewhere): sign out here too.
      if (e instanceof ApiError && e.status === 401) { accountService.logout(); return; }
      setError(message(e));
    });
    return () => { live = false; };
  }, [customer.id]);

  return (
    <div className="space-y-8">
      <div className="card p-7 flex flex-wrap items-center justify-between gap-4">
        <div><p className="h-serif text-2xl">Hello, {customer.name.split(" ")[0]}</p><p className="text-muted text-[14px]">{customer.email}</p></div>
        <div className="flex gap-3 flex-wrap">
          <Link href="/book" className="btn btn-gold">Book a journey</Link>
          <button type="button" className="btn btn-outline" onClick={() => accountService.logout()}>Sign out</button>
        </div>
      </div>

      <section>
        <h2 className="h-serif text-2xl mb-4">Your bookings</h2>
        {error && <Notice kind="error">{error}</Notice>}
        {!bookings && !error && <p className="text-muted">Loading your bookings…</p>}
        {bookings && !bookings.length && <p className="text-muted">No bookings yet. Bookings you make while signed in, or with {customer.email}, appear here.</p>}
        <div className="space-y-6">{bookings?.map((b) => <BookingCard key={b.reference} booking={b} email={customer.email} />)}</div>
      </section>

      <ChangePassword />
    </div>
  );
}

function ChangePassword() {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const cur = String(f.get("current") ?? ""), next = String(f.get("next") ?? ""), confirm = String(f.get("confirm") ?? "");
    const bad: Record<string, string> = {};
    if (!cur) bad.current = "Enter your current password.";
    const p = passwordProblem(next);
    if (p) bad.next = p;
    else if (next === cur) bad.next = "Choose a password that is different from your current one.";
    else if (next !== confirm) bad.confirm = "The new passwords don't match.";
    setErrs(bad); setError(null); setDone(false);
    if (Object.keys(bad).length) return;
    setBusy(true);
    try {
      await accountService.changePassword(cur, next);
      setDone(true); form.reset();
    } catch (x) {
      if (x instanceof ApiError && x.code === "wrong_password") setErrs({ current: x.message });
      else setError(message(x));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="card p-7">
      <h2 className="h-serif text-2xl mb-1">Change password</h2>
      <p className="text-muted text-[13.5px] mb-5">You stay signed in here; any other devices are signed out.</p>
      {done && <Notice kind="ok">Your password has been changed.</Notice>}
      {error && <Notice kind="error">{error}</Notice>}
      <form onSubmit={submit} noValidate className="max-w-[420px]">
        <Field label="Current password *" error={errs.current}><input name="current" type="password" autoComplete="current-password" className={input} /></Field>
        <Field label="New password *" error={errs.next}><input name="next" type="password" autoComplete="new-password" className={input} /></Field>
        <Field label="Confirm new password *" error={errs.confirm}><input name="confirm" type="password" autoComplete="new-password" className={input} /></Field>
        <p className="text-muted text-[12.5px] -mt-2 mb-4">At least 8 characters, with a letter and a number.</p>
        <button className="btn btn-gold disabled:opacity-60" disabled={busy}>{busy ? "Saving…" : "Change password"}</button>
      </form>
    </section>
  );
}
