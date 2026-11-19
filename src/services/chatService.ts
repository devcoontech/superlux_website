import { api, apiPost } from "@/lib/api";

/**
 * The website chat assistant (backend: /api/public/chat). The assistant answers from the booking system through the
 * backend: prices, times and bookings in its replies come with "cards" the backend builds. A conversation is opened
 * once and continued with its token, which only this browser holds.
 */

export type ChatConfig = {
  enabled: boolean; maintenance: boolean; maintenanceMessage: string | null; name: string; welcomeMessage: string; suggestions: string[];
  appearance: { accent: string; position: "bottom-right" | "bottom-left"; icon: "chat" | "concierge" | "car" }; languages: string[];
  features: { booking: boolean; bookingLookup: boolean; humanHandover: boolean };
};

type Line = { label: string; amountPence: number };
export type BookingSummary = { service: string; vehicle: string; pickup: string; dropoff: string | null; date: string; time: string; returnDate: string | null; returnTime: string | null; hours: number | null; passengers: number; name: string; email: string; phone: string };
export type Card =
  | { type: "slots"; vehicle: string; vehicleName: string; date: string; hours: number; times: { time: string; state: "available" | "on_request" }[] }
  | { type: "quote"; service: string; vehicle: string; available: boolean; totalPence: number; depositDuePence: number; paymentMode: string; legs: { leg: string | null; startAt: string; lines: Line[]; routeMiles: number | null; available: boolean; unavailableReason: string | null }[] }
  | { type: "booking"; draftId: string; summary: BookingSummary; totalPence: number; depositDuePence: number; payNow: boolean; payOptions: { option: string; label: string }[]; terms: { version: string | null; checkbox: string; url: string }; sentReference?: string }
  | { type: "booking_status"; reference: string; status: string; paymentStatus: string; legs: { ref: string; startAt: string; pickup: string | null; dropoff: string | null; status: string }[]; totalPence: number; paidPence: number; balancePence: number; canPay: boolean }
  | { type: "payment_link"; reference: string; url: string; amountPence: number; option: string }
  | { type: "handover"; reference: string }
  | { type: "verify"; sentTo: string };

export type ChatMessage = { id?: string; role: "user" | "assistant"; text: string | null; cards: Card[]; createdAt: string };
export type Conversation = { id: string; token: string };
export type CheckoutResult = { reference: string; status: string; payment: { required: boolean; checkoutUrl: string | null; error: string | null }; message: string };

const KEY = "slx_chat";
const headers = (c: Conversation) => ({ "x-chat-token": c.token });

export const chatService = {
  config: () => api<ChatConfig>("/api/public/chat/config", { cache: "no-store" }),
  saved(): Conversation | null {
    try { const c = JSON.parse(localStorage.getItem(KEY) ?? "null"); return c?.id && c?.token ? c : null; } catch { return null; }
  },
  forget: () => localStorage.removeItem(KEY),
  async start(): Promise<Conversation> {
    const r = await apiPost<{ id: string; token: string }>("/api/public/chat/conversations", {});
    const c = { id: r.id, token: r.token };
    localStorage.setItem(KEY, JSON.stringify(c));
    return c;
  },
  history: (c: Conversation) => api<{ messages: ChatMessage[] }>(`/api/public/chat/conversations/${c.id}`, { headers: headers(c), cache: "no-store" }),
  send: (c: Conversation, text: string) =>
    api<{ message: ChatMessage; error: string | null; offerHandover: boolean }>(`/api/public/chat/conversations/${c.id}/messages`, { method: "POST", body: JSON.stringify({ text }), headers: headers(c), cache: "no-store" }),
  checkout: (c: Conversation, body: { draftId: string; termsVersion: string; paymentOption: string | null }) =>
    api<CheckoutResult>(`/api/public/chat/conversations/${c.id}/checkout`, { method: "POST", body: JSON.stringify({ ...body, termsAccepted: true, consent: true }), headers: headers(c), cache: "no-store" }),
  handover: (c: Conversation, body: { name: string; email?: string; phone?: string; message?: string }) =>
    api<{ reference: string; message: string }>(`/api/public/chat/conversations/${c.id}/handover`, { method: "POST", body: JSON.stringify({ ...body, consent: true }), headers: headers(c), cache: "no-store" }),
};
