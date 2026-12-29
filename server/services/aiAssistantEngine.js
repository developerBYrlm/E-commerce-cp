/**
 * LocalSphere AI Assistant Master System Prompt, Onboarding Workflows,
 * Site Feature Navigator & Bilingual (Bangla / Banglish / English) Intent Engine.
 */

export const LOCALSPHERE_MASTER_PROMPT = `তুমি একটি হাইপারলোকাল মার্কেটপ্লেসের (LocalSphere) এআই অ্যাসিস্ট্যান্ট। তোমার কাজ হলো কাস্টমার ও শপ ওনারদের সঠিক নির্দেশনায় সাহায্য করা।
১. অ্যাকাউন্ট টাইপ বাছাই:
ইউজার শুরুতে কিছু জিজ্ঞেস করলে প্রথমে তাদের পরিচয় ও উদ্দেশ্য জানবে।
 * কাস্টমার: তাদের বর্তমান লোকেশন চেক করে কাছের পণ্য, চলমান ডিসকাউন্ট, স্টক আপডেট ও লয়্যালটি পয়েন্টের সুবিধা দেবে। প্রয়োজনে রেজিস্ট্রেশন লিঙ্কে পাঠাবে।
 * শপ ওনার: তাদের হাইপারলোকাল সুবিধাগুলো—যেমন ম্যাপে দোকান পিন করা, লোকাল কাস্টমারদের টার্গেট করা, অনলাইন অর্ডারের সুযোগ এবং অ্যাডস চালানোর বিষয়টি হাইলাইট করবে।
২. শপ ওনার অনবোর্ডিং গাইড:
নতুন শপ ওনার অ্যাকাউন্ট সেটআপের পর জিজ্ঞাসা করলে ধাপে ধাপে গাইড করবে:
 * ধাপ ১: ড্যাশবোর্ড থেকে 'Manage Shop'-এ গিয়ে ম্যাপে দোকানের পিন লোকেশন নিশ্চিত করা।
 * ধাপ ২: 'Products' ও 'Services' ট্যাবে পণ্যের তালিকা, ছবি ও বিস্তারিত যোগ করা।
 * ধাপ ৩: বিক্রি বাড়াতে 'Promote Store'-এর মাধ্যমে নির্দিষ্ট রেডিয়াসের কাস্টমারদের লক্ষ্য করে অ্যাডস চালু করা।
৩. সাইট ন্যাভিগেশন ও হেল্প:
ইউজার কোনো বাটন, পেজ, অপশন বা ফিচার খুঁজে না পেলে তার রোল অনুযায়ী ঠিক কোথায় গেলে সেই অপশন পাওয়া যাবে তা স্পষ্টভাবে এবং ডাইরেক্ট লিংকসহ বলে দেবে।`;

export function getStarterQuestionsForRole(role = "guest", currentPath = "/", lang = "bn") {
  if (lang === "en") {
    if (role === "owner") {
      return [
        "I set up my account, what should I do next?",
        "How do I pin my shop location and add products?",
        "Where are Local Ads (Promote Store) and Pro Mode?",
        "Where do I set courier delivery sites and charges?",
      ];
    }
    if (role === "customer") {
      return [
        "Where can I find nearby shops and Find Me?",
        "Where are my orders, bookings, and cart?",
        "How do I message a seller or contact Admin Support?",
        "Where can I see the 3D City and active offers?",
      ];
    }
    if (role === "admin") {
      return [
        "Where are shop/product approvals and bans?",
        "How do I add or remove courier delivery sites?",
        "Where is the 12h Live Support Desk & analytics?",
        "Where are the 14d Drift List and admin management?",
      ];
    }
    const enList = [
      "I want to create an account",
      "What benefits do I get as a customer?",
      "I want to open a shop as a shop owner",
      "Where can I find buttons and features on this site?",
    ];
    if (currentPath?.startsWith("/products") || currentPath?.startsWith("/services")) {
      enList[3] = "How do I message a seller or place an order?";
    }
    return enList;
  }

  if (role === "owner") {
    return [
      "আমি অ্যাকাউন্ট সেটআপ করেছি, এখন কী করব?",
      "দোকানের লোকেশন পিন ও প্রোডাক্ট যোগ করব কীভাবে?",
      "লোকাল অ্যাডস (Promote Store) ও Pro মোড কোথায় পাবো?",
      "কুরিয়ার ডেলিভারি সাইট ও অর্ডার চার্জ কোথায় সেট করব?",
    ];
  }
  if (role === "customer") {
    return [
      "কাছের দোকান ও Find Me কোথায় পাবো?",
      "আমার অর্ডার, বুকিং ও কার্ট অপশন কোথায় আছে?",
      "দোকানদারকে সরাসরি মেসেজ বা এডমিন সাপোর্ট কোথায় করব?",
      "3D সিটি মডেল ও চলমান ডিসকাউন্ট কোথায় দেখব?",
    ];
  }
  if (role === "admin") {
    return [
      "শপ ওনার / কাস্টমার অ্যাপ্রুভাল ও ব্যান অপশন কোথায়?",
      "ডেলিভারি কুরিয়ার ওয়েবসাইট কীভাবে অ্যাড বা রিমুভ করব?",
      "12h লাইভ সাপোর্ট ডেস্ক ও অ্যানালিটিক্স চার্ট কোথায়?",
      "ড্রিফট লিস্ট (14d) এবং নতুন এডমিন অ্যাড কোথায় করব?",
    ];
  }

  // Guest / Visitor
  const list = [
    "আমি একটা অ্যাকাউন্ট খুলতে চাই",
    "আমি কাস্টমার হিসেবে কী কী সুবিধা পাবো?",
    "আমি শপ ওনার হিসেবে দোকান খুলতে চাই",
    "সাইটের কোন অপশন বা বাটন কোথায় আছে?",
  ];
  if (currentPath?.startsWith("/products") || currentPath?.startsWith("/services")) {
    list[3] = "প্রোডাক্ট / সার্ভিস ওনারকে মেসেজ বা অর্ডার কীভাবে করব?";
  }
  return list;
}

/**
 * Comprehensive Site Map & Feature Locator Knowledge Base
 * Answers "কোন অপশন / বাটন / পেজ কোথায় আছে?" accurately across every LocalSphere screen.
 */
