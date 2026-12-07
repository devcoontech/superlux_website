import { z } from "zod";

// NOTE: the formal spec (BKG-10) requires email; the client Q&A described it as
// optional. Flagged for confirmation — toggle EMAIL_REQUIRED to switch.
export const EMAIL_REQUIRED = true;

export const enquirySchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  phone: z.string().min(1),
  service: z.string().optional(),
  pickup: z.string().optional(), dest: z.string().optional(),
  date: z.string().optional(), time: z.string().optional(),
  pax: z.number().optional(), luggage: z.number().optional(),
  notes: z.string().optional(),
  consent: z.literal(true),
});
export type EnquiryInput = z.infer<typeof enquirySchema>;
