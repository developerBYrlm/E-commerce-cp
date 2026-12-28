import mongoose from "mongoose";
import Notification from "../models/Notification.js";
import User from "../models/User.js";
import SupportThread, {
  SUPPORT_TTL_HOURS,
  SUPPORT_TTL_MS,
  isSupportThreadExpired,
} from "../models/SupportThread.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import {
  isAnyAdminOnline,
  isSupportGuestOnline,
  isUserOnline,
  getUserLastSeen,
} from "../sockets/chatSocket.js";

function sanitizeGuestToken(raw) {
  const cleaned = String(raw || "").trim().replace(/[^a-zA-Z0-9_-]/g, "");
  return cleaned.slice(0, 80);
}

async function cleanupExpiredSupportThreads() {
  await SupportThread.deleteMany({ expiresAt: { $lte: new Date() } }).catch(() => {});
}

function serializeSupportThread(thread) {
  if (!thread) return null;
  const obj = thread.toObject ? thread.toObject() : { ...thread };
  const startedMs = new Date(obj.startedAt || obj.createdAt || Date.now()).getTime();
  const expiresMs = new Date(obj.expiresAt || startedMs + SUPPORT_TTL_MS).getTime();
  const remainingMs = Math.max(0, expiresMs - Date.now());
  const userIdStr = obj.user ? String(obj.user?._id || obj.user) : "";
  const isOnline = userIdStr
    ? isUserOnline(userIdStr)
    : obj.guestToken
      ? isSupportGuestOnline(obj.guestToken)
      : false;
  return {
    ...obj,
    id: String(obj._id),
    _id: String(obj._id),
    isOnline,
    lastSeen: userIdStr ? getUserLastSeen(userIdStr) : null,
    adminOnline: isAnyAdminOnline(),
    ttlHours: SUPPORT_TTL_HOURS,
    autoRemoveNotice: `Messages auto-delete permanently ${SUPPORT_TTL_HOURS} hours after chat starts.`,
    remainingMs,
    remainingMinutes: Math.ceil(remainingMs / 60000),
  };
}

function emitSupportRealtime(req, thread, eventName = "support:message", extra = {}) {
  const io = req.app.get("io");
  if (!io || !thread) return;
  const payload = {
    threadId: String(thread._id),
    channel: thread.channel,
    thread: serializeSupportThread(thread),
    ...extra,
  };
  io.to("admin:support").emit(eventName, payload);
  if (thread.user) {
    io.to(`user:${String(thread.user?._id || thread.user)}`).emit(eventName, payload);
  }
  if (thread.guestToken) {
    io.to(`support_guest:${thread.guestToken}`).emit(eventName, payload);
  }
}

function resolveThreadOwnerFilter(req, channel) {
  if (req.user) {
    return { channel, user: req.user._id, expiresAt: { $gt: new Date() } };
  }
  const guestToken = sanitizeGuestToken(req.get("x-support-token") || req.query.guestToken || req.body?.guestToken);
  if (!guestToken || guestToken.length < 6) return null;
  return { channel, guestToken, expiresAt: { $gt: new Date() } };
}

export const getCurrentSupportThread = asyncHandler(async (req, res) => {
  await cleanupExpiredSupportThreads();
  const channel = req.query.channel === "owner" ? "owner" : "customer";
  const filter = resolveThreadOwnerFilter(req, channel);
  if (!filter) {
    return res.json({
      thread: null,
      ttlHours: SUPPORT_TTL_HOURS,
      autoRemoveNotice: `Messages auto-delete permanently ${SUPPORT_TTL_HOURS} hours after chat starts.`,
    });
  }

  const thread = await SupportThread.findOne(filter).sort({ lastMessageAt: -1 });
  if (thread && isSupportThreadExpired(thread)) {
    await SupportThread.deleteOne({ _id: thread._id });
    return res.json({ thread: null, ttlHours: SUPPORT_TTL_HOURS });
  }
  if (thread && thread.unreadByUser > 0) {
    thread.unreadByUser = 0;
    await thread.save();
  }
  if (thread && req.user?._id) {
    const resNotif = await Notification.updateMany(
      { recipient: req.user._id, type: "support", resource: thread._id, readAt: null },
      { $set: { readAt: new Date() } }
    );
    if (resNotif.modifiedCount > 0) {
      req.app.get("io")?.to(`user:${String(req.user._id)}`).emit("notification:read", {
        type: "support",
        threadId: String(thread._id),
      });
    }
  }

  res.json({
    thread: serializeSupportThread(thread),
    ttlHours: SUPPORT_TTL_HOURS,
    autoRemoveNotice: `Messages auto-delete permanently ${SUPPORT_TTL_HOURS} hours after chat starts.`,
  });
});