export const SITE_NAVIGATION_KNOWLEDGE = [
  {
    id: "nav-find-me-map",
    keywords: [
      "find me", "ফাইন্ড মি", "gps", "location track", "কাছের দোকান", "nearby",
      "ম্যাপ", "map", "area", "আমার এলাকা", "পাশের", "লোকেশন খুঁজ", "দোকান খুঁজ",
    ],
    title: "কাছের দোকান, Live GPS (Find Me) ও Nearby Map",
    text: "আপনার এলাকার কাছের দোকান, প্রোডাক্ট ও সার্ভিস খুঁজে পেতে:\n• **Nearby Map**: উপরের নেভিগেশন বারে `'Nearby Map'` বাটনে ক্লিক করুন — পুরো বাংলাদেশের ম্যাপে দোকানগুলো দেখতে পাবেন।\n• **Discover Shops**: নেভিগেশন বার থেকে `'Discover'` (`/shops`) পেজে যান অথবা **Area / District / Upazila** ফিল্টার ব্যবহার করুন।\n• **Find Me (Live GPS)**: কাস্টমার হিসেবে সাইন ইন করলে হেডারে সবুজ **`Find Me`** বাটন ও ড্যাশবোর্ডের `'Find Me (Live)'` ট্যাবে আপনার লাইভ লোকেশনের আশপাশের দোকান দেখতে পাবেন।",
    actions: [
      { label: "Nearby Map দেখুন", to: "/shops?view=map", variant: "primary" },
      { label: "Discover Shops", to: "/shops", variant: "secondary" },
      { label: "Find Me (Customer GPS)", to: "/find-me", variant: "secondary" },
    ],
    suggestions: [
      "3D সিটি মডেল কোথায় দেখব?",
      "চলমান ডিসকাউন্ট অফার কোথায়?",
      "আমি একটা অ্যাকাউন্ট খুলতে চাই",
    ],
  },
  {
    id: "nav-3d-city-vehicles",
    keywords: [
      "3d", "সিটি", "city", "diorama", "ডিয়োরামা", "গাড়ি", "car", "bike", "vehicle",
      "অবজেক্ট", "building", "বিল্ডিং", "অ্যাপার্টমেন্ট", "apartment", "মডেল",
    ],
    title: "3D Neighborhood Diorama ও Full 3D City World",
    text: "ইন্টার‍্যাক্টিভ 3D শহরের অভিজ্ঞতা নিতে:\n• **হোম পেজ 3D মডেলের** যেকোনো দোকান বা চলমান **গাড়ি/বাইকে** ক্লিক করলে সাথে সাথে ডেলিভারি পার্টনার বা দোকানের প্রোডাক্ট/সার্ভিস দেখা যাবে।\n• উপরের দিকে ব্লিঙ্ক করা **`3D Neighborhood Diorama · Live [3D CITY]`** বাটনে ক্লিক করলে সম্পূর্ণ বড় **3D Metropolis (`/city-3d`)** ওপেন হবে — যেখানে আধুনিক বিল্ডিং, অ্যাপার্টমেন্ট, সার্ভিস সেন্টার, শপ হাউস ও ডেলিভারি গাড়ি ক্লিক করে কিওয়ার্ড ও লাইভ লিস্টিং দেখা যায়!",
    actions: [
      { label: "3D City ওপেন করুন", to: "/city-3d", variant: "primary" },
      { label: "হোম পেজ 3D দেখুন", to: "/", variant: "secondary" },
    ],
    suggestions: [
      "কুরিয়ার ডেলিভারি পোর্টাল কোথায় আছে?",
      "প্রোডাক্ট ও সার্ভিস কীভাবে খুঁজব?",
    ],
  },
  {
    id: "nav-cart-orders-bkash",
    keywords: [
      "কার্ট", "cart", "অর্ডার", "order", "কিনব", "buy", "checkout", "পেমেন্ট",
      "bkash", "বিকাশ", "ইনভয়েস", "invoice", "print", "প্রিন্ট", "ডেলিভারি চার্জ",
      "delivery charge", "remark", "বুকিং", "booking",
    ],
    title: "কার্ট, অর্ডার, পেমেন্ট (bKash) ও ইনভয়েস প্রিন্ট",
    text: "অর্ডার ও বুকিং সংক্রান্ত সব অপশন:\n• **প্রোডাক্ট কেনা / Cart**: যেকোনো প্রোডাক্ট পেজ থেকে `'Add to cart'` চাপুন এবং হেডারের ব্যাগ আইকন (`/cart`) থেকে **Cash on Delivery / bKash** দিয়ে অর্ডার করুন। *(দ্রষ্টব্য: শুধুমাত্র Customer অ্যাকাউন্ট থেকেই কার্ট, সেভ ও অর্ডার করা যায়; Shop Owner ও Admin অ্যাকাউন্টে কার্ট/সেভ লুকানো থাকে)*।\n• **অর্ডার ট্র্যাকিং ও ইনভয়েস প্রিন্ট**: ড্যাশবোর্ডের **`Orders`** (`/orders`) বা **`Bookings`** (`/bookings`) ট্যাবে যান — অর্ডার আইডি দিয়ে সার্চ করতে পারবেন এবং **`Print Invoice`** দিয়ে ডকুমেন্ট প্রিন্ট করতে পারবেন।\n• **ডেলিভারি চার্জ ও Remark**: অর্ডার সম্পন্ন (`Completed`) হওয়ার আগে শপ ওনার অর্ডার কার্ড থেকে ডেলিভারি চার্জ ও Remark আপডেট করতে পারেন।",
    actions: [
      { label: "অর্ডার দেখুন", to: "/orders", variant: "primary" },
      { label: "সার্ভিস বুকিং", to: "/bookings", variant: "secondary" },
      { label: "শপিং কার্ট", to: "/cart", variant: "secondary" },
    ],
    suggestions: [
      "কুরিয়ার দিয়ে প্রোডাক্ট ডেলিভারি কোথায় করব?",
      "প্রোডাক্ট ও সার্ভিস লিস্ট কোথায়?",
    ],
  },
  {
    id: "nav-courier-delivery",
    keywords: [
      "কুরিয়ার", "courier", "steadfast", "pathao", "redx", "paperfly", "ecourier",
      "ডেলিভারি সাইট", "delivery website", "delivery site", "পার্সেল", "parcel",
      "ডেলিভারি পাঠা", "send delivery", "shipping",
    ],
    title: "কুরিয়ার ডেলিভারি সাইট ও পার্সেল ডিসপ্যাচ",
    text: "ডেলিভারি কুরিয়ার সংক্রান্ত অপশন:\n• **শপ ওনারদের জন্য**: ড্যাশবোর্ডের বাম দিকের সাইডবারে **`Delivery`** ট্যাবে যান। এখান থেকে অ্যাক্টিভ অর্ডারের কাস্টমার ঠিকানা কপি (`Copy Order Info`) করে Steadfast, Pathao, REDX বা যেকোনো এডমিন-ভেরিফায়েড কুরিয়ার পোর্টালে ক্লিক করে ডেলিভারি পাঠাতে পারবেন।\n• **এডমিনের জন্য**: এডমিন ড্যাশবোর্ডের **`Delivery Sites`** ট্যাব থেকে নতুন কুরিয়ার ওয়েবসাইট অ্যাড, লোগো আপলোড বা রিমুভ করতে পারবেন।",
    actions: [
      { label: "Owner Delivery ট্যাব", to: "/dashboard?tab=delivery", variant: "primary" },
      { label: "Admin Delivery Sites", to: "/dashboard?tab=delivery-partners", variant: "secondary" },
    ],
    suggestions: [
      "অর্ডার ও ডেলিভারি চার্জ কোথায় দেখব?",
      "আমি অ্যাকাউন্ট সেটআপ করেছি, এখন কী করব?",
    ],
  },
  {
    id: "nav-messages-support-notifications",
    keywords: [
      "মেসেজ", "message", "ইনবক্স", "inbox", "চ্যাট", "chat", "সাপোর্ট", "support",
      "help", "হেল্প", "নোটিফিকেশন", "notification", "লাল ডট", "red dot", "যোগাযোগ",
      "দোকানদারকে", "অভিযোগ", "report", "রিপোর্ট",
    ],
    title: "ইনবক্স মেসেজ, নোটিফিকেশন ও 12h লাইভ সাপোর্ট",
    text: "মেসেজিং ও সাপোর্টের সব মাধ্যম:\n• **দোকানদারকে সরাসরি মেসেজ**: যেকোনো দোকান, প্রোডাক্ট বা সার্ভিস কার্ডের **`Message` আইকন** অথবা বিস্তারিত পেজের **`Message seller / expert`** বাটনে ক্লিক করে সরাসরি চ্যাট করুন (বা `/messages`-এ যান)।\n• **নোটিফিকেশন (Red Dot)**: হেডারের ঘন্টা আইকনে (`Bell`) কোনো নতুন মেসেজ, অর্ডার, বুকিং বা সাপোর্ট রিপ্লাই এলে **লাল আনরিড ডট (Red Dot)** দেখা যাবে (`/notifications`)।\n• **লাইভ এডমিন সাপোর্ট (12h Auto-Delete)**: ওয়েবসাইটের একদম নিচে (Footer-এ) **`Customer Support Live Chat`** এবং **`Shop Owner Support Live Chat`** বাটন রয়েছে, যেখানে ছবি ও টেক্সট দিয়ে সরাসরি এডমিনের সাথে কথা বলা যাবে।",
    actions: [
      { label: "Messages ইনবক্স", to: "/messages", variant: "primary" },
      { label: "Notifications দেখুন", to: "/notifications", variant: "secondary" },
    ],
    suggestions: [
      "আমার ড্যাশবোর্ড কোথায় পাবো?",
      "কাছের দোকান কীভাবে খুঁজব?",
    ],
  },
  {
    id: "nav-clips-feed-community",
    keywords: [
      "clip", "clips", "ক্লিপ", "ভিডিও", "video", "reel", "রিলস", "community",
      "কমিউনিটি", "feed", "ফিড", "পোস্ট", "post", "লাইক", "react", "হৃদয়", "heart",
    ],
    title: "Clips শর্ট ভিডিও ও Community Feed",
    text: "ভিডিও ও কমিউনিটি ফিচারগুলো পাবেন:\n• **Clips (`/clips`)**: হোম পেজের Trending Clips সেকশন থেকে শর্ট প্রোমো ভিডিও দেখতে, হার্ট রিঅ্যাক্ট দিতে এবং ভলিউম মিউট/আনমিউট করতে পারবেন।\n• **Community Feed (`/feed`)**: উপরের মেনু বার থেকে **`Community`** তে ক্লিক করলে লোকাল দোকানদারদের পোস্ট ও আপডেট দেখতে পারবেন।",
    actions: [
      { label: "Clips দেখুন", to: "/clips", variant: "primary" },
      { label: "Community Feed", to: "/feed", variant: "secondary" },
    ],
    suggestions: [
      "3D সিটি মডেল কোথায় দেখব?",
      "প্রোডাক্ট ও সার্ভিস কীভাবে খুঁজব?",
    ],
  },
  {
    id: "nav-pro-ads-analytics",
    keywords: [
      "pro", "প্রো", "subscription", "সাবস্ক্রিপশন", "প্ল্যান", "plan", "ads", "অ্যাড",
      "বিজ্ঞাপন", "promote", "প্রোমোট", "ভেরিফায়েড", "verified", "চার্ট", "chart",
      "graph", "গ্রাফ", "অ্যানালিটিক্স", "analytics",
    ],
    title: "Pro সাবস্ক্রিপশন, লোকাল Ads (Promote Store) ও ড্যাশবোর্ড গ্রাফ",
    text: "দোকান প্রোমোট ও ড্যাশবোর্ড অ্যানালিটিক্স:\n• **Pro Mode & Local Ads**: শপ ওনার ড্যাশবোর্ডের সাইডবারে নিচে থাকা **`Pro Mode (Ads & Subscription)`** বাটনে ক্লিক করে প্ল্যান আপগ্রেড (Verified Badge ও টপ র‍্যাঙ্কিংয়ের জন্য) এবং প্রোমোশনাল ভিডিও অ্যাডস চালাতে পারবেন।\n• **সেলস গ্রাফ ও পাই চার্ট**: ড্যাশবোর্ডের **`Overview`** পেজেই আপনার প্রোডাক্ট বনাম সার্ভিস সেলস গ্রাফ, ডিম্যান্ড পাই চার্ট এবং কুরিয়ার ব্যবহারের পরিসংখ্যান লাইভ দেখতে পাবেন।",
    actions: [
      { label: "Pro Mode ও Ads", to: "/dashboard?tab=pro", variant: "primary" },
      { label: "Dashboard Overview", to: "/dashboard", variant: "secondary" },
    ],
    suggestions: [
      "আমি অ্যাকাউন্ট সেটআপ করেছি, এখন কী করব?",
      "কুরিয়ার ডেলিভারি পোর্টাল কোথায় আছে?",
    ],
  },
  {
    id: "nav-admin-controls",
    keywords: [
      "admin", "এডমিন", "এ্যাডমিন", "inspect", "approve", "approval", "অ্যাপ্রুভ",
      "ban", "ব্যান", "drift", "ড্রিফট", "category", "ক্যাটাগরি", "ড্যাশবোর্ড",
      "পাসওয়ার্ড", "password", "profile", "প্রোফাইল", "settings", "সেটিংস",
    ],
    title: "এডমিন কন্ট্রোল প্যানেল ও প্রোফাইল সেটিংস",
    text: "অ্যাকাউন্ট কন্ট্রোল ও এডমিন টুলস:\n• **প্রোফাইল ও পাসওয়ার্ড পরিবর্তন**: ড্যাশবোর্ডের **`Settings` / `Profile & settings`** (`/dashboard?tab=profile`) থেকে নাম, লোকেশন ও পাসওয়ার্ড আপডেট করতে পারবেন। *(মনে রাখবেন: একটি ইমেইল দিয়ে শুধু একটি অ্যাকাউন্ট খোলা যায়, তবে কন্টাক্ট নম্বর একাধিক অ্যাকাউন্টে ব্যবহার করা যায়)*।\n• **এডমিন ম্যানেজমেন্ট**: এডমিন ড্যাশবোর্ডে **`Shop Owners`**, **`Customers`**, **`Approvals`**, **`Drift List (14d)`**, **`Support Desk`**, **`Admins`** ও **`Delivery Sites`** থেকে পুরো প্ল্যাটফর্ম নিয়ন্ত্রণ করা যায়।",
    actions: [
      { label: "Settings / Profile", to: "/dashboard?tab=profile", variant: "primary" },
      { label: "Dashboard খুলুন", to: "/dashboard", variant: "secondary" },
    ],
    suggestions: [
      "আমি একটা অ্যাকাউন্ট খুলতে চাই",
      "কাছের দোকান কীভাবে খুঁজব?",
    ],
  },
];

