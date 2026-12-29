<div align="center">

# LocalSphere

**Your neighborhood, closer.**  
A modern hyperlocal marketplace bringing nearby shops, products, services, live 3D exploration, instant messaging, and secure local commerce together in one place.

![Version](https://img.shields.io/badge/version-2.4.35-1b3d30?style=flat-square)
![Stack](https://img.shields.io/badge/stack-MERN%20%7C%20Socket.IO%20%7C%20Three.js-0e7490?style=flat-square)
![Node](https://img.shields.io/badge/node-20%2B-339933?style=flat-square)
![Tests](https://img.shields.io/badge/tests-70%2F70%20passing-16a34a?style=flat-square)
![Language](https://img.shields.io/badge/UI-English%20%7C%20%E0%A6%AC%E0%A6%BE%E0%A6%82%E0%A6%B2%E0%A6%BE-2e6e55?style=flat-square)

**Live Demo:** [https://e-commerce-cp.onrender.com](https://e-commerce-cp.onrender.com)  
*(Note: The free-tier hosting server may temporarily sleep or load images, video clips, and maps slowly.)*

</div>

---

## Why LocalSphere?

Finding trustworthy local shops, comparing nearby offers, booking a neighborhood technician, or promoting a small store shouldn't require switching between five different apps.

**LocalSphere** gives communities a single, interactive storefront where:
- **Customers** discover verified local businesses around them, explore products in 3D, buy instantly or book services, chat live with sellers, and track every order.
- **Shop & Service Owners** put their business on the map, showcase short video clips, run targeted local ads, dispatch parcels through Bangladesh courier portals, and grow with fair exposure.
- **Platform Admins** oversee approvals, moderation, payment audit trails, live support, privacy policy updates, and account safety from one unified control hub.

---

## Who Is It For?

| Audience | What You Can Do on LocalSphere |
| :--- | :--- |
| **Everyday Customers** | Browse shops, products & services nearby via **Find Me (Live GPS)** or **Interactive 3D City**, watch promo clips, save wishlists, order with **Buy Now** (`bKash` or `COD`), book services, message sellers instantly, and track orders with printable invoices. |
| **Shop & Service Owners** | Create a storefront pinned on the map, list products & services, manage orders and owner-only delivery charges with multi-select remarks, dispatch via verified courier sites, upgrade plans (**Starter / Growth Pro / Business Elite**), and launch targeted local ads & clips. |
| **Platform Administrators** | Approve or moderate shops/products/services/clips, inspect complete subscription & ad payment histories, recover or purge accounts via the **14-day Drift List**, manage Bangladesh courier sites, answer live **12-hour auto-delete Support Desk** chats, and edit the **Privacy Policy CMS**. |

---

## Core Features & Functions

### 1. Discovery, Maps & 3D Exploration
- **Interactive 3D Neighborhood Diorama & 3D City Metropolis:** Clickable 3D shops, diverse building architectures (22+ buildings), streetlights, traffic signals, moving vehicles with day/night headlights, and filter-based blinking highlights.
- **360° Product Pedestal & 3D Visiting Cards:** Smooth perspective card previews and interactive product inspection modals.
- **Live Leaflet Maps (`Street` & `Satellite`):** Grid, Split, and Map views with smooth transitions, `Near Me` GPS centering, `Fit All` bounds, and Google Maps directions.
- **Find Me (Live GPS):** Discovers nearby shops, products, and services sorted by real-time distance and administrative locality across Bangladesh (Division → District → Upazila → Area).
- **Smart Multi-Entity Search:** Live debounced autocomplete suggestions across shops, products, services, and keywords with category, locality, rating, distance, and effective-discount price filters.

### 2. Core E-Commerce, Checkout & Payments
- **Product Catalog & Discounts:** Single-shop cart safety, wishlist, follow shops, verified purchase ratings/reviews, and exclusive discounted deals showcase.
- **Direct `Buy Now` → Delivery Flow:** Click **`Buy Now`** beside **`Add to cart`** on any product to jump straight to the Delivery Destination checkout section (automatically hidden for owner/admin roles).
- **Cash on Delivery & bKash Checkout:** Server-side price/subtotal calculation, atomic inventory reservation, tokenized bKash checkout & callback verification, automatic reconciliation of stale unpaid orders, and admin full refunds.
- **Owner-Only Delivery Charges & Remarks:** Customers submit delivery addresses; shop owners/admins assign delivery charges with multi-select Bengali/English remarks (locked after order completion/cancellation).
- **Dual Buyer/Seller Order Cards & Printable Invoices:** Full participant details, order status progression, and printable summaries/invoices with seals.

### 3. Services, Bookings & Community
- **Service Listings & Appointments:** Fixed or negotiable pricing, duration estimates, booking lifecycle management, and agreed-price updates.
- **Short-Video Ads Clips Feed:** Vertical 9:16 Reels-style viewer with muted home previews, `hls.js` streaming support, 7 reactions (`like`, `love`, `care`, `haha`, `wow`, `sad`, `angry`), share tracking, and real-time updates for both guests and signed-in users.
- **Community Feed:** Shop announcements, updates, reactions, and discovery stories.

### 4. Real-Time Messaging, Live Support & AI Assistant
- **Instant Inbox Chat (`Socket.IO`):** Single persistent connection, `0ms` optimistic sends, live typing indicators, online/offline presence with `lastSeen`, seen ticks, pinned/archived filters, and automatic unread notification clearing when read.
- **Two-Tier Chat Compression (`zlib`):** Messages over 400 characters compress inline; archived 50-message buckets store as compact `BinData` payloads in MongoDB.
- **12-Hour Live Admin Support Desk:** Direct Guest/Customer/Owner ↔ Admin support chat (text + images) with live Admin presence and automatic 12-hour TTL cleanup.
- **Draggable Bilingual AI Assistant:** Messenger-style movable chat head with bounce physics and persistent position. On first open, it asks whether you prefer **Bangla (`বাংলায় চ্যাট করুন`)** or **English (`Chat in English`)**, guiding account onboarding, shop setup, button/page navigation, and live catalog searches.

### 5. Full Bilingual UI (`EN | বাং`)
- **One-Click Header Switcher:** Toggle the entire interface between **English** and **বাংলা** (`ls_lang` persisted).
- **Verbatim Content Protection:** Owner-authored **ad titles & descriptions**, user chat messages, and AI conversations stay exactly as written (never distorted by UI translation).

### 6. Owner Growth Suite & Admin Governance
- **Subscription Plans:** **Starter (Free)**, **Growth Pro**, and **Business Elite** with blue verified badges (strictly for subscribed owners/shops), bonus ad days (`+7` / `+21`), lower platform commissions, and complete payment audit trails (method, sender number, transaction ID, exact date/time).
- **Targeted Local Ads & Clips:** Launch sponsored campaigns with or without a subscription across 3D map spotlights, search boosts, community feed cards, and clips.
- **Bangladesh Courier Dispatch Hub:** Admin-managed directory of courier portals (Steadfast, Pathao, REDX, Paperfly, eCourier, Delivery Tiger, Sundarban, SA Paribahan, Bangladesh Post) with 1-click order-info copy for dispatch.
- **14-Day Drift List & Moderation:** Ban/restore accounts within a 14-day recovery window, automated scheduled cascade cleanup, resource approval queues, and dynamic **Privacy Policy CMS** editable straight from the Admin sidebar.
- **Animated Dashboard Analytics:** Live KPI cards, smooth curve sales trends, capsule bars, 3D pie breakdowns, and courier metrics.

### 7. Security & Reliability
- **Authentication & Role Access (`RBAC`):** HS256 JWT stored in `HttpOnly`, `SameSite` cookies (never `localStorage`), strict route ownership checks, and unique role-prefixed UIDs (`LS-CUS-*`, `LS-OWN-*`, `LS-ADM-*`).
- **Standardized `+88` Phone Validation:** Fixed blank `+88` prefix with strict 11-digit validation and live red error highlighting across forms.
- **Hardened Email OTP & Lockouts:** 6-digit `crypto.randomInt` OTPs hashed with HMAC-SHA256 (`1-minute` validity). Two consecutive wrong OTPs trigger exponential resend waits (`2m → 4m → 8m → 16m`, capped at `24h`). Two identical wrong passwords trigger matching lockout. Password changes require filling the new password first; profile updates never ask for the current password; admins changing another admin's password require that admin's email OTP.
- **Defense-in-Depth Headers & Sanitization:** Helmet **Content-Security-Policy (CSP)**, HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP/CORP, strict CORS origin allowlist, rate limiting, recursive NoSQL operator/prototype-pollution stripping, and **magic-byte binary signature verification** for image/video uploads.
- **PWA & DevTools Polish:** Valid `manifest.webmanifest`, `robots.txt`, Open Graph tags, accessible form `id`/`name`/`autoComplete` attributes, and zero console errors across automated multi-role audits.

---

## Smart Algorithms Under the Hood

| Feature | Algorithm / Mechanism | Location |
| :--- | :--- | :--- |
| **Fair Discovery Ranking** | Tiered Weighted Fisher–Yates Shuffle (`elite 1.65`, `growth 1.2`, `starter 1.0`) + Round-Robin Anti-Domination Multi-Shop Interleaving | `shared/catalogRanking.js` |
| **Video Clips Feed** | 4-Stage Recommendation Engine with hashtag/topic extraction, 6h TTL session cache, watch/completion/replay telemetry & **Cosine Similarity** | `server/utils/clipsRanking.js` |
| **Location Matching** | Hybrid Geographic Proximity Scoring (Division/District/Upazila/Area weights + GPS coordinates) | `shared/catalogRanking.js`, `frontend/src/utils/proximity.js` |
| **Search & Filters** | Escaped-regex multi-entity query intersecting locality, category, rating & effective discount price | `server/controllers/searchController.js` |
| **Order Workflow** | Frozen Finite-State Machine (role-aware status transitions preventing illegal skips) | `server/utils/orderTransitions.js` |
| **Chat Storage** | Adaptive 2-tier `zlib.deflateRawSync` compression (`>400` chars + 50-message `MessageBucket` BinData) | `server/utils/chatCompression.js` |
| **OTP & Brute-Force Defense** | HMAC-SHA256 OTP + Exponential Backoff (`2^n` min) | `server/utils/securityOtp.js` |
| **Live Bilingual UI** | `WeakMap`-backed `TreeWalker` + `MutationObserver` skipping ads, chats & code nodes | `frontend/src/contexts/LanguageContext.jsx` |

---

## Similar Systems You Can Build With This Architecture

Because LocalSphere combines multi-vendor commerce, live maps, 3D showcases, real-time sockets, fair ranking, bookings, and OTP-secured dashboards, the same foundation adapts directly to:

1. **Hyperlocal Grocery & Food Delivery Platform** — neighborhood restaurants/marts, zone-based delivery charges, live order tracking, and short promo food clips.
2. **On-Demand Home Services & Technician Booking App** — electricians, AC repair, plumbers, cleaners, and tutors with negotiable pricing and appointment calendars.
3. **Neighborhood Pharmacy & Healthcare Directory** — nearby clinics/pharmacies mapped with verified badges, urgent chat, and prescription order requests.
4. **Campus, Residential, or Apartment Community Marketplace** — closed-community buy/sell, hostel food corners, notices, and peer-to-peer messaging.
5. **Multi-Vendor Shopping Mall / District Digital Bazaar** — interactive 3D floors/streets representing real shops, brand spotlights, and subscription tiers.
6. **Artisan, Handmade Crafts & Farmers' Market Collective** — local creators showcasing stories, video reels, and direct buyer-to-maker chat.
7. **B2B Wholesale Supply & Courier Dispatch Hub** — bulk catalog management, owner-level delivery remarks, and multi-courier parcel coordination.
8. **Local Tourism, Events & Experience Marketplace** — guides, rentals, cafés, and attractions discovered via interactive maps and GPS.

---

## Tech Stack

- **Frontend:** React 18, Vite 6, React Router 7, TanStack Query 5, Tailwind CSS 3, daisyUI 4, Framer Motion, Three.js, Leaflet / React-Leaflet, hls.js, Lucide Icons, React Hook Form, React Hot Toast
- **Backend:** Node.js 20+, Express 4, MongoDB / Mongoose 8, Socket.IO 4.8, JWT (`HS256`), bcryptjs, Helmet, CORS, Express Rate Limit, Multer, Nodemailer, Google Auth Library
- **Quality & Tooling:** ESLint 9, Node built-in Test Runner (`70/70` passing), Playwright CDP multi-role audit

---

## Run Locally

### Prerequisites
- **Node.js 20+**
- **MongoDB Atlas** (or local MongoDB replica set)
- Optional integrations: Gmail/SMTP app password, Google OAuth Web Client ID, and bKash Sandbox merchant credentials

### Setup Steps
```bash
# 1. Install dependencies
npm install

# 2. Create your .env file (never commit .env!)
#    Set MONGODB_URI and a unique JWT_SECRET (32+ characters)

# 3. Run backend (port 3320) + frontend (port 5173) together
npm run project
```
Open **`http://localhost:5173`** — Vite automatically proxies `/api` and Socket.IO requests to port `3320`.

### Useful Commands
| Command | Purpose |
| :--- | :--- |
| `npm run project` / `npm run dev` | Start backend + frontend dev servers concurrently |
| `npm run build` | Build optimized production bundle into `frontend/dist/` |
| `npm start` | Start production Express server serving API + `frontend/dist/` |
| `npm test` | Run all 17 automated test suites (`70` tests) |
| `npm run lint` | Run ESLint across the repository |
| `npm run seed:admin` | Provision the initial admin account from `server/userseed.js` |

---

## Environment Variables

| Variable | Required | Purpose |
| :--- | :---: | :--- |
| `PORT` | No | Express API port (default `3320`) |
| `NODE_ENV` | No | Set to `production` when deployed |
| `MONGODB_URI` | **Yes** | MongoDB connection string |
| `MONGODB_DNS_SERVERS` | No | Custom DNS resolver IPs for SRV lookups |
| `JWT_SECRET` | **Yes** | 32+ character secret signing HTTP & Socket.IO sessions |
| `JWT_EXPIRES_IN` | No | Token lifetime (default `7d`) |
| `CLIENT_URL` | No | Comma-separated exact allowed CORS origins |
| `CLIENT_APP_URL` | No | Single frontend origin for verification/payment redirect links |
| `PUBLIC_API_URL` | bKash | Public HTTPS API URL for bKash callbacks |
| `RENDER_EXTERNAL_URL` | Render | Automatically read when deployed on Render |
| `COOKIE_SECURE` | No | Set `true` behind HTTPS |
| `ADMIN_SEED_EMAIL`, `ADMIN_SEED_PASSWORD` | Seed | Initial admin credentials read from `.env` by `server/userseed.js` (never hardcoded) |
| `GOOGLE_CLIENT_ID` / `VITE_GOOGLE_CLIENT_ID` | No | Matching Google OAuth Web Client ID |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` *(or `SMTP_PASSWORD`)* | No | SMTP mail server credentials for OTP & reset emails |
| `MAIL_FROM_NAME`, `MAIL_FROM_EMAIL` *(or `SMTP_FROM`)* | No | Sender display name and address |
| `BKASH_API_BASE_URL`, `BKASH_USERNAME`, `BKASH_PASSWORD`, `BKASH_APP_KEY`, `BKASH_APP_SECRET` | bKash | Server-only bKash merchant credentials |

> **Security Tip:** Never commit `.env`, API keys, SMTP passwords, or merchant secrets to Git. Inject them via your host's environment/secrets manager.

---

## Project Structure

```text
E-commerce CP/
├── frontend/
│   ├── index.html              # App shell, OG tags, PWA manifest link
│   ├── public/                 # manifest.webmanifest, robots.txt, SVG icons
│   └── src/
│       ├── components/         # Navbar, Footer, SearchBar, Maps, Charts, 3D, Chat, Support, AI, Clips, Admin UI
│       ├── contexts/           # AuthContext, CartContext, LiveLocationContext, LanguageContext
│       ├── hooks/              # useApi, useChatSocket
│       ├── i18n/               # Full EN ↔ বাংলা dictionary & splitter
│       ├── pages/              # Home, Collection, Search, Detail, Cart, Auth, Dashboard, Inspect, Clips, City3D, Privacy
│       └── utils/              # proximity, clipsSession, printDocument, verification, currency, imageUrl
├── server/
│   ├── server.js               # Express, Helmet CSP, CORS, Socket.IO, schedulers, static dist serving
│   ├── config/                 # MongoDB connection
│   ├── controllers/            # Auth, Orders, bKash, Search, Clips, Bookings, Chat, Support, AI, Admin, CMS
│   ├── middlewares/            # JWT protect/authorize, NoSQL sanitizer, magic-byte uploads, error handler
│   ├── models/                 # 20 Mongoose schemas with compound & TTL indexes
│   ├── routes/                 # Modular REST routers
│   ├── services/               # Bilingual AI Assistant intent engine
│   ├── sockets/                # Real-time Socket.IO presence, typing & support handlers
│   ├── utils/                  # Ranking, compression, OTP backoff, bKash, FSM, drift cleanup, email
│   └── tests/                  # i18n, Buy Now & AI assistant unit tests
├── shared/                     # Shared ranking, Bangladesh geo/admin data, phone utils, courier/privacy defaults
├── tests/                      # 16 automated unit & integration test suites
├── API.md                      # Endpoint catalog and request/response reference
└── package.json                # Workspace scripts & dependencies
```

---

## Operational Notes

- Build the frontend (`npm run build`) before running `npm start` so Express serves the compiled `frontend/dist/` bundle and API from the same origin.
- `bKash` sandbox/production callbacks require a public HTTPS URL (`PUBLIC_API_URL`) and merchant approval for live transactions.
- Uploaded media is validated by MIME allowlist **and** magic-byte signatures, capped safely, and served with `X-Content-Type-Options: nosniff`.
- Never push personal admin credentials inside `server/userseed.js` — prefer setting `ADMIN_SEED_PASSWORD` via environment variables.

---

<div align="center">

Built by **Team RAiN** · **LocalSphere v2.4.35**  
*Discover Nearby. Support Local.*

</div>
