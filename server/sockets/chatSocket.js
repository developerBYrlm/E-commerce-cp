import mongoose from "mongoose";
import Notification from "../models/Notification.js";

// In-memory presence map: userId (string) -> Set of socket IDs
const onlineUsers = new Map();
// In-memory last seen timestamps: userId (string) -> Date
const lastSeenMap = new Map();

export function isUserOnline(userId) {
  if (!userId) return false;
  const sockets = onlineUsers.get(String(userId));
  return Boolean(sockets && sockets.size > 0);
}

export function getUserLastSeen(userId) {
  if (!userId) return null;
  return lastSeenMap.get(String(userId)) || null;
}

export function registerChatSocketHandlers(io, socket) {
  const userId = String(socket.userId);
  if (!userId) return;

  // Track online status
  if (!onlineUsers.has(userId)) {
    onlineUsers.set(userId, new Set());
  }
  onlineUsers.get(userId).add(socket.id);

  // Broadcast user came online strictly to authenticated users (not unauthenticated guests)
  io.to("auth:users").emit("presence:update", {
    userId,
    status: "online",
  });

  // Query online status for a list of user IDs
  socket.on("presence:check", (userIds, callback) => {
    if (typeof callback !== "function") return;
    if (!Array.isArray(userIds)) return callback({});
    const result = {};
    for (const id of userIds.slice(0, 100)) {
      const sId = String(id);
      if (!mongoose.isValidObjectId(sId)) continue;
      result[sId] = {
        isOnline: isUserOnline(sId),
        lastSeen: getUserLastSeen(sId),
      };
    }
    callback(result);
  });

  // Real-time typing indicators (strictly in-memory)
  socket.on("chat:typing", ({ conversationId, recipientId, isTyping } = {}) => {
    if (!recipientId || !conversationId || !mongoose.isValidObjectId(String(recipientId))) return;
    io.to(`user:${recipientId}`).emit("chat:typing", {
      conversationId: String(conversationId),
      senderId: userId,
      isTyping: Boolean(isTyping),
    });
  });

  // Real-time read receipt notification
  socket.on("chat:mark_read", async ({ conversationId, recipientId } = {}) => {
    if (!recipientId || !conversationId || !mongoose.isValidObjectId(String(recipientId))) return;
    io.to(`user:${recipientId}`).emit("chat:messages_read", {
      conversationId: String(conversationId),
      readerId: userId,
    });
    if (mongoose.isValidObjectId(String(conversationId))) {
      try {
        const result = await Notification.updateMany(
          {
            recipient: userId,
            type: "message",
            resource: conversationId,
            readAt: null,
          },
          { $set: { readAt: new Date() } }
        );
        if (result.modifiedCount > 0) {
          io.to(`user:${userId}`).emit("notification:read", {
            type: "message",
            conversationId: String(conversationId),
          });
        }
      } catch (err) {
        console.error("Failed to sync chat:mark_read notifications:", err);
      }
    }
  });

  // On socket disconnect
  socket.on("disconnect", () => {
    const userSockets = onlineUsers.get(userId);
    if (userSockets) {
      userSockets.delete(socket.id);
      if (userSockets.size === 0) {
        onlineUsers.delete(userId);
        const now = new Date();
        lastSeenMap.set(userId, now);
        io.to("auth:users").emit("presence:update", {
          userId,
          status: "offline",
          lastSeen: now,
        });
      }
    }
  });
}