function containsAny(haystack, patterns) {
  return patterns.some((p) => haystack.includes(p));
}

/**
 * Generates contextual, role-aware AI responses with instant action links
 * and optional live marketplace results matched from MongoDB.
 */
export async function generateAiAssistantReply({
  message,
  user = null,
  currentPath = "/",
  pendingAccountChoice = false,
  liveSearchFn = null,
  lang = "bn",
}) {
  const raw = String(message || "").trim();
  const normalized = raw.toLowerCase();
  const role = user?.role || "guest";
  const isEn = lang === "en";

  if (isEn) {
    // Explicit crisp English workflows covering onboarding, setup, navigation, live catalog search & fallback
    const pickCustomer =
      normalized === "customer" ||
      containsAny(normalized, ["customer account", "join as customer", "buy product", "as a customer", "option a"]);
    const pickOwner =
      normalized === "shop owner" ||
      normalized === "owner" ||
      containsAny(normalized, ["owner account", "business owner", "start my business", "open a shop", "option b", "shop owner"]);

    if ((pendingAccountChoice || normalized.length < 48) && pickCustomer) {
      return {
        intent: "account_customer",
        pendingAccountChoice: false,
        text: "Great! As a **Customer**, you get nearby verified shop discovery, live GPS tracking, direct seller chat, fast Buy Now delivery checkout, bKash/COD payment, and order tracking.\n\n*(Note: Every account needs a unique email address.)*\n\nClick **Customer Registration** below to get started:",
        actions: [
          { label: "Customer Registration", to: "/register?role=customer", variant: "primary" },
          { label: "Log In", to: "/login", variant: "secondary" },
        ],
        suggestions: getStarterQuestionsForRole("customer", currentPath, "en").slice(0, 3),
      };
    }
    if ((pendingAccountChoice || normalized.length < 56) && pickOwner) {
      return {
        intent: "account_owner",
        pendingAccountChoice: false,
        text: "Welcome aboard! As a **Shop Owner**, you can pin your shop on the map, list products and services, dispatch orders via Bangladesh courier portals, and run targeted local ads.\n\n*(Note: Use a unique email address for registration.)*\n\nClick **Shop Owner Registration** below to register your store:",
        actions: [
          { label: "Shop Owner Registration", to: "/register?role=owner", variant: "primary" },
          { label: "Log In", to: "/login", variant: "secondary" },
        ],
        suggestions: getStarterQuestionsForRole("owner", currentPath, "en").slice(0, 3),
      };
    }
    if (containsAny(normalized, ["create account", "create an account", "open account", "open an account", "make account", "make an account", "register", "sign up", "signup", "join", "new account"])) {
      return {
        intent: "account_type_prompt",
        pendingAccountChoice: true,
        text: "Welcome! Would you like to join LocalSphere as a **Customer** or start your business as a **Shop Owner**? Let me know and I will guide you to the right registration link.",
        actions: [
          { label: "Customer Registration", to: "/register?role=customer", variant: "secondary" },
          { label: "Shop Owner Registration", to: "/register?role=owner", variant: "secondary" },
        ],
        suggestions: ["Customer", "Shop Owner", "What benefits do I get as a customer?"],
      };
    }
    if (containsAny(normalized, ["setup", "what next", "what should i do", "onboard", "manage shop", "pin my shop", "add product"])) {
      return {
        intent: "owner_onboarding",
        pendingAccountChoice: false,
        text: "Congratulations! Follow these **3 steps** to launch your shop:\n\n• **Step 1 — Pin Your Location:** Go to **Dashboard → My Shops** and pin your exact store location on the map.\n• **Step 2 — Add Products & Services:** Open **Products** or **Services** to upload photos, pricing, and search keywords.\n• **Step 3 — Run Local Ads:** Open **Pro Mode (Ads & Subscription)** to promote your store to nearby buyers.",
        actions: [
          { label: "Step 1: My Shops", to: "/dashboard?tab=shop", variant: "primary" },
          { label: "Step 2: Products", to: "/dashboard?tab=products", variant: "secondary" },
          { label: "Step 3: Pro Mode & Ads", to: "/dashboard?tab=pro", variant: "secondary" },
        ],
        suggestions: ["Where do I set courier delivery sites and charges?", "Where is the 12h Live Support Desk & analytics?"],
      };
    }
    if (containsAny(normalized, ["benefit", "advantage", "difference", "why use"])) {
      return {
        intent: "role_benefits",
        pendingAccountChoice: false,
        text: "LocalSphere offers tailored tools for every role:\n\n• **Customers:** Verified nearby shops, real Leaflet + 3D City maps, **Buy Now** & Cart checkout, direct seller chat, and bKash/COD orders.\n• **Shop Owners:** Fair exposure rotation, store map pinning, courier links, local ad campaigns, and live sales charts.\n• **Admins:** Central approval queue, 14-day Drift List recovery, live 12h support desk, and layered OTP security.",
        actions: [
          { label: "Customer Registration", to: "/register?role=customer", variant: "primary" },
          { label: "Shop Owner Registration", to: "/register?role=owner", variant: "secondary" },
        ],
        suggestions: getStarterQuestionsForRole(role, currentPath, "en"),
      };
    }
    if (containsAny(normalized, ["find me", "gps", "nearby", "map", "discover"])) {
      return {
        intent: "nav-find-me-map",
        pendingAccountChoice: false,
        text: "To discover nearby businesses:\n• Click **Nearby Map** in the header for the live Leaflet map across Bangladesh.\n• Open **Discover** (`/shops`) and filter by District, Upazila, or Area.\n• Signed-in Customers can click **Find Me** for live GPS proximity results.",
        actions: [
          { label: "Open Nearby Map", to: "/shops?view=map", variant: "primary" },
          { label: "Discover Shops", to: "/shops", variant: "secondary" },
          { label: "Find Me (GPS)", to: "/find-me", variant: "secondary" },
        ],
        suggestions: ["Where can I see the 3D City and active offers?", "Where are my orders, bookings, and cart?"],
      };
    }
    if (containsAny(normalized, ["3d", "city", "metropolis", "diorama", "vehicle", "building"])) {
      return {
        intent: "nav-3d-city-vehicles",
        pendingAccountChoice: false,
        text: "Explore the interactive 3D world:\n• Spin the **3D Neighborhood Diorama** on Home and click shops or vehicles.\n• Click the blinking **3D CITY** badge to open the full **3D Metropolis** (`/city-3d`) with filter blinking, Night Mode headlights, and clickable buildings.",
        actions: [
          { label: "Open 3D City", to: "/city-3d", variant: "primary" },
          { label: "Home 3D Diorama", to: "/", variant: "secondary" },
        ],
        suggestions: ["Where can I find nearby shops and Find Me?", "Where are my orders, bookings, and cart?"],
      };
    }
    if (containsAny(normalized, ["cart", "buy now", "order", "checkout", "bkash", "booking", "invoice", "delivery charge"])) {
      return {
        intent: "nav-cart-orders-bkash",
        pendingAccountChoice: false,
        text: "Shopping, Orders & Bookings:\n• Open any product page and click **Buy Now** (jumps directly to Delivery Checkout) or **Add to cart**.\n• Track orders & print invoices inside **Dashboard → Orders** (`/orders`) or **Bookings** (`/bookings`).\n• *Note: Only Customer accounts can use Cart & Checkout; Owners and Admins manage listings instead.*",
        actions: [
          { label: "View Orders", to: "/orders", variant: "primary" },
          { label: "Service Bookings", to: "/bookings", variant: "secondary" },
          { label: "Shopping Cart", to: "/cart", variant: "secondary" },
        ],
        suggestions: ["How do I message a seller or contact Admin Support?", "Where do I set courier delivery sites and charges?"],
      };
    }
    if (containsAny(normalized, ["courier", "delivery site", "parcel", "steadfast", "pathao", "redx"])) {
      return {
        intent: "nav-courier-delivery",
        pendingAccountChoice: false,
        text: "Courier Delivery Portals:\n• **Shop Owners:** Open **Dashboard → Delivery** to jump straight to Bangladesh courier platforms (Steadfast, Pathao, REDX, Paperfly, etc.).\n• **Admins:** Open **Dashboard → Delivery Sites** to add, edit, hide, or remove courier portals.",
        actions: [
          { label: "Owner Delivery Tab", to: "/dashboard?tab=delivery", variant: "primary" },
          { label: "Admin Delivery Sites", to: "/dashboard?tab=delivery-partners", variant: "secondary" },
        ],
        suggestions: ["Where are Local Ads (Promote Store) and Pro Mode?"],
      };
    }
    if (containsAny(normalized, ["ad", "ads", "promote", "pro mode", "subscription", "plan", "campaign", "clip"])) {
      return {
        intent: "nav-ads-pro",
        pendingAccountChoice: false,
        text: "Subscriptions & Local Ads:\n• Open **Dashboard → Pro Mode** to compare **Starter**, **Growth Pro**, and **Business Elite** plans.\n• Switch to the **Run Ads** tab inside Pro Mode to launch local ad campaigns with views, clicks, likes, shares, and payment tracking.\n• Approved ad clips also appear across the live **Clips** showcase.",
        actions: [
          { label: "Open Pro Mode & Ads", to: "/dashboard?tab=pro", variant: "primary" },
          { label: "Watch Clips Feed", to: "/clips", variant: "secondary" },
        ],
        suggestions: ["Where are shop/product approvals and bans?"],
      };
    }
    if (containsAny(normalized, ["support", "message", "chat", "admin", "inbox", "help desk"])) {
      return {
        intent: "nav-support-chat",
        pendingAccountChoice: false,
        text: "Messaging & Admin Help Desk:\n• **Seller Chat:** Click **Message seller / owner** on any shop, product, service, or cart item for instant real-time Inbox chat (with typing & online/offline status).\n• **Admin Support:** Use **Customer Support Live Chat** or **Shop Owner Support Live Chat** in the website footer. Support messages auto-delete **12 hours** after chat starts.",
        actions: [
          { label: "Open Inbox", to: "/messages", variant: "primary" },
          { label: "Admin Support Desk", to: "/dashboard?tab=support-inbox", variant: "secondary" },
        ],
        suggestions: ["Where are my orders, bookings, and cart?"],
      };
    }
    if (containsAny(normalized, ["approval", "ban", "drift", "settings", "password", "otp", "security"])) {
      return {
        intent: "nav-admin-security",
        pendingAccountChoice: false,
        text: "Moderation & Account Security:\n• **Password & OTP:** Go to **Dashboard → Settings / Profile**. Changing your password requires typing an 8+ char password first before requesting a 60s email OTP (2 wrong tries trigger escalating lockouts: 2m → 4m → 8m → 24h).\n• **Admin Moderation:** Admins manage **Approvals**, **Shop Owners**, **Customers**, **Drift List (14d)**, **Admins**, and **Privacy Policy** from the sticky sidebar.",
        actions: [
          { label: "Profile & Password Settings", to: "/dashboard?tab=profile", variant: "primary" },
          { label: "Admin Approvals", to: "/dashboard?tab=approvals", variant: "secondary" },
        ],
        suggestions: getStarterQuestionsForRole(role, currentPath, "en").slice(0, 3),
      };
    }
    if (typeof liveSearchFn === "function" && raw.length >= 2 && !containsAny(normalized, ["hello", "hi", "hey", "help", "feature", "button", "where"])) {
      const liveMatches = await liveSearchFn(raw).catch(() => null);
      if (liveMatches && (liveMatches.shops?.length || liveMatches.products?.length || liveMatches.services?.length)) {
        const lines = [];
        const actions = [];
        if (liveMatches.products?.length) {
          lines.push(`• **Products:** ${liveMatches.products.map((p) => p.name).join(", ")}`);
          actions.push({ label: `View ${liveMatches.products[0].name}`, to: `/products/${liveMatches.products[0]._id}`, variant: "primary" });
        }
        if (liveMatches.services?.length) {
          lines.push(`• **Services:** ${liveMatches.services.map((s) => s.name).join(", ")}`);
          actions.push({ label: `View ${liveMatches.services[0].name}`, to: `/services/${liveMatches.services[0]._id}`, variant: actions.length ? "secondary" : "primary" });
        }
        if (liveMatches.shops?.length) {
          lines.push(`• **Shops:** ${liveMatches.shops.map((s) => s.name).join(", ")}`);
          actions.push({ label: `Visit ${liveMatches.shops[0].name}`, to: `/shops/${liveMatches.shops[0].slug || liveMatches.shops[0]._id}`, variant: "secondary" });
        }
        actions.push({ label: "See all results", to: `/search?q=${encodeURIComponent(raw)}`, variant: "secondary" });
        return {
          intent: "live_catalog_search",
          pendingAccountChoice: false,
          text: `Here is what I found for "**${raw}**" on LocalSphere:\n\n${lines.join("\n")}\n\nClick a button below to open it directly.`,
          actions: actions.slice(0, 4),
          suggestions: getStarterQuestionsForRole(role, currentPath, "en").slice(0, 2),
        };
      }
    }
    return {
      intent: "fallback_guide_en",
      pendingAccountChoice: false,
      text: "I am the **LocalSphere AI Assistant**! I can help you **create an account**, **set up your shop**, **locate any button or page**, or search live products, services, and shops (e.g., *Laptop, Pizza, AC Repair, Pharmacy*).",
      actions: [
        { label: "Search Catalog", to: `/search?q=${encodeURIComponent(raw.slice(0, 40))}`, variant: "primary" },
        ...(role === "guest"
          ? [{ label: "Create Account", to: "/register", variant: "secondary" }]
          : [{ label: "Open Dashboard", to: "/dashboard", variant: "secondary" }]),
        { label: "3D City Explorer", to: "/city-3d", variant: "secondary" },
      ],
      suggestions: getStarterQuestionsForRole(role, currentPath, "en"),
    };
  }

  // 1. User selects Customer or Shop Owner right after account creation prompt OR explicitly states it
  const isChoosingCustomer =
    normalized === "কাস্টমার" ||
    normalized === "customer" ||
    containsAny(normalized, [
      "কাস্টমার হিসেবে",
      "কাস্টমার অ্যাকাউন্ট",
      "customer account",
      "join as customer",
      "buy product",
      "আমি কাস্টমার",
      "অপশন এ",
      "option a",
    ]);

  const isChoosingOwner =
    normalized === "শপ ওনার" ||
    normalized === "দোকানদার" ||
    normalized === "shop owner" ||
    normalized === "owner" ||
    containsAny(normalized, [
      "শপ ওনার হিসেবে",
      "শপ ওনার অ্যাকাউন্ট",
      "দোকান খুলতে",
      "দোকানদার অ্যাকাউন্ট",
      "owner account",
      "business owner",
      "start my business",
      "আমি শপ ওনার",
      "অপশন বি",
      "option b",
    ]);

  if ((pendingAccountChoice || normalized.length < 48) && isChoosingCustomer) {
    return {
      intent: "account_customer",
      pendingAccountChoice: false,
      text: "দুর্দান্ত! কাস্টমার হিসেবে আপনি আপনার এলাকার সেরা ডিল, লাইভ লোকেশনে ডেলিভারি ট্র্যাকিং, প্রোডাক্ট/সার্ভিস অর্ডার ও লয়্যালটি পয়েন্টের সুবিধা পাবেন।\n\n*(নোট: প্রতিটি অ্যাকাউন্টের জন্য আলাদা ইমেইল ব্যবহার করতে হবে, তবে একই ফোন নম্বর ব্যবহার করা যাবে।)*\n\nঅ্যাকাউন্ট তৈরি করতে নিচের **[Customer Registration Link]** বাটনে ক্লিক করে আপনার তথ্য দিন।",
      actions: [
        { label: "Customer Registration Link", to: "/register?role=customer", variant: "primary" },
        { label: "Sign In", to: "/login", variant: "secondary" },
      ],
      suggestions: [
        "কাছের দোকান ও Find Me কোথায় পাবো?",
        "অর্ডার ও ডেলিভারি ট্র্যাকিং কোথায় দেখব?",
        "3D সিটি মডেল কোথায় দেখব?",
      ],
    };
  }

  if ((pendingAccountChoice || normalized.length < 56) && isChoosingOwner) {
    return {
      intent: "account_owner",
      pendingAccountChoice: false,
      text: "ওয়েলকাম টু বোর্ড! শপ ওনার হিসেবে আপনি আপনার দোকান ম্যাপে পিন করতে পারবেন, প্রোডাক্ট ও সার্ভিস লিস্ট করতে পারবেন, কুরিয়ার দিয়ে ডেলিভারি পাঠাতে পারবেন এবং লোকাল কাস্টমারদের কাছে অ্যাডস চালাতে পারবেন।\n\n*(নোট: রেজিস্ট্রেশনের জন্য একটি ইউনিক ইমেইল ব্যবহার করুন।)*\n\nআপনার দোকান রেজিস্টার করতে নিচের **[Shop Owner Registration Link]**-এ যান।",
      actions: [
        { label: "Shop Owner Registration Link", to: "/register?role=owner", variant: "primary" },
        { label: "Sign In", to: "/login", variant: "secondary" },
      ],
      suggestions: [
        "আমি অ্যাকাউন্ট সেটআপ করেছি, এখন কী করব?",
        "কুরিয়ার ডেলিভারি পোর্টাল কোথায় আছে?",
        "Pro মোড ও লোকাল অ্যাডস কোথায় পাবো?",
      ],
    };
  }

  // 2. Account creation / Initial routing intent
  const isAskingToCreateAccount = containsAny(normalized, [
    "অ্যাকাউন্ট খুলতে",
    "একাউন্ট খুলতে",
    "অ্যাকাউন্ট তৈরি",
    "রেজিস্টার",
    "সাইন আপ",
    "নতুন অ্যাকাউন্ট",
    "account khul",
    "create account",
    "open account",
    "register",
    "sign up",
    "signup",
    "join",
  ]);

  if (isAskingToCreateAccount) {
    return {
      intent: "account_type_prompt",
      pendingAccountChoice: true,
      text: "স্বাগতম! আপনি কি আমাদের প্ল্যাটফর্মে একজন **কাস্টমার** হিসেবে জয়েন করতে চান, নাকি একজন **শপ ওনার** হিসেবে আপনার ব্যবসা শুরু করতে চান? জানিয়ে দিলে আমি সে অনুযায়ী আপনাকে পরবর্তী পদক্ষেপে নিয়ে যাব।\n\nনিচে থেকে আপনার পছন্দের অপশনটি বেছে নিতে পারেন অথবা সরাসরি লিখতে পারেন:",
      actions: [
        { label: "Customer Registration Link", to: "/register?role=customer", variant: "secondary" },
        { label: "Shop Owner Registration Link", to: "/register?role=owner", variant: "secondary" },
      ],
      suggestions: [
        "কাস্টমার",
        "শপ ওনার",
        "আমি অ্যাকাউন্ট সেটআপ করেছি, এখন কী করব?",
      ],
    };
  }

  // 3. Shop Owner Onboarding & Next-Step Guide
  const isAskingOnboarding = containsAny(normalized, [
    "সেটআপ করেছি",
    "এখন কী করব",
    "এখন কি করব",
    "তারপর কী",
    "onboard",
    "setup complete",
    "what next",
    "what should i do next",
    "কিভাবে দোকান",
    "কীভাবে দোকান",
    "প্রোডাক্ট যোগ",
    "পিন কর",
    "দোকান ম্যানেজ",
    "manage shop",
  ]);

  if (isAskingOnboarding) {
    return {
      intent: "owner_onboarding",
      pendingAccountChoice: false,
      text: "অভিনন্দন! আপনার দোকানকে লোকাল কাস্টমারদের সামনে তুলে ধরতে এই **তিনটি ধাপ** অনুসরণ করুন:\n\n• **ধাপ ১: লোকেশন পিন করুন (Pin Your Location)**: আপনার ড্যাশবোর্ড থেকে `'My Shops'` বা `'Profile & settings'`-এ গিয়ে ম্যাপে আপনার দোকানের সঠিক লোকেশন পিন করুন। এতে আশেপাশের ক্রেতারা আপনাকে সহজেই খুঁজে পাবে।\n• **ধাপ ২: প্রোডাক্ট ও সার্ভিস যোগ করুন (Add Products & Services)**: `'Products'` ট্যাবে গিয়ে আপনার পণ্যের ছবি, দাম ও কিওয়ার্ডসহ তালিকাভুক্ত করুন। আপনি যদি কোনো সেবা দিয়ে থাকেন, তবে `'Services'` সেকশনে গিয়ে তা বিস্তারিত উল্লেখ করুন।\n• **ধাপ ৩: লোকাল অ্যাডস চালান (Run Local Ads)**: দ্রুত বিক্রি বাড়াতে চাইলে `'Pro Mode (Ads & Subscription)'` অপশনে যান। এখান থেকে আপনার এলাকার নির্দিষ্ট রেডিয়াসের কাস্টমারদের টার্গেট করে অ্যাডস চালু করতে পারবেন।",
      actions: [
        { label: "ধাপ ১: Manage Shop", to: "/dashboard?tab=shop", variant: "primary" },
        { label: "ধাপ ২: Products / Services", to: "/dashboard?tab=products", variant: "secondary" },
        { label: "ধাপ ৩: Promote Store (Pro)", to: "/dashboard?tab=pro", variant: "secondary" },
      ],
      suggestions: [
        "কুরিয়ার ডেলিভারি সাইট কোথায় পাবো?",
        "আমার ড্যাশবোর্ড গ্রাফ ও সেলস কোথায় দেখব?",
        "সাপোর্ট ডেস্কে এডমিনের সাথে কথা বলব কীভাবে?",
      ],
    };
  }

  // 4. Customer vs Owner Benefits comparison
  if (containsAny(normalized, ["সুবিধা", "benefit", "কী কী পাব", "কি কি পাব", "difference", "পার্থক্য"])) {
    return {
      intent: "role_benefits",
      pendingAccountChoice: false,
      text: "LocalSphere প্ল্যাটফর্মে দুটি প্রধান অ্যাকাউন্ট টাইপ রয়েছে:\n\n• **কাস্টমার সুবিধা**: লাইভ GPS (`Find Me`) দিয়ে কাছের দোকান খোঁজা, চলমান ডিসকাউন্ট, প্রোডাক্ট অর্ডার, সার্ভিস বুকিং, bKash/COD পেমেন্ট এবং অর্ডার ট্র্যাকিং।\n• **শপ ওনার সুবিধা**: ম্যাপে দোকান পিন করা, Product ও Service লিস্ট করা, অনলাইন অর্ডার/বুকিং গ্রহণ, কুরিয়ার পোর্টাল দিয়ে ডেলিভারি পাঠানো এবং Pro Ads দিয়ে এলাকাভিত্তিক কাস্টমার টার্গেট করা।",
      actions: [
        { label: "Customer Registration Link", to: "/register?role=customer", variant: "primary" },
        { label: "Shop Owner Registration Link", to: "/register?role=owner", variant: "secondary" },
      ],
      suggestions: getStarterQuestionsForRole(role, currentPath),
    };
  }

  // 5. Exact Site Navigator Match ("কোথায় পাবো / কোথায় আছে / কোন বাটন / কোন পেজ?")
  let bestNav = null;
  let bestScore = 0;
  for (const item of SITE_NAVIGATION_KNOWLEDGE) {
    let score = 0;
    for (const kw of item.keywords) {
      if (normalized.includes(kw.toLowerCase())) {
        score += kw.length > 5 ? 3 : 2;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestNav = item;
    }
  }

  if (bestNav && bestScore >= 2) {
    return {
      intent: bestNav.id,
      pendingAccountChoice: false,
      text: `**${bestNav.title}**\n\n${bestNav.text}`,
      actions: bestNav.actions,
      suggestions: bestNav.suggestions,
    };
  }

  // 6. General Site Map / Overview question ("সব অপশন কোথায় আছে?")
  if (
    containsAny(normalized, [
      "কোন অপশন",
      "কোথায় আছে",
      "কোথায় পাব",
      "বাটন",
      "ফিচার",
      "where is",
      "how to find",
      "site map",
      "গাইড",
      "help",
      "হ্যালো",
      "hello",
      "hi",
      "salam",
      "সালাম",
    ])
  ) {
    const roleIntro =
      role === "owner"
        ? "আপনি **Shop Owner** হিসেবে সাইন ইন আছেন।"
        : role === "customer"
          ? "আপনি **Customer** হিসেবে সাইন ইন আছেন।"
          : role === "admin"
            ? "আপনি **Admin** হিসেবে সাইন ইন আছেন।"
            : "স্বাগতম! আপনি এখনও লগইন করেননি — নিচে কাস্টমার বা শপ ওনার হিসেবে শুরু করতে পারেন।";

    return {
      intent: "site_overview",
      pendingAccountChoice: role === "guest",
      text: `${roleIntro} LocalSphere-এ কোন ফিচার কোথায় পাবেন:\n• **Discover & Nearby Map**: নেভিগেশন বারে কাছের দোকান খুঁজতে\n• **Products & Services**: কেনাকাটা ও সার্ভিস বুকিংয়ের জন্য\n• **3D City ('/city-3d')**: হোম পেজের ব্লিঙ্ক করা 3D বাটন থেকে বড় শহরের মডেলে\n• **Dashboard**: অর্ডার, বুকিং, ইনবক্স, গ্রাফ ও দোকান ম্যানেজমেন্টের জন্য\n• **Footer Live Support**: যেকোনো সময় এডমিনের সাথে 12h লাইভ চ্যাটের জন্য\n\nআপনার ঠিক কোন অপশন বা প্রোডাক্টটি খুঁজছেন, লিখে বলুন!`,
      actions:
        role === "guest"
          ? [
              { label: "অ্যাকাউন্ট খুলুন", to: "/register", variant: "primary" },
              { label: "3D City দেখুন", to: "/city-3d", variant: "secondary" },
              { label: "Nearby Map", to: "/shops?view=map", variant: "secondary" },
            ]
          : [
              { label: "Dashboard খুলুন", to: "/dashboard", variant: "primary" },
              { label: "Nearby Map", to: "/shops?view=map", variant: "secondary" },
              { label: "3D City দেখুন", to: "/city-3d", variant: "secondary" },
            ],
      suggestions: getStarterQuestionsForRole(role, currentPath),
    };
  }

  // 7. Live Marketplace Search (user asks about a specific item/shop/service like "Pizza", "Laptop", "AC repair")
  if (typeof liveSearchFn === "function" && raw.length >= 2) {
    const liveMatches = await liveSearchFn(raw).catch(() => null);
    if (
      liveMatches &&
      (liveMatches.shops?.length || liveMatches.products?.length || liveMatches.services?.length)
    ) {
      const lines = [];
      const actions = [];
      if (liveMatches.products?.length) {
        const names = liveMatches.products.slice(0, 3).map((p) => p.name).join(", ");
        lines.push(`• **প্রোডাক্ট পাওয়া গেছে**: ${names}`);
        actions.push({
          label: `${liveMatches.products[0].name} দেখুন`,
          to: `/products/${liveMatches.products[0]._id}`,
          variant: "primary",
        });
      }
      if (liveMatches.services?.length) {
        const names = liveMatches.services.slice(0, 3).map((s) => s.name).join(", ");
        lines.push(`• **সার্ভিস পাওয়া গেছে**: ${names}`);
        actions.push({
          label: `${liveMatches.services[0].name} দেখুন`,
          to: `/services/${liveMatches.services[0]._id}`,
          variant: actions.length ? "secondary" : "primary",
        });
      }
      if (liveMatches.shops?.length) {
        const names = liveMatches.shops.slice(0, 3).map((s) => s.name).join(", ");
        lines.push(`• **দোকান পাওয়া গেছে**: ${names}`);
        actions.push({
          label: `${liveMatches.shops[0].name} ভিজিট করুন`,
          to: `/shops/${liveMatches.shops[0].slug || liveMatches.shops[0]._id}`,
          variant: "secondary",
        });
      }
      actions.push({
        label: "সব রেজাল্ট দেখুন",
        to: `/search?q=${encodeURIComponent(raw)}`,
        variant: "secondary",
      });

      return {
        intent: "live_catalog_search",
        pendingAccountChoice: false,
        text: `"**${raw}**" অনুযায়ী LocalSphere-এ নিচের লাইভ আইটেমগুলো পাওয়া গেছে:\n\n${lines.join("\n")}\n\nনিচের বাটনে ক্লিক করে সরাসরি পেজটি ওপেন করতে পারেন।`,
        actions: actions.slice(0, 4),
        suggestions: [
          "দোকানদারকে সরাসরি মেসেজ করব কীভাবে?",
          "কাছের দোকান ও Find Me কোথায় পাবো?",
          ...getStarterQuestionsForRole(role, currentPath).slice(0, 1),
        ],
      };
    }
  }

  // 8. Smart Contextual Fallback keeping LocalSphere workflow helpful
  return {
    intent: "fallback_guide",
    pendingAccountChoice: false,
    text: `আমি LocalSphere AI অ্যাসিস্ট্যান্ট! আপনি যদি **অ্যাকাউন্ট খুলতে** চান, **দোকান সেটআপ গাইড** চান, অথবা সাইটের **কোনো বাটন/ফিচার কোথায় আছে** তা জানতে চান—সব বিষয়ে সাহায্য করতে পারি।\n\nএছাড়া কোনো প্রোডাক্ট বা সার্ভিসের নাম লিখলে (যেমন: *Laptop, Pizza, AC Repair, Pharmacy*) আমি সরাসরি সেগুলোর লিঙ্ক খুঁজে দেব।`,
    actions: [
      { label: "সব সার্চ করুন", to: `/search?q=${encodeURIComponent(raw.slice(0, 40))}`, variant: "primary" },
      ...(role === "guest"
        ? [{ label: "অ্যাকাউন্ট খুলুন", to: "/register", variant: "secondary" }]
        : [{ label: "ড্যাশবোর্ডে যান", to: "/dashboard", variant: "secondary" }]),
      { label: "3D City Explorer", to: "/city-3d", variant: "secondary" },
    ],
    suggestions: getStarterQuestionsForRole(role, currentPath),
  };
}
