"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { Car, Check, Clock, HeartHandshake, MessageSquare, Phone, Send, UserCheck, X } from "@/components/icons";
import { ApiError } from "@/lib/api";
import { chatService, type Card, type ChatConfig, type ChatMessage, type Conversation } from "@/services/chatService";
import { analyticsService } from "@/services/analyticsService";
import { BRAND } from "@/data/brand";

/**
 * The website chat assistant. Shown only when it is switched on in the dashboard. Replies come from the booking
 * system through the backend; prices, times and bookings appear as cards the backend builds. A booking is made only
 * when the visitor ticks the Terms & Conditions and presses the button, then pays on the secure payment page.
 */

const pence = (p: number) => `£${(p / 100).toFixed(2)}`;
const when = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const dateLabel = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
const dateTime = (iso: string) => new Date(iso).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
const ICONS = { chat: MessageSquare, concierge: UserCheck, car: Car };

export function ChatWidget() {
  const [cfg, setCfg] = useState<ChatConfig | null>(null);
  const [open, setOpen] = useState(false);
  const [conv, setConv] = useState<Conversation | null>(null);
  const [msgs, setMsgs] = useState<ChatMessage[]>([]);
  const [val, setVal] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; retry: string | null } | null>(null);
  const [full, setFull] = useState(false);
  const [handover, setHandover] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => { chatService.config().then(setCfg).catch(() => setCfg(null)); }, []);
  // Keep the newest message in view (after the browser has laid out a restored conversation).
  useEffect(() => { const el = bodyRef.current; if (el) requestAnimationFrame(() => el.scrollTo({ top: el.scrollHeight })); }, [msgs, busy, handover, open]);

  const ensure = useCallback(async () => {
    if (conv) return conv;
    const c = await chatService.start();
    setConv(c);
    return c;
  }, [conv]);

  const openChat = async () => {
    setOpen(true);
    analyticsService.track("chat_started");
    const saved = conv ?? chatService.saved();
    if (saved && !msgs.length) {
      try { const h = await chatService.history(saved); setConv(saved); setMsgs(h.messages); } catch { chatService.forget(); }
    }
  };

  const newChat = () => { chatService.forget(); setConv(null); setMsgs([]); setFull(false); setError(null); setHandover(false); };

  const send = async (text: string) => {
    const t = text.trim();
    if (!t || busy || full) return;
    setVal(""); setError(null); setBusy(true);
    setMsgs((m) => [...m, { role: "user", text: t, cards: [], createdAt: new Date().toISOString() }]);
    try {
      const c = await ensure();
      const r = await chatService.send(c, t);
      setMsgs((m) => [...m, r.message]);
      if (r.offerHandover) setError({ text: "Would you like our team to get in touch?", retry: null });
    } catch (e) {
      const err = e instanceof ApiError ? e : null;
      if (err?.code === "conversation_full") setFull(true);
      if (err?.status === 404) { chatService.forget(); setConv(null); }
      setError({ text: err?.message ?? "Something went wrong. Please try again.", retry: err?.code === "busy" || err?.code === "conversation_full" ? null : t });
      setMsgs((m) => m.slice(0, -1));
      if (err?.code !== "conversation_full") setVal(t);
    } finally { setBusy(false); }
  };

  if (!cfg?.enabled) return null;
  const accent = cfg.appearance.accent;
  const left = cfg.appearance.position === "bottom-left";
  const Icon = ICONS[cfg.appearance.icon] ?? MessageSquare;
  const side: CSSProperties = left ? { left: 24 } : { right: 24 };
  const disabled = cfg.maintenance || full;

  return (
    <>
      <button className="fixed bottom-6 z-[124] w-[60px] h-[60px] rounded-full text-black flex items-center justify-center shadow-[0_14px_34px_-10px_rgba(0,0,0,.6)]"
        style={{ ...side, background: accent }} aria-label={open ? "Close chat" : `Open chat with ${cfg.name}`} aria-expanded={open}
        onClick={() => (open ? setOpen(false) : openChat())}>
        {open ? <X size={24} /> : <Icon size={24} />}
      </button>
      {open && (
        <div className="fixed bottom-24 z-[131] w-[min(400px,calc(100vw-32px))] h-[min(620px,calc(100vh-130px))] bg-bg-2 border border-line border-t-2 rounded-lg flex flex-col overflow-hidden shadow-2xl"
          style={{ ...side, borderTopColor: accent }} role="dialog" aria-label={cfg.name}>
          <div className="p-4 border-b border-line flex items-center gap-3">
            <span className="w-9 h-9 rounded-full flex items-center justify-center text-black shrink-0" style={{ background: accent }}><Icon size={18} /></span>
            <div className="min-w-0"><b className="text-sm block truncate">{cfg.name}</b><small className="text-[11px] text-muted">AI assistant · answers from our booking system</small></div>
            <div className="ml-auto flex items-center gap-1">
              {msgs.length > 0 && <button className="text-[11px] text-muted hover:text-white px-2 py-1 whitespace-nowrap" onClick={newChat}>New chat</button>}
              <button className="text-muted hover:text-white p-1" aria-label="Close chat" onClick={() => setOpen(false)}><X size={18} /></button>
            </div>
          </div>
          <div className="text-[10.5px] text-muted-2 px-4 py-2 bg-bg-3 border-b border-line">
            Please don&apos;t share card details here; payments are only taken on our secure payment page. <Link href="/privacy" className="text-gold">Privacy</Link>
          </div>

          <div ref={bodyRef} className="flex-1 overflow-y-auto p-4 flex flex-col gap-3" aria-live="polite">
            <Bubble who="assistant" accent={accent}>{cfg.maintenance ? cfg.maintenanceMessage : cfg.welcomeMessage}</Bubble>
            {msgs.map((m, i) => (
              <div key={m.id ?? i} className={`flex flex-col gap-2 ${m.role === "user" ? "items-end" : "items-start"}`}>
                {m.text && <Bubble who={m.role} accent={accent}>{m.text}</Bubble>}
                {m.cards.map((c, k) => <CardView key={k} card={c} accent={accent} conv={conv} onSend={send} onNote={(t) => setMsgs((x) => [...x, { role: "assistant", text: t, cards: [], createdAt: new Date().toISOString() }])} />)}
                <span className="text-[10px] text-muted-2">{when(m.createdAt)}</span>
              </div>
            ))}
            {busy && <div className="self-start bg-bg-3 border border-line rounded-lg px-3.5 py-3 flex gap-1" aria-label="The assistant is typing">{[0, 1, 2].map((d) => <span key={d} className="w-1.5 h-1.5 rounded-full bg-muted animate-bounce" style={{ animationDelay: `${d * 150}ms` }} />)}</div>}
            {handover && conv !== undefined && <HandoverForm accent={accent} ensure={ensure} onDone={(t) => { setHandover(false); setMsgs((x) => [...x, { role: "assistant", text: t, cards: [], createdAt: new Date().toISOString() }]); }} onCancel={() => setHandover(false)} />}
          </div>

          {error && (
            <div className="mx-4 mb-2 text-[12.5px] rounded-md border border-[#e0a53a]/40 bg-[#e0a53a]/10 text-[#ecd9b4] px-3 py-2 flex items-center gap-2" role="alert">
              <span className="flex-1">{error.text}</span>
              {error.retry && <button className="underline" onClick={() => send(error.retry!)}>Try again</button>}
              {full && <button className="underline" onClick={newChat}>New chat</button>}
            </div>
          )}
          {!msgs.length && !cfg.maintenance && (
            <div className="flex flex-wrap gap-1.5 px-4 pb-2.5">
              {cfg.suggestions.map((q) => <button key={q} className="text-xs px-3 py-1.5 border rounded-full" style={{ borderColor: `${accent}55`, color: accent }} onClick={() => send(q)}>{q}</button>)}
            </div>
          )}
          {cfg.features.humanHandover && !handover && (
            <div className="px-4 pb-2 flex items-center gap-3 text-[11.5px] text-muted">
              <button className="inline-flex items-center gap-1 hover:text-white" onClick={() => setHandover(true)}><HeartHandshake size={14} /> Speak to our team</button>
              <a href={BRAND.phoneHref} className="inline-flex items-center gap-1 hover:text-white"><Phone size={13} /> {BRAND.phone}</a>
            </div>
          )}
          <form className="flex gap-2 p-3 border-t border-line" onSubmit={(e) => { e.preventDefault(); send(val); }}>
            <input className="flex-1 bg-bg-3 border border-line rounded-full px-4 py-2.5 text-[13px] disabled:opacity-50" placeholder={full ? "Start a new chat to continue" : "Ask about prices, times or your booking…"} value={val}
              onChange={(e) => setVal(e.target.value)} aria-label="Message" maxLength={2000} disabled={disabled} />
            <button className="w-[42px] h-[42px] rounded-full text-black flex items-center justify-center disabled:opacity-50" style={{ background: accent }} aria-label="Send" disabled={disabled || busy || !val.trim()}><Send size={16} /></button>
          </form>
        </div>
      )}
    </>
  );
}

