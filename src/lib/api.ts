/**
 * Client for the Superluxe booking API (the backend's /api/public routes). Used by server components (fleet,
 * services) and by the booking, enquiry and lookup forms in the browser. Set NEXT_PUBLIC_API_URL to the API's
 * address, e.g. https://api.superluxe.uk (it must allow this site in its CORS_ORIGINS).
 */
export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000").replace(/\/+$/, "");

export type FieldError = { path: string; message: string };

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details: FieldError[] = []) {
    super(message);
  }
  /** The message for one form field (e.g. "contact.email"), if the API rejected it. */
  field(path: string) {
    return this.details.find((d) => d.path === path)?.message;
  }
}

const UNREACHABLE = "We couldn't reach our booking system just now. Please try again in a moment, or call us.";

export async function api<T>(path: string, init: RequestInit & { next?: { revalidate?: number | false; tags?: string[] } } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { ...init, headers: { accept: "application/json", ...(init.body ? { "content-type": "application/json" } : {}), ...init.headers } });
  } catch {
    throw new ApiError(0, "network", UNREACHABLE);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const e = body?.error;
    const details: FieldError[] = Array.isArray(e?.details) ? e.details : [];
    const message = e?.code === "validation_error" && details[0] ? details[0].message : e?.message || UNREACHABLE;
    throw new ApiError(res.status, e?.code || "error", message, details);
  }
  return body as T;
}

export const apiPost = <T>(path: string, body: unknown) => api<T>(path, { method: "POST", body: JSON.stringify(body), cache: "no-store" });