export const sendUserSupportMessage = asyncHandler(async (req, res) => {
  // Run expired-thread sweep in background so message send is never delayed
  void cleanupExpiredSupportThreads();
  const channel = req.body.channel === "owner" ? "owner" : "customer";
  const text = String(req.body.text || "").trim().slice(0, 2000);
  const imageUrl = String(req.body.imageUrl || "").trim().slice(0, 1000);
  const clientTempId = req.body.clientTempId ? String(req.body.clientTempId) : null;

  if (!text && !imageUrl) {
    return res.status(400).json({ message: "Send a text message or an image only." });
  }
  if (imageUrl && !/^(\/uploads\/|https:\/\/)/i.test(imageUrl)) {
    return res.status(400).json({ message: "Only uploaded or HTTPS image URLs are allowed in support chat." });
  }

  const guestToken = sanitizeGuestToken(req.get("x-support-token") || req.body.guestToken);
  if (!req.user && (!guestToken || guestToken.length < 6)) {
    return res.status(400).json({ message: "Missing support guest session token" });
  }

  let thread = await SupportThread.findOne(
    req.user
      ? { channel, user: req.user._id, status: "open", expiresAt: { $gt: new Date() } }
      : { channel, guestToken, status: "open", expiresAt: { $gt: new Date() } }
  ).sort({ lastMessageAt: -1 });

  const now = new Date();
  if (thread && isSupportThreadExpired(thread, now)) {
    await SupportThread.deleteOne({ _id: thread._id });
    thread = null;
  }

  const senderName =
    req.user?.name ||
    String(req.body.senderName || "").trim().slice(0, 80) ||
    (channel === "owner" ? "Shop Owner Visitor" : "Customer Visitor");

  if (!thread) {
    thread = await SupportThread.create({
      channel,
      user: req.user?._id || null,
      guestToken: req.user ? "" : guestToken,
      senderName,
      senderUid: req.user?.uid || "",
      senderEmail: req.user?.email || String(req.body.senderEmail || "").trim().slice(0, 100),
      senderPhone: req.user?.phone || String(req.body.senderPhone || "").trim().slice(0, 30),
      senderRole: req.user?.role || "guest",
      status: "open",
      startedAt: now,
      expiresAt: new Date(now.getTime() + SUPPORT_TTL_MS),
      lastMessageAt: now,
      unreadByAdmin: 1,
      unreadByUser: 0,
      messages: [
        {
          senderRole: "user",
          senderName,
          text,
          imageUrl,
          createdAt: now,
        },
      ],
    });
  } else {
    thread.messages.push({
      senderRole: "user",
      senderName,
      text,
      imageUrl,
      createdAt: now,
    });
    thread.lastMessageAt = now;
    thread.unreadByAdmin = Number(thread.unreadByAdmin || 0) + 1;
    if (req.user) {
      thread.senderName = req.user.name || thread.senderName;
      thread.senderUid = req.user.uid || thread.senderUid;
      thread.senderEmail = req.user.email || thread.senderEmail;
      thread.senderPhone = req.user.phone || thread.senderPhone;
    }
    await thread.save();
  }

  const lastMessage = thread.messages[thread.messages.length - 1];
  emitSupportRealtime(req, thread, "support:message", { message: lastMessage, clientTempId });

  // Return immediately so the sender UI never waits on admin notification fan-out
  res.status(201).json({ thread: serializeSupportThread(thread), message: lastMessage, clientTempId });

  const io = req.app.get("io");
  const preview = text ? text.slice(0, 140) : "Sent an image attachment";
  const channelLabel = channel === "owner" ? "Owner Support" : "Customer Support";
  User.find({ role: "admin", status: "active" })
    .select("_id")
    .lean()
    .then((admins) =>
      Promise.all(
        admins
          .filter((adm) => !req.user || String(adm._id) !== String(req.user._id))
          .map(async (adm) => {
            const notif = await Notification.create({
              recipient: adm._id,
              type: "support",
              title: `${channelLabel}: ${senderName}`,
              body: preview,
              resource: thread._id,
              link: "/dashboard?tab=support-inbox",
            });
            io?.to(`user:${String(adm._id)}`).emit("notification:new", notif);
          })
      )
    )
    .catch((err) => console.error("Failed to notify admins for support message:", err));
});