function Bubble({ who, accent, children }: { who: "user" | "assistant"; accent: string; children: React.ReactNode }) {
  return who === "user"
    ? <div className="max-w-[85%] px-3.5 py-2.5 rounded-lg text-[13.5px] text-black self-end whitespace-pre-wrap break-words" style={{ background: accent }}>{children}</div>
    : <div className="max-w-[88%] px-3.5 py-2.5 rounded-lg text-[13.5px] bg-bg-3 border border-line self-start whitespace-pre-wrap break-words">{children}</div>;
}

const box = "w-full max-w-[92%] rounded-lg border border-line bg-bg-3 p-3 text-[13px]";

function CardView({ card, accent, conv, onSend, onNote }: { card: Card; accent: string; conv: Conversation | null; onSend: (t: string) => void; onNote: (t: string) => void }) {
  if (card.type === "slots") {
    const times = card.times.slice(0, 24);
    return (
      <div className={box}>
        <div className="flex items-center gap-2 mb-2 font-semibold"><Clock size={14} /> {card.vehicleName} · {dateLabel(card.date)}</div>
        {times.length ? (
          <div className="flex flex-wrap gap-1.5">
            {times.map((t) => <button key={t.time} className="px-2.5 py-1 rounded-md border text-[12px] hover:bg-white/5" style={{ borderColor: `${accent}66` }}
              onClick={() => onSend(`I'd like ${t.time} on ${dateLabel(card.date)}`)} title={t.state === "on_request" ? "On request: our team confirms" : "Available"}>{t.time}{t.state === "on_request" ? "*" : ""}</button>)}
          </div>
        ) : <p className="text-muted">No times are free that day.</p>}
        {card.times.length > times.length && <p className="text-[11px] text-muted mt-2">And {card.times.length - times.length} later times.</p>}
        {times.some((t) => t.state === "on_request") && <p className="text-[11px] text-muted mt-2">* On request: our team confirms the time.</p>}
      </div>
    );
  }
  if (card.type === "quote") {
    return (
      <div className={box}>
        <div className="font-semibold mb-1">{card.service} · {card.vehicle}</div>
        {card.legs.map((l, i) => (
          <div key={i} className="mt-1.5">
            <div className="text-[11.5px] text-muted">{l.leg === "return" ? "Return · " : l.leg === "outbound" ? "Outbound · " : ""}{dateTime(l.startAt)}{l.routeMiles != null ? ` · about ${Math.round(l.routeMiles)} miles` : ""}</div>
            {l.lines.map((x, k) => <div key={k} className="flex justify-between gap-3"><span className="text-muted">{x.label}</span><span>{pence(x.amountPence)}</span></div>)}
            {!l.available && <p className="text-[#ecd9b4] text-[12px] mt-1">{l.unavailableReason ?? "Not available at that time."}</p>}
          </div>
        ))}
        <div className="flex justify-between gap-3 border-t border-line mt-2 pt-2 font-semibold"><span>Total</span><span style={{ color: accent }}>{pence(card.totalPence)}</span></div>
        {card.depositDuePence < card.totalPence && <div className="flex justify-between gap-3 text-muted"><span>Deposit to secure it</span><span>{pence(card.depositDuePence)}</span></div>}
        <p className="text-[11px] text-muted mt-2">Additional waiting time and mileage from changes on the day may be added after the journey.</p>
      </div>
    );
  }
  if (card.type === "booking") return <BookingCard card={card} accent={accent} conv={conv} onNote={onNote} />;
  if (card.type === "booking_status") {
    return (
      <div className={box}>
        <div className="font-semibold mb-1">Booking {card.reference}</div>
        <div className="text-muted text-[12px] mb-1.5">Status: {card.status.replace(/_/g, " ")} · Payment: {card.paymentStatus.replace(/_/g, " ")}</div>
        {card.legs.map((l) => <div key={l.ref} className="text-[12.5px]">{dateTime(l.startAt)} · {l.pickup}{l.dropoff ? ` → ${l.dropoff}` : ""}</div>)}
        <div className="flex justify-between gap-3 border-t border-line mt-2 pt-2"><span className="text-muted">Paid</span><span>{pence(card.paidPence)} of {pence(card.totalPence)}</span></div>
        {card.balancePence > 0 && <div className="flex justify-between gap-3"><span className="text-muted">Balance</span><span>{pence(card.balancePence)}</span></div>}
      </div>
    );
  }
  if (card.type === "payment_link") {
    return (
      <div className={box}>
        <div className="mb-2">Pay {pence(card.amountPence)} for booking {card.reference} on our secure payment page.</div>
        <a href={card.url} className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-black font-semibold" style={{ background: accent }} rel="noopener">Pay securely</a>
      </div>
    );
  }
  if (card.type === "handover") return <div className={box}><Check size={14} className="inline mr-1" style={{ color: accent }} /> Our team has your request ({card.reference}) and will be in touch.</div>;
  if (card.type === "verify") return <div className={box}>We&apos;ve emailed a 6-digit code to {card.sentTo}. Type it here to see your booking.</div>;
  return null;
}

