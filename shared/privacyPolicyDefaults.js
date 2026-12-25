export const DEFAULT_PRIVACY_POLICY = {
  key: "default",
  title: "Privacy Policy",
  subtitle:
    "How LocalSphere collects, protects, and uses account, location, order, messaging, and marketplace data across Bangladesh.",
  effectiveDate: "25 December 2026",
  contactEmail: "projectdatabasenub@gmail.com",
  sections: [
    {
      order: 1,
      title: "Introduction & Scope",
      content:
        "Welcome to LocalSphere. This Privacy Policy explains how we collect, store, use, and protect personal information when guests, customers, shop owners, and administrators browse, register, buy products, book services, run ads, or communicate through our hyperlocal marketplace platform.",
    },
    {
      order: 2,
      title: "Information We Collect",
      content:
        "We collect information you provide directly, including your name, unique email address, phone number, role-specific UID, division/district/upazila/area address, profile photo, shop details, product and service listings, reviews, orders, bookings, uploaded media (images and ad clips), and direct messages. We also store technical session data needed to keep your account signed in securely.",
    },
    {
      order: 3,
      title: "Location & Live Map Services",
      content:
        "Shop owners provide a business location pin so nearby shoppers can discover local shops, products, and services on the Nearby Map, 3D Neighborhood Diorama, and 3D City Explorer. Customers may optionally enable live GPS inside the Find Me feature to view nearby listings around their current area. Customer home addresses remain private and are shared only with the relevant seller to fulfill an order or booking.",
    },
    {
      order: 4,
      title: "Passwords, Email OTP & Account Security",
      content:
        "All account passwords are stored using bcrypt hashing and never in plain text. When resetting a forgotten password, updating your own profile password, or changing an administrator account password, LocalSphere sends a 6-digit one-time verification code (OTP) via Gmail SMTP. Each OTP remains valid for 1 minute; 2 consecutive incorrect OTP entries trigger escalating resend cooldowns (2, 4, 8, 16 minutes). Repeating the same incorrect login password twice triggers a temporary lockout to prevent brute-force attempts.",
    },
    {
      order: 5,
      title: "Orders, Bookings, Subscriptions & Ad Payments",
      content:
        "When you place an order, book a service, purchase a shop owner subscription plan, or launch a promoted ad campaign (including Ads Clips), we retain transaction metadata such as selected plan/campaign, payment method (e.g., bKash, Nagad, Rocket, card, bank), sender payment number, transaction ID, amount, and exact payment timestamp for order fulfillment, dispute resolution, and Admin audit transparency. We never store your mobile banking PIN or card CVV.",
    },
    {
      order: 6,
      title: "Messaging, Live Support & AI Assistant",
      content:
        "Direct buyer-to-seller and Admin messages are stored securely to support real-time inbox notifications and message history (long messages may be compressed for storage efficiency). Live Help Desk support conversations between guests/customers/shop owners and Admin support only text and images and automatically expire and delete 12 hours after creation. Chats with the corner AI Assistant are stored temporarily to guide onboarding and site navigation.",
    },
    {
      order: 7,
      title: "Marketplace Moderation & Data Retention",
      content:
        "New shops, products, services, and ad campaigns submitted by shop owners enter Admin review before appearing publicly. Accounts or listings moved to the banned or Drift List are retained for up to 14 days for appeal or restoration, after which expired records are automatically purged by our cleanup scheduler.",
    },
    {
      order: 8,
      title: "Cookies & Local Storage",
      content:
        "LocalSphere uses secure HTTP-only session cookies to maintain authentication across page refreshes, alongside browser localStorage for non-sensitive preferences such as dark/light theme mode, cart state, guest AI session token, and clip playback preferences. You can clear cookies and local storage anytime through your browser settings.",
    },
    {
      order: 9,
      title: "How We Share Information",
      content:
        "We do not sell your personal information to third-party advertisers. Information is shared only as needed to operate the platform: for example, sharing delivery details with the shop owner fulfilling your order, displaying public shop/product/service listings, sending security OTP emails via SMTP, or linking to third-party Bangladesh courier portals you choose to open.",
    },
    {
      order: 10,
      title: "Your Rights & Policy Updates",
      content:
        "You may update your profile details, change your password via email OTP, manage your shops/listings, review your order and booking history, or contact Admin via Live Support to request account updates or removal. LocalSphere administrators may update this Privacy Policy directly from the Admin Panel as platform features evolve; the effective date at the top reflects the latest revision.",
    },
  ],
};
