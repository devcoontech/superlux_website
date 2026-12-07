"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ArrowRight } from "@/components/icons";
import { accountService, passwordProblem } from "@/services/accountService";
import { ApiError } from "@/lib/api";
import { BRAND } from "@/data/brand";
import { Field, Notice, input } from "./AccountPanel";
import { isEmail } from "@/lib/format";

/**
 * Forgot password, in two steps: request a 6-digit code by email (valid 15 minutes, five tries), then set a new
 * password with it. When the site cannot send email yet (no SMTP server), the customer is told to contact us instead
 * of waiting for a code that will not arrive; staff can still help, and the code step stays reachable.
 */
export function ForgotPassword() {
  const [step, setStep] = useState<"request" | "reset" | "done">("request");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState<{ delivery: boolean; text: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});

  const request = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const mail = String(new FormData(e.currentTarget).get("email") ?? "").trim();
    setError(null);
    if (!isEmail(mail)) { setErrs({ email: "Enter a valid email address." }); return; }
    setErrs({}); setBusy(true);
    try {
      const r = await accountService.forgot(mail);
      setEmail(mail); setInfo({ delivery: r.emailDelivery, text: r.message });
      if (r.emailDelivery) setStep("reset");
    } catch (x) {
      setError(x instanceof ApiError ? x.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const reset = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const code = String(f.get("code") ?? "").trim(), next = String(f.get("next") ?? ""), confirm = String(f.get("confirm") ?? "");
    const bad: Record<string, string> = {};
    if (!/^\d{6}$/.test(code)) bad.code = "Enter the 6-digit code from the email.";
    const p = passwordProblem(next);
    if (p) bad.next = p; else if (next !== confirm) bad.confirm = "The passwords don't match.";
    setErrs(bad); setError(null);
    if (Object.keys(bad).length) return;
    setBusy(true);
    try {
      await accountService.reset(email, code, next);
      setStep("done");
    } catch (x) {
      setError(x instanceof ApiError ? x.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (step === "done") {
    return (
      <div className="card p-7">
        <Notice kind="ok">Your password has been reset. Any other devices have been signed out.</Notice>
        <Link href="/account" className="btn btn-gold">Sign in <ArrowRight size={15} /></Link>
      </div>
    );
  }
  return (
    <div className="card p-7">
      {info && (info.delivery
        ? <Notice kind="ok">{info.text}</Notice>
        : <Notice kind="warn">{info.text} Call <a href={BRAND.phoneHref} className="underline">{BRAND.phone}</a>.</Notice>)}
      {error && <Notice kind="error">{error}</Notice>}
      {step === "request" ? (
        <form key="request" onSubmit={request} noValidate>
          <p className="text-muted text-[14px] mb-5">Enter the email address you use with us. We&apos;ll send you a 6-digit code to set a new password. This also works if you have only booked as a guest.</p>
          <Field label="Email address *" error={errs.email}><input name="email" type="email" autoComplete="email" className={input} defaultValue={email} /></Field>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <button className="btn btn-gold disabled:opacity-60" disabled={busy}>{busy ? "Sending…" : "Send reset code"} <ArrowRight size={15} /></button>
            {info && !info.delivery && <button type="button" className="text-gold text-[14px]" onClick={() => setStep("reset")}>I already have a code</button>}
          </div>
        </form>
      ) : (
        <form key="reset" onSubmit={reset} noValidate>
          <p className="text-muted text-[14px] mb-5">Resetting the password for <b className="text-white">{email}</b>. <button type="button" className="text-gold" onClick={() => { setStep("request"); setInfo(null); }}>Use another email</button></p>
          <Field label="6-digit code *" error={errs.code}><input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} className={input} /></Field>
          <Field label="New password *" error={errs.next}><input name="next" type="password" autoComplete="new-password" className={input} /></Field>
          <Field label="Confirm new password *" error={errs.confirm}><input name="confirm" type="password" autoComplete="new-password" className={input} /></Field>
          <p className="text-muted text-[12.5px] -mt-2 mb-4">At least 8 characters, with a letter and a number.</p>
          <button className="btn btn-gold disabled:opacity-60" disabled={busy}>{busy ? "Saving…" : "Set new password"}</button>
        </form>
      )}
      <p className="text-muted text-[13px] mt-6"><Link href="/account" className="text-gold">Back to sign in</Link></p>
    </div>
  );
}
