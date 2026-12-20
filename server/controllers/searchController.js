import mongoose from "mongoose";
import Shop from "../models/Shop.js";
import Product from "../models/Product.js";
import Service from "../models/Service.js";
import Category from "../models/Category.js";
import User from "../models/User.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { rankCatalogForDiscovery } from "../../shared/catalogRanking.js";
import { getBlockedOwnerIds } from "../utils/accountHelpers.js";

function textFilter(query, fields, isShop = false) {
  const conditions = [];
  const q = String(query.q || "").trim().slice(0, 80);
  if (q) {
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    conditions.push({ $or: fields.map((field) => ({ [field]: { $regex: escaped, $options: "i" } })) });
  }
  if (query.category) {
    if (isShop) {
      conditions.push({ $or: [{ category: query.category }, { categories: query.category }] });
    } else {
      conditions.push({ category: query.category });
    }
  }
  if (query.minRating !== undefined && query.minRating !== "") {
    conditions.push({ rating: { $gte: Number(query.minRating) } });
  }
  return conditions.length > 1 ? { $and: conditions } : conditions[0] || {};
}

function getEffectivePrice(item) {
  const dp = Number(item.discountPrice);
  const p = Number(item.price || 0);
  if (Number.isFinite(dp) && dp > 0 && dp < p) return dp;
  return Number.isFinite(p) ? p : 0;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export const search = asyncHandler(async (req, res) => {
  const { query } = req;
  const hasLat = query.lat !== undefined;
  const hasLng = query.lng !== undefined;
  if (hasLat !== hasLng) return res.status(400).json({ message: "Provide both latitude and longitude" });
  const lat = hasLat ? Number(query.lat) : null;
  const lng = hasLng ? Number(query.lng) : null;
  if (hasLat && (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lng) || Math.abs(lng) > 180)) {
    return res.status(400).json({ message: "Coordinates are invalid" });
  }
  if (query.distance !== undefined && !hasLat) return res.status(400).json({ message: "Distance requires latitude and longitude" });
  if (query.category && !mongoose.isValidObjectId(query.category)) return res.status(400).json({ message: "Category ID is invalid" });
  if (query.minRating !== undefined && query.minRating !== "" && (!Number.isFinite(Number(query.minRating)) || Number(query.minRating) < 0 || Number(query.minRating) > 5)) {
    return res.status(400).json({ message: "Minimum rating must be between 0 and 5" });
  }
  for (const key of ["minPrice", "maxPrice", "distance"]) {
    if (query[key] !== undefined && query[key] !== "" && (!Number.isFinite(Number(query[key])) || Number(query[key]) < 0)) {
      return res.status(400).json({ message: `${key} must be a non-negative number` });
    }
  }
  const minPrice = query.minPrice === undefined || query.minPrice === "" ? undefined : Number(query.minPrice);
  const maxPrice = query.maxPrice === undefined || query.maxPrice === "" ? undefined : Number(query.maxPrice);
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    return res.status(400).json({ message: "Minimum price cannot exceed maximum price" });
  }
  const types = String(query.type || "shop,product,service").split(",").filter(Boolean);
  if (types.some((value) => !["shop", "product", "service"].includes(value))) {
    return res.status(400).json({ message: "Search type must be shop, product, or service" });
  }
  const searchTerm = String(query.q || "").trim().slice(0, 80);
  if (req.user && searchTerm) {
    await req.user.updateOne({
      $push: { searchHistory: { $each: [{ query: searchTerm, searchedAt: new Date() }], $position: 0, $slice: 20 } },
    });
  }

  const locality = {};
  for (const key of ["district", "subDistrict", "area"]) {
    if (typeof query[key] === "string" && query[key].trim()) locality[key] = query[key].trim().slice(0, 100);
  }
  const blockedOwnerIds = await getBlockedOwnerIds(User);
  const shopScope = [{ status: "active", owner: { $nin: blockedOwnerIds } }];
  if (locality.district) {
    shopScope.push({ district: new RegExp(`^${escapeRegex(locality.district)}$`, "i") });
  }
  if (locality.subDistrict) {
    shopScope.push({ subDistrict: new RegExp(`^${escapeRegex(locality.subDistrict)}$`, "i") });
  }
  if (locality.area) {
    shopScope.push({ area: new RegExp(escapeRegex(locality.area), "i") });
  }
  if (query.verified === "true") {
    const verifiedOwners = await User.find({
      $or: [{ isVerified: true }, { subscriptionPlan: { $in: ["growth", "elite"] } }],
    }).distinct("_id");
    shopScope.push({ $or: [{ verified: true }, { owner: { $in: verifiedOwners } }] });
  }
  if (query.location) {
    const location = escapeRegex(String(query.location).trim().slice(0, 80));
    shopScope.push({
      $or: [
        { "address.city": { $regex: location, $options: "i" } },
        { "address.region": { $regex: location, $options: "i" } },
        { district: { $regex: location, $options: "i" } },
        { subDistrict: { $regex: location, $options: "i" } },
        { area: { $regex: location, $options: "i" } },
      ],
    });
  }
  if (hasLat) {
    const maxDistance = Math.min(100_000, Math.max(100, Number(query.distance) || 15_000));
    const nearby = await Shop.find({
      status: "active",
      location: { $near: { $geometry: { type: "Point", coordinates: [lng, lat] }, $maxDistance: maxDistance } },
    }).select("_id").limit(500);
    shopScope.push({ _id: { $in: nearby.map(({ _id }) => _id) } });
  }
  if (query.openNow === "true") {
    const weekday = new Intl.DateTimeFormat("en", { weekday: "long" }).format(new Date()).toLowerCase();
    const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
    const matching = await Shop.find({ $and: shopScope }).select("_id openingHours").limit(1000);
    const openIds = matching.filter((shop) => {
      const hours = shop.openingHours?.[weekday];
      return hours?.open && hours?.close && hours.open <= time && hours.close > time;
    }).map((shop) => shop._id);
    shopScope.push({ _id: { $in: openIds } });
  }

  const searchText = textFilter(query, ["name", "description"], true);
  const shopFilter = { $and: [...shopScope, searchText] };
  const productText = textFilter(query, ["name", "description", "keywords"], false);
  const serviceText = textFilter(query, ["name", "description", "keywords"], false);

  const matchingShopIds = await Shop.find({ $and: shopScope }).distinct("_id");
  const productFilter = { status: "active", shop: { $in: matchingShopIds }, owner: { $nin: blockedOwnerIds }, ...productText };
  const serviceFilter = { status: "active", shop: { $in: matchingShopIds }, owner: { $nin: blockedOwnerIds }, ...serviceText };

  const [shopsRaw, productsRaw, servicesRaw] = await Promise.all([
    types.includes("shop")
      ? Shop.find(shopFilter).populate("category categories", "name").populate("owner", "name avatar isVerified subscriptionPlan").sort({ rating: -1 }).limit(50)
      : [],
    types.includes("product")
      ? Product.find(productFilter).populate({ path: "shop", select: "name slug logo coverImage verified ownerName category district subDistrict area extendedAddress location shopType", populate: { path: "owner", select: "name avatar isVerified subscriptionPlan" } }).populate("owner", "name avatar isVerified subscriptionPlan").populate("category", "name").sort({ createdAt: -1 }).limit(60)
      : [],
    types.includes("service")
      ? Service.find(serviceFilter).populate({ path: "shop", select: "name slug logo coverImage verified ownerName category district subDistrict area extendedAddress location shopType", populate: { path: "owner", select: "name avatar isVerified subscriptionPlan" } }).populate("owner", "name avatar isVerified subscriptionPlan").populate("category", "name").sort({ rating: -1 }).limit(60)
      : [],
  ]);

  const filterByEffectivePrice = (list) => {
    return list.filter((item) => {
      const eff = getEffectivePrice(item);
      if (minPrice !== undefined && eff < minPrice) return false;
      if (maxPrice !== undefined && eff > maxPrice) return false;
      if (query.onSale === "true" && !(Number(item.discountPrice) > 0 && Number(item.discountPrice) < Number(item.price || 0))) {
        return false;
      }
      return true;
    });
  };

  let shops = [...shopsRaw];
  let products = filterByEffectivePrice(productsRaw);
  let services = filterByEffectivePrice(servicesRaw);

  const sortMode = String(query.sort || "").trim();
  if (sortMode === "price_asc") {
    products.sort((a, b) => getEffectivePrice(a) - getEffectivePrice(b));
    services.sort((a, b) => getEffectivePrice(a) - getEffectivePrice(b));
  } else if (sortMode === "price_desc") {
    products.sort((a, b) => getEffectivePrice(b) - getEffectivePrice(a));
    services.sort((a, b) => getEffectivePrice(b) - getEffectivePrice(a));
  } else if (sortMode === "rating") {
    shops.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    products.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    services.sort((a, b) => (b.rating || 0) - (a.rating || 0));
  } else if (sortMode === "newest") {
    shops.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    products.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    services.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  } else {
    shops = rankCatalogForDiscovery(shops, locality?.district || locality?.subDistrict || locality?.area ? locality : req.user);
    products = rankCatalogForDiscovery(products, locality?.district || locality?.subDistrict || locality?.area ? locality : req.user);
    services = rankCatalogForDiscovery(services, locality?.district || locality?.subDistrict || locality?.area ? locality : req.user);
  }
  res.json({ results: { shops, products, services }, counts: { shops: shops.length, products: products.length, services: services.length } });
});