export const adminListSupportThreads = asyncHandler(async (req, res) => {
  await cleanupExpiredSupportThreads();
  const channelFilter = ["customer", "owner"].includes(req.query.channel) ? { channel: req.query.channel } : {};
  const threads = await SupportThread.find({
    expiresAt: { $gt: new Date() },
    ...channelFilter,
  })
    .populate("user", "uid name email phone role status")
    .sort({ lastMessageAt: -1 })
    .limit(100);

  res.json({
    items: threads.map(serializeSupportThread),
    ttlHours: SUPPORT_TTL_HOURS,
  });
});

export const adminGetSupportThread = asyncHandler(async (req, res) => {
  await cleanupExpiredSupportThreads();
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: "Invalid support thread ID" });

  const thread = await SupportThread.findById(id).populate("user", "uid name email phone role status");
  if (!thread || isSupportThreadExpired(thread)) {
    if (thread) await SupportThread.deleteOne({ _id: thread._id });
    return res.status(404).json({ message: "Support chat expired or not found" });
  }

  if (thread.unreadByAdmin > 0) {
    thread.unreadByAdmin = 0;
    await thread.save();
  }
  if (req.user?._id) {
    const resNotif = await Notification.updateMany(
      { recipient: req.user._id, type: "support", resource: thread._id, readAt: null },
      { $set: { readAt: new Date() } }
    );
    if (resNotif.modifiedCount > 0) {
      req.app.get("io")?.to(`user:${String(req.user._id)}`).emit("notification:read", {
        type: "support",
        threadId: String(thread._id),
      });
    }
  }

  res.json({ thread: serializeSupportThread(thread) });
});

export const adminReplySupportThread = asyncHandler(async (req, res) => {
  void cleanupExpiredSupportThreads();
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: "Invalid support thread ID" });

  const text = String(req.body.text || "").trim().slice(0, 2000);
  const imageUrl = String(req.body.imageUrl || "").trim().slice(0, 1000);
  const clientTempId = req.body.clientTempId ? String(req.body.clientTempId) : null;
  if (!text && !imageUrl) {
    return res.status(400).json({ message: "Reply must contain text or an image." });
  }
  if (imageUrl && !/^(\/uploads\/|https:\/\/)/i.test(imageUrl)) {
    return res.status(400).json({ message: "Only uploaded or HTTPS image URLs are allowed." });
  }

  const thread = await SupportThread.findById(id).populate("user", "uid name email phone role status");
  if (!thread || isSupportThreadExpired(thread)) {
    if (thread) await SupportThread.deleteOne({ _id: thread._id });
    return res.status(404).json({ message: "Support chat has expired (12h limit) and was removed." });
  }

  const now = new Date();
  thread.messages.push({
    senderRole: "admin",
    senderName: req.user?.name || "Admin Support",
    text,
    imageUrl,
    createdAt: now,
  });
  thread.lastMessageAt = now;
  thread.unreadByAdmin = 0;
  thread.unreadByUser = Number(thread.unreadByUser || 0) + 1;
  await thread.save();

  const lastMessage = thread.messages[thread.messages.length - 1];
  emitSupportRealtime(req, thread, "support:message", { message: lastMessage, clientTempId });

  // Return immediately so admin reply feels instantaneous
  res.json({ thread: serializeSupportThread(thread), message: lastMessage, clientTempId });

  if (thread.user) {
    const recipientId = String(thread.user?._id || thread.user);
    Notification.create({
      recipient: recipientId,
      type: "support",
      title: `Admin Support (${thread.channel === "owner" ? "Owner Desk" : "Customer Desk"})`,
      body: text ? text.slice(0, 140) : "Admin sent an image attachment",
      resource: thread._id,
    })
      .then((notif) => req.app.get("io")?.to(`user:${recipientId}`).emit("notification:new", notif))
      .catch((err) => console.error("Failed to notify user for support reply:", err));
  }
});

export const adminDeleteSupportThread = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: "Invalid support thread ID" });
  const deleted = await SupportThread.findByIdAndDelete(id);
  if (!deleted) return res.status(404).json({ message: "Support thread not found" });
  emitSupportRealtime(req, deleted, "support:deleted");
  res.json({ message: "Support conversation removed", id });
});
