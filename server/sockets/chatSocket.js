import mongoose from "mongoose";
import Notification from "../models/Notification.js";

// In-memory presence maps
const onlineUsers = new Map();         // userId (string) -> Set<socketId>
const onlineAdmins = new Map();        // adminUserId (string) -> Set<socketId>
const onlineSupportGuests = new Map(); // guestToken (string) -> Set<socketId>
const lastSeenMap = new Map();         // userId (string) -> Date

export function isUserOnline(userId) {
  if (!userId) return false;
  const sockets = onlineUsers.get(String(userId));
  return Boolean(sockets && sockets.size > 0);
}

export function getUserLastSeen(userId) {
  if (!userId) return null;
  return lastSeenMap.get(String(userId)) || null;
}

export function isAnyAdminOnline() {
  return onlineAdmins.size > 0;
}

export function getOnlineAdminCount() {
  return onlineAdmins.size;
}

export function isSupportGuestOnline(guestToken) {
  if (!guestToken) return false;
  const sockets = onlineSupportGuests.get(String(guestToken));
  return Boolean(sockets && sockets.size > 0);
}

function broadcastAdminPresence(io) {
  io.to("public:updates").emit("support:admin_presence", {
    isOnline: isAnyAdminOnline(),
    onlineCount: getOnlineAdminCount(),
  });
}

/**
 * Registers real-time presence & typing handlers for unauthenticated support guests.
 */
export function registerSupportGuestSocketHandlers(io, socket) {
  const guestToken = socket.supportGuestToken;
  if (!guestToken) return;

  if (!onlineSupportGuests.has(guestToken)) {
    onlineSupportGuests.set(guestToken, new Set());
  }
  const wasOffline = onlineSupportGuests.get(guestToken).size === 0;
  onlineSupportGuests.get(guestToken).add(socket.id);

  // Immediately tell the guest whether an admin is live right now
  socket.emit("support:admin_presence", {
    isOnline: isAnyAdminOnline(),
    onlineCount: getOnlineAdminCount(),
  });

  if (wasOffline) {
    io.to("admin:support").emit("support:guest_presence", {
      guestToken,
      isOnline: true,
    });
  }

  socket.on("support:presence_check", (_payload, callback) => {
    if (typeof callback !== "function") return;
    callback({
      adminOnline: isAnyAdminOnline(),
      onlineAdminCount: getOnlineAdminCount(),
    });
  });

  socket.on("support:typing", ({ threadId, channel, isTyping } = {}) => {
    io.to("admin:support").emit("support:typing", {
      threadId: threadId ? String(threadId) : null,
      channel: channel === "owner" ? "owner" : "customer",
      guestToken,
      userId: null,
      senderRole: "user",
      isTyping: Boolean(isTyping),
    });
  });

  socket.on("disconnect", () => {
    const set = onlineSupportGuests.get(guestToken);
    if (set) {
      set.delete(socket.id);
      if (set.size === 0) {
        onlineSupportGuests.delete(guestToken);
        io.to("admin:support").emit("support:guest_presence", {
          guestToken,
          isOnline: false,
        });
        io.to("admin:support").emit("support:typing", {
          threadId: null,
          guestToken,
          userId: null,
          senderRole: "user",
          isTyping: false,
        });
      }
    }
  });
}