function BookingCard({ card, accent, conv, onNote }: { card: Extract<Card, { type: "booking" }>; accent: string; conv: Conversation | null; onNote: (t: string) => void }) {
  const s = card.summary;
  const [terms, setTerms] = useState(false);
  const [option, setOption] = useState(card.payOptions[0]?.option ?? null);
  const [state, setState] = useState<{ busy: boolean; error: string | null; done: string | null }>({ busy: false, error: null, done: card.sentReference ?? null });
  const go = async () => {
    if (!conv || !terms || !card.terms.version) return;
    setState({ busy: true, error: null, done: null });
    try {
      const r = await chatService.checkout(conv, { draftId: card.draftId, termsVersion: card.terms.version, paymentOption: card.payNow ? option : null });
      analyticsService.track("chat_checkout");
      if (r.payment.required && r.payment.checkoutUrl) { window.location.href = r.payment.checkoutUrl; return; }
      setState({ busy: false, error: null, done: r.reference });
      onNote(r.message);
    } catch (e) {
      setState({ busy: false, error: e instanceof ApiError ? e.message : "We couldn't continue just now. Please try again.", done: null });
    }
  };
  const row = (k: string, v: string | null) => (v ? <div className="flex justify-between gap-3"><span className="text-muted shrink-0">{k}</span><span className="text-right break-words min-w-0">{v}</span></div> : null);
  return (
    <div className={box}>
      <div className="font-semibold mb-1.5">Your booking summary</div>
      {row("Service", s.service)}{row("Vehicle", s.vehicle)}{row("Pick-up", `${dateLabel(s.date)} at ${s.time}`)}{row("From", s.pickup)}{row("To", s.dropoff)}
      {s.returnDate && row("Return", `${dateLabel(s.returnDate)} at ${s.returnTime}`)}{s.hours ? row("Hours", String(s.hours)) : null}{row("Passengers", String(s.passengers))}
      {row("Lead passenger", `${s.name}, ${s.phone}`)}{row("Email", s.email)}
      <div className="flex justify-between gap-3 border-t border-line mt-2 pt-2 font-semibold"><span>Total</span><span style={{ color: accent }}>{pence(card.totalPence)}</span></div>
      {card.payNow && card.depositDuePence < card.totalPence && <div className="text-muted text-[12px]">Deposit {pence(card.depositDuePence)} secures the booking.</div>}
      {state.done ? <p className="mt-2 text-[12.5px] flex items-center gap-1.5"><Check size={14} style={{ color: accent }} /> Sent as {state.done}</p> : (
        <>
          {card.payNow && card.payOptions.length > 1 && (
            <fieldset className="mt-2 space-y-1"><legend className="text-[12px] text-muted mb-1">How would you like to pay?</legend>
              {card.payOptions.map((o) => <label key={o.option} className="flex items-start gap-2 text-[12.5px]"><input type="radio" name={`pay-${card.draftId}`} className="mt-0.5" checked={option === o.option} onChange={() => setOption(o.option)} />{o.label}</label>)}
            </fieldset>
          )}
          <label className="flex items-start gap-2 mt-2.5 text-[12px]"><input type="checkbox" className="mt-0.5" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
            <span>{card.terms.checkbox} <a href={card.terms.url} target="_blank" rel="noopener" className="text-gold underline">Read the Terms &amp; Conditions</a>. I agree to my details being used to process this booking.</span></label>
          {state.error && <p className="text-[#ecd9b4] text-[12px] mt-2" role="alert">{state.error}</p>}
          <button className="mt-2.5 w-full py-2 rounded-full text-black font-semibold disabled:opacity-50" style={{ background: accent }} disabled={!terms || state.busy || !card.terms.version} onClick={go}>
            {state.busy ? "Please wait…" : card.payNow ? "Continue to secure payment" : "Send booking request"}
          </button>
          <p className="text-[10.5px] text-muted mt-1.5">{card.payNow ? "Your booking is confirmed once payment is received." : "Our team confirms the vehicle, then emails you a secure payment link. It is confirmed once paid."}</p>
        </>
      )}
    </div>
  );
}

