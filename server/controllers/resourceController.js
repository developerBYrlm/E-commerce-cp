import mongoose from "mongoose";
import Notification from "../models/Notification.js";
import Shop from "../models/Shop.js";
import Category from "../models/Category.js";
import User from "../models/User.js";
import { ensureGeoPointOrFallback, isValidBangladeshLocation, normalizeGeoPoint } from "../utils/bangladeshLocation.js";
import { asyncHandler } from "../utils/asyncHandler.js";

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getEffectivePrice(item) {
  const dp = Number(item.discountPrice);
  const p = Number(item.price || 0);
  if (Number.isFinite(dp) && dp > 0 && dp < p) return dp;
  return Number.isFinite(p) ? p : 0;
}

export function resourceController(Model, { ownerField, populate = "", searchable = ["name", "title", "body"], allowCreate = true } = {}) {
  const scopedFilter = (req) => {
    if (!req.user || req.user.role !== "owner" || !ownerField) return {};
    if (req.method === "GET" && req.query.mine !== "true" && req.query.mine !== "1" && req.query.scope !== "mine") {
      return {};
    }
    if (ownerField === "shop") return { shop: { $in: req.user.shopIds || [] } };
    return { [ownerField]: req.user.id };
  };
  const populateShops = async (req, next) => {
    if (req.user?.role === "owner" && ownerField === "shop") {
      const shops = await Shop.find({ owner: req.user.id }).select("_id");
      req.user.shopIds = shops.map((shop) => shop._id);
    }
    return next();
  };
  return {
    list: asyncHandler(async (req, res) => {
      await populateShops(req, (error) => { if (error) throw error; });
      const isMineQuery = req.query.mine === "true" || req.query.mine === "1" || req.query.scope === "mine";
      const conditions = [];
      const baseScoped = scopedFilter(req);
      if (Object.keys(baseScoped).length) conditions.push(baseScoped);

      if (!isMineQuery) {
        if (Model.modelName === "Shop") conditions.push({ status: "active" });
        if (["Product", "Service"].includes(Model.modelName)) {
          conditions.push({ status: "active" });
          // Resolve active shop scope including any shop-level location/type/verified filters
          const shopScope = [{ status: "active" }];
          if (req.query.district) {
            shopScope.push({ district: new RegExp(`^${escapeRegex(req.query.district.trim())}$`, "i") });
          }
          if (req.query.subDistrict) {
            shopScope.push({ subDistrict: new RegExp(`^${escapeRegex(req.query.subDistrict.trim())}$`, "i") });
          }
          if (req.query.area) {
            shopScope.push({ area: new RegExp(escapeRegex(req.query.area.trim()), "i") });
          }
          if (req.query.verified === "true") {
            const verifiedOwnerIds = await User.find({
              $or: [{ isVerified: true }, { subscriptionPlan: { $in: ["growth", "elite"] } }],
            }).distinct("_id");
            shopScope.push({ $or: [{ verified: true }, { owner: { $in: verifiedOwnerIds } }] });
          }
          const matchingShopIds = await Shop.find({ $and: shopScope }).distinct("_id");
          conditions.push({ shop: { $in: matchingShopIds } });
        }
      }

      if (req.query.shop && mongoose.isValidObjectId(req.query.shop)) {
        conditions.push({ shop: req.query.shop });
      }
      if (req.query.shopType && ["product", "service"].includes(req.query.shopType)) {
        conditions.push({ shopType: req.query.shopType });
      }
      if (req.query.category && mongoose.isValidObjectId(req.query.category)) {
        if (Model.modelName === "Shop") {
          conditions.push({ $or: [{ category: req.query.category }, { categories: req.query.category }] });
        } else {
          conditions.push({ category: req.query.category });
        }
      }
      if (Model.modelName === "Shop") {
        if (req.query.district) {
          conditions.push({ district: new RegExp(`^${escapeRegex(req.query.district.trim())}$`, "i") });
        }
        if (req.query.subDistrict) {
          conditions.push({ subDistrict: new RegExp(`^${escapeRegex(req.query.subDistrict.trim())}$`, "i") });
        }
        if (req.query.area) {
          conditions.push({ area: new RegExp(escapeRegex(req.query.area.trim()), "i") });
        }
        if (req.query.verified === "true") {
          const verifiedOwnerIds = await User.find({
            $or: [{ isVerified: true }, { subscriptionPlan: { $in: ["growth", "elite"] } }],
          }).distinct("_id");
          conditions.push({ $or: [{ verified: true }, { owner: { $in: verifiedOwnerIds } }] });
        }
      }
      if (req.query.type && Model.modelName === "Category" && ["shop", "product", "service", "all"].includes(req.query.type)) {
        conditions.push({ type: { $in: [req.query.type, "all"] } });
      }
      if (req.query.status && ["owner", "admin"].includes(req.user?.role) && isMineQuery) {
        conditions.push({ status: req.query.status });
      }
      if (req.query.minRating !== undefined && Number.isFinite(Number(req.query.minRating))) {
        conditions.push({ rating: { $gte: Number(req.query.minRating) } });
      }
      if (req.query.q) {
        const qClean = String(req.query.q).trim().slice(0, 100);
        if (qClean) {
          const regex = new RegExp(escapeRegex(qClean), "i");
          if (["Product", "Service"].includes(Model.modelName)) {
            conditions.push({
              $or: [
                { name: regex },
                { keywords: regex },
                { description: regex },
              ],
            });
          } else if (Model.modelName === "Shop") {
            conditions.push({
              $or: [
                { name: regex },
                { description: regex },
                { area: regex },
                { subDistrict: regex },
                { district: regex },
              ],
            });
          } else {
            conditions.push({ $text: { $search: qClean } });
          }
        }
      }

      const filter = conditions.length > 1 ? { $and: conditions } : conditions[0] || {};
      const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
      const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 12));

      // Discovery & catalog listings: apply price/sale filters, then explicit sort or proximity/random discovery
      if (!isMineQuery && ["Product", "Service", "Shop"].includes(Model.modelName)) {
        const rawItems = await Model.find(filter).populate(populate);
        const minPrice = req.query.minPrice !== undefined && req.query.minPrice !== "" ? Number(req.query.minPrice) : null;
        const maxPrice = req.query.maxPrice !== undefined && req.query.maxPrice !== "" ? Number(req.query.maxPrice) : null;
        const onSaleOnly = req.query.onSale === "true";
        const negotiableOnly = req.query.negotiable === "true";

        let items = rawItems.filter((item) => {
          if (["Product", "Service"].includes(Model.modelName)) {
            const effPrice = getEffectivePrice(item);
            if (minPrice !== null && Number.isFinite(minPrice) && effPrice < minPrice) return false;
            if (maxPrice !== null && Number.isFinite(maxPrice) && effPrice > maxPrice) return false;
            if (onSaleOnly && !(Number(item.discountPrice) > 0 && Number(item.discountPrice) < Number(item.price || 0))) {
              return false;
            }
            if (negotiableOnly && !item.isNegotiable) return false;
          }
          return true;
        });

        const total = items.length;
        const explicitSort = String(req.query.sort || "").trim();

        if (explicitSort === "price_asc") {
          items.sort((a, b) => getEffectivePrice(a) - getEffectivePrice(b));
        } else if (explicitSort === "price_desc") {
          items.sort((a, b) => getEffectivePrice(b) - getEffectivePrice(a));
        } else if (explicitSort === "rating") {
          items.sort((a, b) => (b.rating || 0) - (a.rating || 0) || (b.reviewCount || 0) - (a.reviewCount || 0));
        } else if (explicitSort === "newest") {
          items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        } else if (req.user && (req.user.area || req.user.subDistrict || req.user.district || (req.user.location?.coordinates?.[0] || req.user.location?.coordinates?.[1]))) {
          // 1. When logged in: sort by user location proximity (Area -> SubDistrict -> District -> Coordinates)
          const userArea = String(req.user.area || "").trim().toLowerCase();
          const userSubDistrict = String(req.user.subDistrict || "").trim().toLowerCase();
          const userDistrict = String(req.user.district || "").trim().toLowerCase();
          const uCoords = req.user.location?.coordinates;

          const scoreItem = (item) => {
            const shopObj = item.shop && typeof item.shop === "object" ? item.shop : item;
            const itemArea = String(shopObj.area || item.area || "").trim().toLowerCase();
            const itemSub = String(shopObj.subDistrict || item.subDistrict || "").trim().toLowerCase();
            const itemDist = String(shopObj.district || item.district || "").trim().toLowerCase();

            let score = 0;
            if (userArea && itemArea && (userArea === itemArea || itemArea.includes(userArea) || userArea.includes(itemArea))) {
              score += 1000;
            }
            if (userSubDistrict && itemSub && (userSubDistrict === itemSub || itemSub.includes(userSubDistrict) || userSubDistrict.includes(itemSub))) {
              score += 500;
            }
            if (userDistrict && itemDist && (userDistrict === itemDist || itemDist.includes(userDistrict) || userDistrict.includes(itemDist))) {
              score += 200;
            }
            const iCoords = shopObj.location?.coordinates || item.location?.coordinates;
            if (
              Array.isArray(uCoords) && uCoords.length === 2 && (uCoords[0] || uCoords[1]) &&
              Array.isArray(iCoords) && iCoords.length === 2 && (iCoords[0] || iCoords[1])
            ) {
              const dLat = ((iCoords[1] - uCoords[1]) * Math.PI) / 180;
              const dLon = ((iCoords[0] - uCoords[0]) * Math.PI) / 180;
              const a =
                Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                Math.cos((uCoords[1] * Math.PI) / 180) * Math.cos((iCoords[1] * Math.PI) / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
              const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
              const distKm = 6371 * c;
              if (distKm < 50) {
                score += Math.max(0, 100 - distKm * 2);
              }
            }
            return score;
          };

          items.sort((a, b) => {
            const diff = scoreItem(b) - scoreItem(a);
            if (diff !== 0) return diff;
            if (req.query.trending === "true") return (b.views || 0) - (a.views || 0);
            if (req.query.popular === "true") return (b.rating || 0) - (a.rating || 0);
            return new Date(b.createdAt) - new Date(a.createdAt);
          });
        } else if (!req.query.q && req.query.trending !== "true" && req.query.popular !== "true") {
          for (let i = items.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [items[i], items[j]] = [items[j], items[i]];
          }
        } else {
          items.sort((a, b) => {
            if (req.query.trending === "true") return (b.views || 0) - (a.views || 0);
            if (req.query.popular === "true") return (b.rating || 0) - (a.rating || 0);
            return new Date(b.createdAt) - new Date(a.createdAt);
          });
        }

        const paginated = items.slice((page - 1) * limit, page * limit);
        return res.json({ items: paginated, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
      }

      const sort = req.query.trending === "true" && ["Product", "Service"].includes(Model.modelName)
        ? { views: -1, rating: -1, createdAt: -1 }
        : req.query.popular === "true" && Model.modelName === "Shop"
          ? { rating: -1, reviewCount: -1, createdAt: -1 }
          : Model.modelName === "Category"
            ? { name: 1 }
            : { createdAt: -1 };
      const [items, total] = await Promise.all([
        Model.find(filter).populate(populate).sort(sort).skip((page - 1) * limit).limit(limit),
        Model.countDocuments(filter),
      ]);
      res.json({ items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
    }),
    get: asyncHandler(async (req, res) => {
      await populateShops(req, (error) => { if (error) throw error; });
      const isObjectId = mongoose.isValidObjectId(req.params.id);
      let identifier;
      if (Model.modelName === "Shop") {
        identifier = isObjectId ? { $or: [{ _id: req.params.id }, { slug: req.params.id }] } : { slug: req.params.id };
      } else if (Model.modelName === "Category") {
        identifier = isObjectId ? { $or: [{ _id: req.params.id }, { slug: req.params.id }] } : { slug: req.params.id };
      } else {
        if (!isObjectId) return res.status(404).json({ message: "Resource not found" });
        identifier = { _id: req.params.id };
      }
      const filter = { ...identifier, ...scopedFilter(req) };
      if ((!req.user || req.user.role === "customer") && Model.modelName === "Shop") filter.status = "active";
      if ((!req.user || req.user.role === "customer") && ["Product", "Service"].includes(Model.modelName)) {
        filter.status = "active";
        filter.shop = { $in: await Shop.find({ status: "active" }).distinct("_id") };
      }
      let item = await Model.findOne(filter).populate(populate);
      if (!item) return res.status(404).json({ message: "Resource not found" });
      if (["Product", "Service"].includes(Model.modelName) && (!req.user || req.user.role === "customer")) {
        const viewedItem = await Model.findOneAndUpdate({ _id: item._id, status: "active" }, { $inc: { views: 1 } }, { new: true }).populate(populate);
        if (viewedItem) item = viewedItem;
        if (req.user?.role === "customer" && Model.modelName === "Product") {
          await req.user.updateOne({ $push: { recentlyViewed: { $each: [item._id], $position: 0, $slice: 30 } } });
        }
      }
      res.json({ item });
    }),
    create: asyncHandler(async (req, res) => {
      if (!allowCreate) return res.status(405).json({ message: "Creation is not supported" });
      await populateShops(req, (error) => { if (error) throw error; });
      if (ownerField === "shop" && req.user.role !== "admin" && !req.user.shopIds.some((id) => id.toString() === String(req.body.shop))) {
        return res.status(403).json({ message: "Choose a shop you own" });
      }
      const ownership = ownerField === "shop" ? {} : ownerField ? { [ownerField]: req.user.id || req.user._id } : {};
      let input = { ...req.body, ...ownership };
      let backfillOwnerProfileLocation = false;
      if (Model.modelName === "Shop" && req.user.role !== "admin") {
        const categories = input.categories || req.user.shopCategories || [];
        if (!Array.isArray(categories) || !categories.length || categories.length > 10 || categories.some((id) => !mongoose.isValidObjectId(id))) return res.status(400).json({ message: "Select between 1 and 10 valid business categories" });
        const validCategories = await Category.countDocuments({ _id: { $in: categories }, type: { $in: ["shop", "all"] } });
        if (validCategories !== new Set(categories.map(String)).size) return res.status(400).json({ message: "Choose valid business categories" });

        // Lock shop location to owner's fixed profile location if complete; otherwise validate input & sync back to profile
        const ownerHasFixedLocation = Boolean(
          req.user.district && req.user.subDistrict && req.user.area && req.user.address?.trim()
        );
        if (ownerHasFixedLocation) {
          input.district = req.user.district;
          input.subDistrict = req.user.subDistrict;
          input.area = req.user.area;
          input.address = req.user.address;
          input.extendedAddress = req.user.extendedAddress || input.extendedAddress || "";
          input.location = ensureGeoPointOrFallback(req.user);
        } else {
          backfillOwnerProfileLocation = true;
        }

        if (!isValidBangladeshLocation(input)) return res.status(400).json({ message: "Choose a valid Bangladesh district and sub-district, then enter your area" });
        if (typeof input.phone !== "string" || !input.phone.trim() || typeof input.address !== "string" || !input.address.trim()) return res.status(400).json({ message: "A primary phone number and full address are required for a business profile" });
        const resolvedGeo = ensureGeoPointOrFallback(input);
        const slug = input.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
        input = {
          ...input,
          owner: req.user.id || req.user._id,
          shopType: ["product", "service"].includes(input.shopType) ? input.shopType : "product",
          categories: [...new Set(categories)],
          category: input.category || categories[0],
          slug: `${slug}-${new mongoose.Types.ObjectId().toString().slice(-6)}`,
          ownerName: req.user.name,
          email: input.email || req.user.email,
          status: "active",
          verified: false,
          followers: [],
          products: [],
          services: [],
          location: resolvedGeo,
          address: { street: input.address || "", city: input.area, region: input.subDistrict, country: "Bangladesh" },
        };
      }
      if (["Product", "Service"].includes(Model.modelName)) {
        if (input.discountPrice !== undefined && input.discountPrice !== "" && input.discountPrice !== null) {
          if (Number(input.discountPrice) >= Number(input.price)) {
            return res.status(400).json({ message: "Discount price must be lower than the regular price" });
          }
          input.discountPrice = Number(input.discountPrice);
        } else {
          delete input.discountPrice;
        }
      }
      if (["Product", "Service"].includes(Model.modelName) && req.user.role !== "admin") {
        input.owner = req.user.id || req.user._id;
        const allowedFields = Model.modelName === "Product"
          ? ["shop", "owner", "name", "description", "category", "images", "keywords", "condition", "price", "isNegotiable", "discount", "discountPrice", "stock", "deliveryAvailable", "offlinePurchase", "status"]
          : ["shop", "owner", "name", "description", "category", "images", "keywords", "price", "isNegotiable", "discount", "discountPrice", "durationMinutes", "serviceArea", "availability", "status"];
        input = Object.fromEntries(Object.entries(input).filter(([key]) => allowedFields.includes(key)));
      }
      if (Model.modelName === "Shop" && req.user.role !== "admin") {
        const allowedFields = ["owner", "name", "shopType", "categories", "category", "description", "logo", "coverImage", "phone", "phoneSecondary", "email", "district", "subDistrict", "area", "extendedAddress", "address", "location", "openingHours", "ownerName", "slug", "verified", "status", "followers", "products", "services"];
        input = Object.fromEntries(Object.entries(input).filter(([key]) => allowedFields.includes(key)));
      }
      const item = await Model.create(input);
      if (Model.modelName === "Shop" && req.user?.id) {
        const userUpdate = { $addToSet: { shops: item._id } };
        if (backfillOwnerProfileLocation) {
          userUpdate.$set = {
            district: item.district,
            subDistrict: item.subDistrict,
            area: item.area,
            address: item.address?.street || "",
            extendedAddress: item.extendedAddress || "",
            location: item.location,
          };
        }
        await mongoose.model("User").findByIdAndUpdate(req.user.id, userUpdate);
      }
      if (Model.modelName === "Product" && item.shop) {
        await Shop.findByIdAndUpdate(item.shop, { $addToSet: { products: item._id } });
        if (req.user?.id) await mongoose.model("User").findByIdAndUpdate(req.user.id, { $addToSet: { products: item._id } });
      }
      if (Model.modelName === "Service" && item.shop) {
        await Shop.findByIdAndUpdate(item.shop, { $addToSet: { services: item._id } });
        if (req.user?.id) await mongoose.model("User").findByIdAndUpdate(req.user.id, { $addToSet: { services: item._id } });
      }
      res.status(201).json({ item });
    }),
    update: asyncHandler(async (req, res) => {
      await populateShops(req, (error) => { if (error) throw error; });
      const changes = { ...req.body };
      for (const key of ["_id", "owner", "author", "customer", "sender", "recipient", "shop"]) delete changes[key];
      if (Model.modelName === "Shop" && req.user.role !== "admin") {
        for (const key of ["status", "verified", "rating", "reviewCount", "followers"]) delete changes[key];
        const categories = changes.categories;
        if (categories !== undefined) {
          if (!Array.isArray(categories) || !categories.length || categories.length > 10) return res.status(400).json({ message: "Select between 1 and 10 business categories" });
          const count = await Category.countDocuments({ _id: { $in: categories }, type: { $in: ["shop", "all"] } });
          if (count !== new Set(categories.map(String)).size) return res.status(400).json({ message: "Choose valid business categories" });
          changes.categories = [...new Set(categories)];
          changes.category = changes.categories[0];
        }
        const current = await Model.findOne({ _id: req.params.id, ...scopedFilter(req) });
        if (!current) return res.status(404).json({ message: "Resource not found or not editable" });
        const ownerHasFixedLocation = Boolean(req.user.district && req.user.subDistrict && req.user.area && req.user.address?.trim());
        if (ownerHasFixedLocation) {
          // Owner business location is fixed to Owner Profile & synced cleanly from Profile Settings
          for (const key of ["district", "subDistrict", "area", "extendedAddress", "address", "location"]) {
            delete changes[key];
          }
          changes.district = req.user.district;
          changes.subDistrict = req.user.subDistrict;
          changes.area = req.user.area;
          changes.extendedAddress = req.user.extendedAddress || "";
          changes.address = {
            street: req.user.address || "",
            city: req.user.area,
            region: req.user.subDistrict,
            country: "Bangladesh",
          };
          changes.location = ensureGeoPointOrFallback(req.user);
        } else {
          if (["district", "subDistrict", "area"].some((key) => changes[key] !== undefined)
            && !isValidBangladeshLocation({ district: changes.district ?? current.district, subDistrict: changes.subDistrict ?? current.subDistrict, area: changes.area ?? current.area })) {
            return res.status(400).json({ message: "Choose a valid Bangladesh district and sub-district, then enter your area" });
          }
          if (changes.area) changes.address = { ...current.address?.toObject?.(), city: changes.area, region: changes.subDistrict ?? current.subDistrict, country: "Bangladesh" };
          if (changes.location !== undefined) {
            const normalized = normalizeGeoPoint(changes.location);
            if (!normalized) return res.status(400).json({ message: "Shop coordinates are invalid" });
            changes.location = normalized;
          } else {
            changes.location = ensureGeoPointOrFallback({
              district: changes.district ?? current.district,
              subDistrict: changes.subDistrict ?? current.subDistrict,
              area: changes.area ?? current.area,
              location: current.location,
            });
          }
          if (typeof changes.address === "string") {
            changes.address = {
              ...current.address?.toObject?.(),
              street: changes.address,
              city: changes.area ?? current.area,
              region: changes.subDistrict ?? current.subDistrict,
              country: "Bangladesh",
            };
          }
        }
        const allowedFields = ["name", "shopType", "categories", "category", "description", "logo", "coverImage", "ownerName", "phone", "phoneSecondary", "email", "district", "subDistrict", "area", "extendedAddress", "address", "location", "openingHours"];
        for (const key of Object.keys(changes)) if (!allowedFields.includes(key)) delete changes[key];
      }
      if (["Product", "Service"].includes(Model.modelName) && req.user.role !== "admin") {
        const allowedFields = Model.modelName === "Product"
          ? ["name", "description", "category", "images", "keywords", "condition", "price", "isNegotiable", "discount", "discountPrice", "stock", "deliveryAvailable", "offlinePurchase"]
          : ["name", "description", "category", "images", "keywords", "price", "isNegotiable", "discount", "discountPrice", "durationMinutes", "serviceArea", "availability", "status"];
        for (const key of Object.keys(changes)) if (!allowedFields.includes(key)) delete changes[key];
      }
      if (["Product", "Service"].includes(Model.modelName) && (changes.discountPrice !== undefined || changes.price !== undefined)) {
        const current = await Model.findOne({ _id: req.params.id, ...scopedFilter(req) }).select("price discountPrice");
        if (!current) return res.status(404).json({ message: "Resource not found or not editable" });
        const discountPrice = changes.discountPrice === undefined ? current.discountPrice : Number(changes.discountPrice);
        const price = changes.price === undefined ? current.price : Number(changes.price);
        if (discountPrice !== undefined && discountPrice !== null && discountPrice !== "" && discountPrice >= price) {
          return res.status(400).json({ message: "Discount price must be lower than the regular price" });
        }
      }
      const item = await Model.findOneAndUpdate({ _id: req.params.id, ...scopedFilter(req) }, { $set: changes }, { new: true, runValidators: true }).populate(populate);
      if (!item) return res.status(404).json({ message: "Resource not found or not editable" });
      res.json({ item });
    }),
    remove: asyncHandler(async (req, res) => {
      await populateShops(req, (error) => { if (error) throw error; });
      const item = await Model.findOneAndDelete({ _id: req.params.id, ...scopedFilter(req) });
      if (!item) return res.status(404).json({ message: "Resource not found or not removable" });
      if (Model.modelName === "Shop") {
        await mongoose.model("User").findByIdAndUpdate(item.owner, { $pull: { shops: item._id } });
        await mongoose.model("Product").deleteMany({ shop: item._id });
        await mongoose.model("Service").deleteMany({ shop: item._id });
      }
      if (Model.modelName === "Product") {
        await Shop.findByIdAndUpdate(item.shop, { $pull: { products: item._id } });
        await mongoose.model("User").findByIdAndUpdate(item.owner || req.user?.id, { $pull: { products: item._id } });
      }
      if (Model.modelName === "Service") {
        await Shop.findByIdAndUpdate(item.shop, { $pull: { services: item._id } });
        await mongoose.model("User").findByIdAndUpdate(item.owner || req.user?.id, { $pull: { services: item._id } });
      }
      res.json({ message: "Resource deleted" });
    }),
    async createNotification({ recipient, type, title, body = "", resource }) {
      return Notification.create({ recipient, type, title, body, resource });
    },
  };
}