export function registerChatSocketHandlers(io, socket) {
  const userId = String(socket.userId);
  if (!userId) return;

  // Track online status
  if (!onlineUsers.has(userId)) {
    onlineUsers.set(userId, new Set());
  }
  const wasOffline = onlineUsers.get(userId).size === 0;
  onlineUsers.get(userId).add(socket.id);

  // Track admin live availability for support desk
  const isAdmin = socket.userRole === "admin";
  if (isAdmin) {
    if (!onlineAdmins.has(userId)) {
      onlineAdmins.set(userId, new Set());
    }
    const adminWasOffline = onlineAdmins.get(userId).size === 0;
    onlineAdmins.get(userId).add(socket.id);
    if (adminWasOffline) {
      broadcastAdminPresence(io);
    }
  } else {
    // Tell logged-in customer/owner current admin online status immediately
    socket.emit("support:admin_presence", {
      isOnline: isAnyAdminOnline(),
      onlineCount: getOnlineAdminCount(),
    });
  }

  // Broadcast user came online strictly to authenticated users (not unauthenticated guests)
  if (wasOffline) {
    io.to("auth:users").emit("presence:update", {
      userId,
      status: "online",
      lastSeen: null,
    });
  }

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

  // Support Desk presence check (works for both admins & customer/owner users)
  socket.on("support:presence_check", ({ userIds = [], guestTokens = [] } = {}, callback) => {
    if (typeof callback !== "function") return;
    const response = {
      adminOnline: isAnyAdminOnline(),
      onlineAdminCount: getOnlineAdminCount(),
    };
    if (isAdmin) {
      const usersMap = {};
      if (Array.isArray(userIds)) {
        for (const id of userIds.slice(0, 100)) {
          const sId = String(id || "");
          if (!mongoose.isValidObjectId(sId)) continue;
          usersMap[sId] = {
            isOnline: isUserOnline(sId),
            lastSeen: getUserLastSeen(sId),
          };
        }
      }
      const guestsMap = {};
      if (Array.isArray(guestTokens)) {
        for (const tok of guestTokens.slice(0, 100)) {
          const cleaned = String(tok || "").trim();
          if (!cleaned) continue;
          guestsMap[cleaned] = { isOnline: isSupportGuestOnline(cleaned) };
        }
      }
      response.users = usersMap;
      response.guests = guestsMap;
    }
    callback(response);
  });

  // Bi-directional Support Desk typing indicators (strictly in-memory)
  socket.on("support:typing", ({ threadId, channel, targetUserId, guestToken, isTyping } = {}) => {
    if (isAdmin) {
      const payload = {
        threadId: threadId ? String(threadId) : null,
        channel: channel === "owner" ? "owner" : "customer",
        senderRole: "admin",
        isTyping: Boolean(isTyping),
      };
      if (targetUserId && mongoose.isValidObjectId(String(targetUserId))) {
        io.to(`user:${String(targetUserId)}`).emit("support:typing", payload);
      }
      if (guestToken) {
        io.to(`support_guest:${String(guestToken)}`).emit("support:typing", payload);
      }
    } else {
      io.to("admin:support").emit("support:typing", {
        threadId: threadId ? String(threadId) : null,
        channel: channel === "owner" ? "owner" : "customer",
        userId,
        guestToken: null,
        senderRole: "user",
        isTyping: Boolean(isTyping),
      });
    }
  });

  // Real-time typing indicators (strictly in-memory)
  socket.on("chat:typing", ({ conversationId, recipientId, isTyping } = {}) => {
    if (!recipientId || !conversationId || !mongoose.isValidObjectId(String(recipientId))) return;
    io.to(`user:${String(recipientId)}`).emit("chat:typing", {
      conversationId: String(conversationId),
      senderId: userId,
      isTyping: Boolean(isTyping),
    });
  });

  // Real-time read receipt notification
  socket.on("chat:mark_read", async ({ conversationId, recipientId } = {}) => {
    if (!recipientId || !conversationId || !mongoose.isValidObjectId(String(recipientId))) return;
    io.to(`user:${String(recipientId)}`).emit("chat:messages_read", {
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
    if (isAdmin) {
      const adminSet = onlineAdmins.get(userId);
      if (adminSet) {
        adminSet.delete(socket.id);
        if (adminSet.size === 0) {
          onlineAdmins.delete(userId);
          broadcastAdminPresence(io);
        }
      }
    }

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
        io.to("admin:support").emit("support:typing", {
          threadId: null,
          userId,
          guestToken: null,
          senderRole: "user",
          isTyping: false,
        });
      }
    }
  });
}

