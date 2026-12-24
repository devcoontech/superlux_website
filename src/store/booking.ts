"use client";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { BookingView } from "@/services/bookingService";

export interface BookingState {
  step: number;
  service: string; journeyType: string;
  pickup: string; pickupPc: string; dest: string; destPc: string;
  /** Stops on the way, in order, each chosen from the address search (point null while typing). */
  stopList: { text: string; point: { lat: number; lng: number } | null }[];
  /** The exact point of the address or airport chosen from the suggestions (null while typing). */
  pickupPoint: { lat: number; lng: number } | null; destPoint: { lat: number; lng: number } | null;
  /** Building name, flat number or instructions for the chauffeur. */
  pickupDetails: string; destDetails: string;
  /** Address search could not be reached, so a typed full address is accepted. */
  addressSearchDown: boolean;
  /** Ticked the Terms & Conditions checkbox. */
  termsAccepted: boolean;
  date: string; time: string; slotState: string; duration: number; returnDate: string; returnTime: string;
  airport: string; terminal: string; flight: string;
  pax: number; lgBags: number; smBags: number; childSeats: number; special: string;
  vehicle: string; extras: string[];
  /** The chosen payment option: deposit, full, klarna or paypal. */
  payMode: string;
  name: string; email: string; phone: string; company: string; notes: string;
  onBehalf: boolean; consent: boolean; reference: string;
  /** The booking as the booking system saved it, shown on the confirmation. */
  result: BookingView | null;
  /** Sent with the request so a retried submit returns the same booking instead of making a second one. */
  requestKey: string;
  set: (patch: Partial<BookingState>) => void;
  reset: () => void;
}

const initial = {
  step: 1, service: "hourly-hire", journeyType: "one-way",
  pickup: "", pickupPc: "", dest: "", destPc: "", stopList: [] as BookingState["stopList"],
  pickupPoint: null as { lat: number; lng: number } | null, destPoint: null as { lat: number; lng: number } | null,
  pickupDetails: "", destDetails: "", addressSearchDown: false, termsAccepted: false,
  date: "", time: "", slotState: "", duration: 2, returnDate: "", returnTime: "",
  airport: "", terminal: "", flight: "",
  pax: 1, lgBags: 0, smBags: 0, childSeats: 0, special: "",
  vehicle: "", extras: [] as string[],
  payMode: "",
  name: "", email: "", phone: "", company: "", notes: "",
  onBehalf: false, consent: false, reference: "", result: null as BookingView | null, requestKey: "",
};

export const useBooking = create<BookingState>()(
  persist(
    (set) => ({
      ...initial,
      set: (patch) => set(patch),
      reset: () => set(initial),
    }),
    // Version 5: a three-step flow with As Directed as the default; an older saved session starts afresh.
    { name: "slx_booking", version: 5, migrate: () => ({ ...initial }) as unknown as BookingState, storage: createJSONStorage(() => sessionStorage) }

  )
);