function HandoverForm({ accent, ensure, onDone, onCancel }: { accent: string; ensure: () => Promise<Conversation>; onDone: (t: string) => void; onCancel: () => void }) {
  const [f, setF] = useState({ name: "", email: "", phone: "", message: "", consent: false });
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null });
  const input = "w-full bg-bg-2 border border-line rounded-md px-3 py-2 text-[12.5px]";
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!f.name.trim() || (!f.email.trim() && !f.phone.trim())) { setState({ busy: false, error: "Please give your name and an email or phone number." }); return; }
    setState({ busy: true, error: null });
    try {
      const c = await ensure();
      const r = await chatService.handover(c, { name: f.name.trim(), email: f.email.trim() || undefined, phone: f.phone.trim() || undefined, message: f.message.trim() || undefined });
      onDone(r.message);
    } catch (err) { setState({ busy: false, error: err instanceof ApiError ? err.message : "We couldn't send that just now. Please call us." }); }
  };
  return (
    <form className={`${box} space-y-2`} onSubmit={submit}>
      <div className="font-semibold">Speak to our team</div>
      <input className={input} placeholder="Your name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} aria-label="Your name" />
      <input className={input} placeholder="Email" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} aria-label="Email" />
      <input className={input} placeholder="Phone" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} aria-label="Phone" />
      <textarea className={input} rows={2} placeholder="How can we help?" value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} aria-label="Message" />
      <label className="flex items-start gap-2 text-[11.5px]"><input type="checkbox" className="mt-0.5" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} /> I agree to Superluxe contacting me about my enquiry.</label>
      {state.error && <p className="text-[#ecd9b4] text-[12px]" role="alert">{state.error}</p>}
      <div className="flex gap-2">
        <button className="px-4 py-1.5 rounded-full text-black font-semibold disabled:opacity-50" style={{ background: accent }} disabled={state.busy || !f.consent}>{state.busy ? "Sending…" : "Send"}</button>
        <button type="button" className="px-3 py-1.5 text-muted" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
