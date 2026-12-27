import mongoose from "mongoose";
import Order from "../models/Order.js";
import Product from "../models/Product.js";
import Shop from "../models/Shop.js";
import User from "../models/User.js";
import Notification from "../models/Notification.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { canTransitionOrder } from "../utils/orderTransitions.js";
import { createBkashPayment, isBkashConfigured } from "../utils/bkash.js";
import { releaseUnpaidBkashOrder } from "../utils/orderInventory.js";

function idOf(value) {
  if (!value) return "";
  if (typeof value === "object" && value._id) return String(value._id);
  return String(value);
}

async function canAccessOrder(order, user) {
  if (user.role === "admin" || idOf(order.customer) === String(user.id)) return true;
  const shop = order.shop?.owner ? order.shop : await Shop.findById(order.shop).select("owner");
  return user.role === "owner" && idOf(shop?.owner) === String(user.id);
}

const ORDER_POPULATE = [
  {
    path: "shop",
    select: "name slug phone phoneSecondary email ownerName area subDistrict district address extendedAddress owner",
    populate: { path: "owner", select: "name uid email phone" },
  },
  { path: "customer", select: "name uid email phone district subDistrict area address" },
  { path: "items.product" },
];

async function notifyNonAdminOrder(io, payload) {
  const recipientId = idOf(payload?.recipient);
  if (!recipientId) return null;
  const recipientUser = await User.findById(recipientId).select("role").lean();
  if (!recipientUser || recipientUser.role === "admin") return null;
  const notification = await Notification.create({ ...payload, recipient: recipientId });
  io?.to(`user:${recipientId}`).emit("notification:new", notification);
  return notification;
}

export const listOrders = asyncHandler(async (req, res) => {
  const filter = req.user.role === "admin" ? {} : req.user.role === "owner"
    ? { shop: { $in: await Shop.find({ owner: req.user.id }).distinct("_id") } }
    : { customer: req.user.id };
  const limit = req.user.role === "admin" ? Math.min(500, Number(req.query.limit) || 300) : Math.min(200, Number(req.query.limit) || 100);
  const items = await Order.find(filter)
    .populate(ORDER_POPULATE)
    .sort({ createdAt: -1 })
    .limit(limit);
  res.json({ items });
});

export const getOrder = asyncHandler(async (req, res) => {
  const item = await Order.findById(req.params.id).populate(ORDER_POPULATE);
  if (!item) return res.status(404).json({ message: "Order not found" });
  if (!(await canAccessOrder(item, req.user))) return res.status(403).json({ message: "You cannot access this order" });
  res.json({ item });
});

export const updateOrder = asyncHandler(async (req, res) => {
  const item = await Order.findById(req.params.id).populate("shop");
  if (!item) return res.status(404).json({ message: "Order not found" });
  if (!(await canAccessOrder(item, req.user))) return res.status(403).json({ message: "You cannot update this order" });
  const nextStatus = req.body.status;
  if (!canTransitionOrder(item.status, nextStatus, req.user.role)) {
    const status = req.user.role === "customer" ? 403 : 409;
    return res.status(status).json({ message: `Cannot change an order from ${item.status} to ${nextStatus}` });
  }
  if (nextStatus === "cancelled" && item.paymentStatus === "paid") return res.status(409).json({ message: "Paid orders must be refunded before cancellation" });
  if (item.paymentMethod === "bkash" && item.paymentStatus !== "paid") return res.status(409).json({ message: "Wait for bKash payment confirmation before updating this order" });
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const changed = await Order.findOneAndUpdate(
        { _id: item._id, status: item.status },
        { $set: { status: nextStatus } },
        { new: true, runValidators: true, session },
      );
      if (!changed) throw Object.assign(new Error("Order changed concurrently; refresh and try again"), { status: 409 });
      if (nextStatus === "cancelled") {
        for (const line of item.items) {
          await Product.updateOne({ _id: line.product }, { $inc: { stock: line.quantity } }, { session });
        }
      }
      item.status = changed.status;
    });
  } finally {
    await session.endSession();
  }
  try {
    const shortId = String(item._id).slice(-6).toUpperCase();
    const recipientId = req.user.role === "customer" ? item.shop?.owner : item.customer;
    if (recipientId) {
      await notifyNonAdminOrder(req.app.get("io"), {
        recipient: recipientId,
        type: "order",
        title: `Order #${shortId} ${nextStatus}`,
        body: `Order status updated to ${nextStatus}.`,
        resource: item._id,
      });
    }
  } catch (err) {
    console.error("Failed to create order status notification:", err);
  }
  res.json({ item });
});

