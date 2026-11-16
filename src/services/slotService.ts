import { api } from "@/lib/api";

/**
 * Pick-up times for one vehicle on one day, from the vehicle's live diary in the booking system (the same rules
 * that accept or refuse a booking). 'manual' times are offered on request: staff confirm them.
 */
export type SlotState = "available" | "booked" | "manual" | "unavailable";
export type Slot = { time: string; state: SlotState };

export const fmtDate = (d: Date) => {
  const y = d.getFullYear(), m = d.getMonth() + 1, da = d.getDate();
  return `${y}-${m < 10 ? "0" + m : m}-${da < 10 ? "0" + da : da}`;
};

export const slotService = {
  async daySlots(vehicle: string, date: string, hours: number): Promise<Slot[]> {
    const r = await api<{ slots: { time: string; state: "available" | "on_request" | "booked" | "unavailable" }[] }>(
      `/api/public/vehicles/${encodeURIComponent(vehicle)}/slots?date=${date}&hours=${hours}`, { cache: "no-store" });
    return r.slots.map((s) => ({ time: s.time, state: s.state === "on_request" ? "manual" : s.state }));
  },
};
