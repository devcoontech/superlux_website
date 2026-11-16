# Demo vs Connected — feature status

The website is connected to the Superluxe booking API (`../backend`), the same system the admin dashboard
(`../dashboard`) runs on. Set `NEXT_PUBLIC_API_URL` to the API's address (see `.env.example`).

| Capability | Status | How it works |
|---|---|---|
| Public pages & navigation | ✅ Connected (real) | Server-rendered; service, airport and about copy stays in `src/data` (site content). |
| Fleet (names, categories, capacities, rates, availability labels, photos) | ✅ Connected | Loaded from `/api/public/vehicles` (`src/lib/catalogue.ts`), refreshed every 60 s. Managed in Dashboard > Fleet. |
| Manufacturer scroller & fleet filters | ✅ Connected | Built from the live fleet's brands; logos from `public/assets/logos/brands`. |
| Services in the booking form | ✅ Connected | From `/api/public/event-types` (Dashboard > Services). |
| Optional extras | ✅ Connected | From `/api/public/addons` (Dashboard > Extras). |
| Booking calendar & time slots | ✅ Connected | `/api/public/vehicles/:slug/slots`: the vehicle's real diary, same rules as booking. "On request" vehicles show every time as a request. |
| Pricing | ✅ Connected | `/api/public/journeys/quote`: hours × hourly rate + miles beyond the allowance (£2/mile over 100), route measured on the server. |
| Booking request (5 steps) | ✅ Connected | `/api/public/booking-requests`: saved as a Pending booking (return trips as two legs), customer + owner emailed. Retries never book twice. |
| Price on application ("Other Vehicle") | ✅ Connected | Sent as a quote enquiry (Dashboard > Enquiries). |
| Contact / query forms, unavailable-time enquiry | ✅ Connected | `/api/public/enquiries`. |
| Booking lookup (Manage Booking) | ✅ Connected | `/api/public/bookings/lookup`, by reference + email. Shows status, chauffeur, amounts paid and due. |
| Payments | ✅ Connected (needs Stripe keys) | After staff approve, "Pay securely" opens Stripe Checkout (`/api/public/bookings/pay`); the payment is recorded from Stripe's signed webhook. No card data touches this site. Without Stripe keys the page asks the customer to call. |
| Payment method buttons (Apple/Google Pay, PayPal, Klarna, OneLink) | ⚙️ Preference only | Recorded on the request for the team. What Checkout offers depends on the client's Stripe settings. |
| Address autocomplete | ⚙️ Partial | Airport suggestions only. Routes are measured on the server (OpenStreetMap, or Google from Dashboard > Settings > Maps). |
| Automated emails | ✅ Connected (needs SMTP) | Sent by the API: request received, approved with payment link, confirmed, chauffeur assigned, reminders, receipts. |
| CRM, dispatch, chauffeurs, reporting | ✅ In the admin dashboard | Bookings, Enquiries, Chauffeurs, Calendar, Payments, Reports. |
| AI chatbot | ⚙️ Demo | Rule-based replies with AI disclosure; never confirms bookings or prices. Needs a real assistant and knowledge base. |
| Flight tracking | ❌ Not built | Flight numbers are collected and shown to staff; no live tracking. |
| Analytics / conversion events | ⚙️ Consent-gated stub | `analyticsService`; no provider connected. |
| Cookie consent | ✅ Real (frontend) | Accept / reject; analytics gated on consent. |

**Legend:** ✅ connected · ⚙️ partial or demo (labelled) · ❌ not built