export const createOrder = asyncHandler(async (req, res) => {
  const { items, fulfillment = "delivery", paymentMethod = "cod", deliveryAddress, deliveryZone } = req.body;
  if (!["delivery", "pickup"].includes(fulfillment)) return res.status(400).json({ message: "Choose delivery or pickup" });
  if (!["cod", "bkash"].includes(paymentMethod)) return res.status(400).json({ message: "Choose a supported payment method" });
  if (paymentMethod === "bkash" && !isBkashConfigured()) return res.status(503).json({ message: "bKash sandbox credentials and PUBLIC_API_URL must be configured" });
  if (fulfillment === "delivery") {
    if (!deliveryAddress || typeof deliveryAddress !== "object") {
      return res.status(400).json({ message: "A valid street address and city are required for delivery" });
    }
    const street = deliveryAddress.street || deliveryAddress.address || "";
    const city = deliveryAddress.city || deliveryAddress.district || "";
    if (typeof street !== "string" || !street.trim() || typeof city !== "string" || !city.trim()
      || street.length > 200 || city.length > 100) {
      return res.status(400).json({ message: "A valid street address and city are required for delivery" });
    }
    deliveryAddress.street = street.trim();
    deliveryAddress.city = city.trim();
  }
  if (!Array.isArray(items) || items.length === 0 || items.length > 50) return res.status(400).json({ message: "An order must contain between 1 and 50 items" });
  const normalized = new Map();
  for (const line of items) {
    if (!mongoose.isValidObjectId(line.product) || !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 100) return res.status(400).json({ message: "Each item needs a valid product and quantity" });
    normalized.set(String(line.product), (normalized.get(String(line.product)) || 0) + line.quantity);
  }
  const session = await mongoose.startSession();
  let order;
  try {
    await session.withTransaction(async () => {
      const ids = [...normalized.keys()];
      const products = await Product.find({ _id: { $in: ids }, status: "active" }).session(session);
      if (products.length !== ids.length) throw Object.assign(new Error("One or more products are no longer available"), { status: 400 });
      const shopIds = new Set(products.map((product) => String(product.shop)));
      if (shopIds.size !== 1) throw Object.assign(new Error("Checkout items must be from a single shop"), { status: 400 });
      const shop = await Shop.findOne({ _id: products[0].shop, status: "active" }).session(session);
      if (!shop) throw Object.assign(new Error("Shop is not available"), { status: 400 });
      let subtotal = 0;
      const orderItems = [];
      for (const product of products) {
        const quantity = normalized.get(String(product._id));
        if (fulfillment === "delivery" && !product.deliveryAvailable) throw Object.assign(new Error(`${product.name} is available for pickup only`), { status: 400 });
        const updated = await Product.findOneAndUpdate(
          { _id: product._id, stock: { $gte: quantity }, status: "active" },
          { $inc: { stock: -quantity, soldCount: quantity } }, { new: true, session },
        );
        if (!updated) throw Object.assign(new Error(`${product.name} does not have enough stock`), { status: 409 });
        const unitPrice = Math.round(product.price * (1 - product.discount / 100) * 100) / 100;
        subtotal = Math.round((subtotal + unitPrice * quantity) * 100) / 100;
        orderItems.push({ product: product._id, name: product.name, quantity, unitPrice });
      }
      const deliveryCharge = 0;
      const deliveryChargeStatus = fulfillment === "delivery" ? "pending" : "not_applicable";
      const total = subtotal;
      [order] = await Order.create([{
        customer: req.user.id, shop: products[0].shop, items: orderItems, subtotal,
        deliveryCharge, deliveryChargeStatus, deliveryChargeRemark: "", deliveryZone: deliveryZone ? String(deliveryZone).slice(0, 80) : "", total,
        fulfillment, paymentMethod, deliveryAddress,
        ...(paymentMethod === "bkash" ? { paymentStatus: "processing" } : {}),
      }], { session });
    });
  } finally {
    await session.endSession();
  }
  const shop = await Shop.findById(order.shop).select("owner");
  if (paymentMethod === "bkash") {
    const callback = new URL("/api/payments/bkash/callback", process.env.PUBLIC_API_URL);
    callback.searchParams.set("orderId", order.id);
    try {
      const payment = await createBkashPayment({
        amount: order.subtotal,
        invoice: `LS-${order.id}`,
        callbackURL: callback.toString(),
      });
      order.bkashPaymentId = payment.paymentId;
      await order.save();
      return res.status(201).json({ item: order, redirectUrl: payment.checkoutURL, message: "Continue to bKash to complete payment" });
    } catch (error) {
      await releaseUnpaidBkashOrder(order._id);
      throw error;
    }
  }
  if (shop?.owner) {
    await notifyNonAdminOrder(req.app.get("io"), {
      recipient: shop.owner,
      type: "order",
      title: "New order",
      body: `Order total BDT ${order.subtotal.toFixed(2)}`,
      resource: order._id,
    });
  }
  res.status(201).json({ item: order, message: "Order placed" });
});