export const suggestions = asyncHandler(async (req, res) => {
  const q = String(req.query.q || "").trim().slice(0, 80);
  const targetType = String(req.query.type || "").trim().toLowerCase();

  const blockedIdsForSuggest = await getBlockedOwnerIds(User);
  const activeShopIdsForSuggest = await Shop.find({ status: "active", owner: { $nin: blockedIdsForSuggest } }).distinct("_id");
  if (!q) {
    const [recentProducts, recentServices, activeCategories] = await Promise.all([
      Product.find({ status: "active", shop: { $in: activeShopIdsForSuggest }, owner: { $nin: blockedIdsForSuggest } })
        .select("name keywords")
        .sort({ createdAt: -1 })
        .limit(8)
        .lean(),
      Service.find({ status: "active", shop: { $in: activeShopIdsForSuggest }, owner: { $nin: blockedIdsForSuggest } })
        .select("name keywords")
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),
      Category.find({}).select("name").limit(6).lean(),
    ]);

    const defaultKeywords = new Set();
    // 1. Add real product names from the database as dynamic keyword suggestions
    for (const p of recentProducts) {
      if (p.name) defaultKeywords.add(p.name);
      for (const kw of p.keywords || []) defaultKeywords.add(kw);
    }
    // 2. Add service names
    if (targetType !== "products") {
      for (const s of recentServices) {
        if (s.name) defaultKeywords.add(s.name);
        for (const kw of s.keywords || []) defaultKeywords.add(kw);
      }
    }
    // 3. Fallback popular keywords
    for (const c of activeCategories) {
      if (c.name) defaultKeywords.add(c.name);
    }
    for (const kw of ["table", "bed", "dress", "furniture", "electronics", "fashion", "repair"]) {
      defaultKeywords.add(kw);
    }

    return res.json({
      items: [],
      recommendedKeywords: [...defaultKeywords].slice(0, 10),
      shops: [],
      products: [],
      services: [],
    });
  }

  const expression = new RegExp(escapeRegex(q), "i");
  const activeShopIds = activeShopIdsForSuggest;

  const [shops, products, services, categories] = await Promise.all([
    Shop.find({
      status: "active",
      owner: { $nin: blockedIdsForSuggest },
      $or: [{ name: expression }, { description: expression }, { district: expression }, { area: expression }],
    })
      .select("name slug logo coverImage shopType district area rating verified")
      .limit(4)
      .lean(),
    Product.find({
      status: "active",
      shop: { $in: activeShopIds },
      $or: [{ name: expression }, { keywords: expression }, { description: expression }],
    })
      .populate("shop", "name slug logo verified")
      .select("name price discountPrice isNegotiable images keywords shop")
      .limit(6)
      .lean(),
    Service.find({
      status: "active",
      shop: { $in: activeShopIds },
      $or: [{ name: expression }, { keywords: expression }, { description: expression }],
    })
      .populate("shop", "name slug logo verified")
      .select("name price isNegotiable images keywords shop")
      .limit(6)
      .lean(),
    Category.find({ name: expression }).select("name type").limit(5).lean(),
  ]);

  // Extract nearby / related keyword suggestions
  const keywordsSet = new Set();

  // 1. Add product names as keyword suggestions whenever they match the query
  for (const p of products) {
    if (p.name && (p.name.toLowerCase().includes(q.toLowerCase()) || q.toLowerCase().includes(p.name.toLowerCase()))) {
      keywordsSet.add(p.name);
    }
    for (const kw of p.keywords || []) {
      if (kw.toLowerCase().includes(q.toLowerCase())) keywordsSet.add(kw);
    }
  }

  // 2. Add service names as keyword suggestions
  if (targetType !== "products") {
    for (const s of services) {
      if (s.name && (s.name.toLowerCase().includes(q.toLowerCase()) || q.toLowerCase().includes(s.name.toLowerCase()))) {
        keywordsSet.add(s.name);
      }
      for (const kw of s.keywords || []) {
        if (kw.toLowerCase().includes(q.toLowerCase())) keywordsSet.add(kw);
      }
    }
  }

  // 3. Add categories
  for (const c of categories) {
    keywordsSet.add(c.name);
  }

  const ALL_PRESET_KEYWORDS = [
    "clothing", "dress", "mens dress", "shirt", "pant", "fashion",
    "construction", "builder", "building construction", "house construction", "building contractor", "civil contractor", "contractor",
    "architectural design", "interior design", "renovation service", "home renovation", "renovation", "masonry service", "masonry", "mason",
    "tiles fitting", "tiles", "painter service", "painter", "painting", "false ceiling", "gypsum", "steel fabrication", "grill",
    "cement", "rod & steel", "rod", "steel", "bricks", "sand & stone", "sand", "building materials", "sanitary ware", "hardware & tools", "hardware",
    "furniture", "furniture service", "furniture repair", "furniture polish", "furniture assembly", "table", "chair", "bed", "sofa", "sofa repair", "sofa cleaning", "wood polish", "custom furniture", "wardrobe", "almirah",
    "electrician", "electric", "wiring", "repair", "handyman",
    "tv", "smart tv", "led tv", "tv repair", "television repair", "tv installation", "tv wall mounting", "cable tv", "dish tv",
    "fridge", "fridge repair", "fridge servicing", "fridge gas refill", "refrigerator", "refrigerator repair", "refrigerator servicing", "deep freezer", "compressor repair",
    "ac repair", "washing machine repair", "oven repair", "microwave repair", "gas stove repair", "geyser repair",
    "water purifier repair", "ips repair", "ups repair", "generator repair", "cctv repair", "cctv installation",
    "fan repair", "water pump repair", "mobile repair", "phone repair", "laptop repair", "computer repair", "printer repair",
    "car service", "car servicing", "car repair", "car maintenance", "car wash", "car detailing", "car oil change", "car ac repair", "auto service",
    "bike service", "bike servicing", "bike repair", "motorcycle servicing", "motorcycle repair", "bike wash", "bike maintenance", "bicycle repair",
    "plumber", "plumbing", "plumbing service", "pipe leakage", "water tank cleaning", "bathroom fitting", "drain cleaning", "sanitary repair",
    "wifi", "wifi service", "broadband", "broadband service", "internet service", "wifi setup", "wifi router", "router", "optical fiber", "lan setup",
    "locksmith", "door lock repair", "watch repair", "shoe repair", "bag repair",
    "cleaning", "beauty", "haircut", "salon", "groceries", "food", "bakery", "delivery", "carpentry", "maintenance",
    "pizza", "burger", "shawarma", "sharma", "sandwich", "pasta", "fries", "fried chicken", "fast food", "snacks", "biryani", "kacchi", "grill", "kebab", "cake", "coffee", "tea", "juice",
    "pet", "cat", "dog", "bird", "pigeon", "parrot", "cockatiel", "lovebird", "budgie", "quail",
    "medicine", "pharmacy", "first aid", "vitamins", "supplements", "saline", "antiseptic", "gastric medicine", "cough syrup", "cold & flu", "inhaler",
    "book", "books", "library", "bookstore", "book shop", "stationery", "notebook", "novel", "textbook", "story book", "islamic books", "academic book", "reading space"
  ];
  for (const kw of ALL_PRESET_KEYWORDS) {
    if (kw.toLowerCase().includes(q.toLowerCase()) || q.toLowerCase().includes(kw.toLowerCase())) {
      keywordsSet.add(kw);
    }
  }

  const unique = new Map();
  for (const [type, values] of [["Shop", shops], ["Product", products], ["Service", services], ["Category", categories]]) {
    for (const value of values) {
      const label = value.name;
      if (!unique.has(label.toLowerCase())) {
        unique.set(label.toLowerCase(), {
          label,
          type,
          id: value._id,
          url: type === "Shop" ? `/shops/${value._id}` : type === "Product" ? `/products/${value._id}` : type === "Service" ? `/services/${value._id}` : `/search?q=${encodeURIComponent(label)}`,
        });
      }
    }
  }

  res.json({
    items: [...unique.values()].slice(0, 10),
    recommendedKeywords: [...keywordsSet].slice(0, 10),
    shops,
    products,
    services,
  });
});