export function canModifyOrderDeliveryCharge(order) {
  if (!order || order.fulfillment !== "delivery") return false;
  return !["completed", "cancelled"].includes(order.status);
}

export const updateOrderDeliveryCharge = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id).populate(ORDER_POPULATE);
  if (!order) return res.status(404).json({ message: "Order not found" });

  const ownerId = idOf(order.shop?.owner);
  const isOwnerOrAdmin = req.user.role === "admin" || (req.user.role === "owner" && Boolean(ownerId) && ownerId === String(req.user.id));
  if (!isOwnerOrAdmin) {
    return res.status(403).json({ message: "Only the shop owner or admin can set or update delivery charges" });
  }
  if (order.fulfillment !== "delivery") {
    return res.status(400).json({ message: "Pickup orders do not have a delivery charge" });
  }
  if (!canModifyOrderDeliveryCharge(order)) {
    return res.status(409).json({ message: `Cannot modify delivery charge once an order is ${order.status}` });
  }

  const parsedCharge = Number(req.body.deliveryCharge);
  if (!Number.isFinite(parsedCharge) || parsedCharge < 0 || parsedCharge > 50000) {
    return res.status(400).json({ message: "Enter a valid delivery charge between BDT 0 and 50,000" });
  }

  const cleanCharge = Math.round(parsedCharge * 100) / 100;
  const cleanRemark = String(req.body.deliveryChargeRemark ?? req.body.remark ?? "").trim().slice(0, 400);
  const nextTotal = Math.round((Number(order.subtotal || 0) + cleanCharge) * 100) / 100;

  order.deliveryCharge = cleanCharge;
  order.deliveryChargeStatus = "set";
  order.deliveryChargeRemark = cleanRemark;
  order.deliveryChargeUpdatedAt = new Date();
  order.total = nextTotal;
  await order.save();

  const shortId = String(order._id).slice(-6).toUpperCase();
  const customerId = idOf(order.customer);
  if (customerId) {
    const remarkPart = cleanRemark ? ` · Note: ${cleanRemark}` : "";
    await notifyNonAdminOrder(req.app.get("io"), {
      recipient: customerId,
      type: "order",
      title: `Delivery charge updated (#${shortId})`,
      body: `Delivery fee BDT ${cleanCharge.toFixed(0)} added (Total BDT ${nextTotal.toFixed(0)})${remarkPart}`,
      resource: order._id,
    });
  }

  res.json({
    item: order,
    message: `Delivery charge set to BDT ${cleanCharge}`,
  });
});
