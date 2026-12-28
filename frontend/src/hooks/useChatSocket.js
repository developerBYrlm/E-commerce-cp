import { useEffect, useRef, useState, useCallback } from "react";
import { io } from "socket.io-client";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../contexts/AuthContext";

function upsertMessageList(oldData, incoming, clientTempId = null) {
  const list = Array.isArray(oldData?.messages) ? [...oldData.messages] : [];
  const incomingId = incoming?._id ? String(incoming._id) : "";
  const matchTempId = clientTempId || incoming?.clientTempId || null;

  // Replace matching optimistic message in place
  if (matchTempId) {
    const tIdx = list.findIndex(
      (m) => m._id === matchTempId || m.clientTempId === matchTempId
    );
    if (tIdx !== -1) {
      list[tIdx] = { ...incoming, _id: incomingId || list[tIdx]._id };
      // Also drop any duplicate with same real _id
      const seen = new Set();
      return {
        ...oldData,
        messages: list.filter((m) => {
          const k = String(m._id);
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        }),
      };
    }
  }

  // Dedupe by real message _id
  if (incomingId && list.some((m) => String(m._id) === incomingId)) {
    return oldData || { messages: list };
  }

  list.push(incoming);
  return { ...(oldData || {}), messages: list };
}

function patchInboxCaches(queryClient, convId, lastMessage, { bumpUnread = false, resetUnread = false } = {}) {
  const sConvId = String(convId || "");
  if (!sConvId) return;

  let matchedAny = false;
  queryClient.setQueriesData({ queryKey: ["/chat/inbox"] }, (old) => {
    if (!old || !Array.isArray(old.items)) return old;
    const idx = old.items.findIndex((c) => String(c._id) === sConvId);
    if (idx === -1) return old;
    matchedAny = true;

    const target = old.items[idx];
    const nextUnread = resetUnread
      ? 0
      : bumpUnread
        ? Number(target.unreadCount || 0) + 1
        : Number(target.unreadCount || 0);

    const updated = {
      ...target,
      lastMessage: lastMessage || target.lastMessage,
      unreadCount: nextUnread,
      updatedAt: lastMessage?.createdAt || new Date().toISOString(),
    };

    const nextItems = [...old.items];
    nextItems[idx] = updated;
    nextItems.sort((a, b) => {
      if (a.isPinned && !b.isPinned) return -1;
      if (!a.isPinned && b.isPinned) return 1;
      return new Date(b.updatedAt) - new Date(a.updatedAt);
    });

    const unreadTotal = nextItems.filter((c) => Number(c.unreadCount || 0) > 0 && !c.isArchived).length;
    return {
      ...old,
      items: nextItems,
      counts: { ...(old.counts || {}), unread: unreadTotal },
    };
  });

  // Only refetch inbox if this is a brand-new conversation not yet in cache
  if (!matchedAny) {
    queryClient.invalidateQueries({ queryKey: ["/chat/inbox"] });
  }
}

export function useChatSocket(activeConversationId, activeRecipientId) {
  const { user } = useAuth();
  const userId = user?.id || user?._id || "";
  const queryClient = useQueryClient();

  const socketRef = useRef(null);
  const activeConvRef = useRef(activeConversationId);
  const activeRecipRef = useRef(activeRecipientId);
  const watchedIdsRef = useRef(new Set());

  // typingMap: convId -> { isTyping: boolean, senderId: string }
  const [typingMap, setTypingMap] = useState({});
  // presenceMap: userId -> { isOnline: boolean, lastSeen: string | null }
  const [presenceMap, setPresenceMap] = useState({});
  // Backwards-compatible Set of currently online IDs
  const [onlineUserIds, setOnlineUserIds] = useState(() => new Set());
  const [connected, setConnected] = useState(false);

  const remoteTypingTimersRef = useRef(new Map());
  const outgoingTypingStopRef = useRef(null);
  const lastTypingTrueAtRef = useRef(0);

  const applyPresenceBatch = useCallback((result) => {
    if (!result || typeof result !== "object") return;
    setPresenceMap((prev) => {
      const next = { ...prev };
      for (const [id, info] of Object.entries(result)) {
        next[String(id)] = {
          isOnline: Boolean(info?.isOnline),
          lastSeen: info?.lastSeen || null,
        };
      }
      return next;
    });
    setOnlineUserIds((prev) => {
      const next = new Set(prev);
      for (const [id, info] of Object.entries(result)) {
        if (info?.isOnline) next.add(String(id));
        else next.delete(String(id));
      }
      return next;
    });
  }, []);

  // Keep latest active IDs in refs so the single socket NEVER reconnects on thread switch
  useEffect(() => {
    activeConvRef.current = activeConversationId ? String(activeConversationId) : null;
  }, [activeConversationId]);

  useEffect(() => {
    activeRecipRef.current = activeRecipientId ? String(activeRecipientId) : null;
    if (activeRecipientId && socketRef.current?.connected) {
      const sId = String(activeRecipientId);
      watchedIdsRef.current.add(sId);
      socketRef.current.emit("presence:check", [sId], (result) => {
        if (!result) return;
        applyPresenceBatch(result);
      });
    }
  }, [activeRecipientId, applyPresenceBatch]);

  const clearRemoteTyping = useCallback((convId) => {
    const sConvId = String(convId || "");
    const existingTimer = remoteTypingTimersRef.current.get(sConvId);
    if (existingTimer) {
      clearTimeout(existingTimer);
      remoteTypingTimersRef.current.delete(sConvId);
    }
    setTypingMap((prev) => {
      if (!prev[sConvId]?.isTyping) return prev;
      return { ...prev, [sConvId]: { ...prev[sConvId], isTyping: false } };
    });
  }, []);

  useEffect(() => {
    if (!userId) return undefined;

    const socketUrl = import.meta.env.VITE_SOCKET_URL || undefined;
    const socket = io(socketUrl, {
      withCredentials: true,
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 500,
      reconnectionDelayMax: 3000,
    });
    socketRef.current = socket;

    socket.on("connect", () => {
      setConnected(true);
      const ids = Array.from(watchedIdsRef.current);
      if (activeRecipRef.current && !ids.includes(activeRecipRef.current)) {
        ids.push(activeRecipRef.current);
      }
      if (ids.length > 0) {
        socket.emit("presence:check", ids, (result) => {
          applyPresenceBatch(result);
        });
      }
      // Catch up silently on reconnect in case a message arrived while offline
      if (activeConvRef.current) {
        queryClient.invalidateQueries({ queryKey: ["/chat/messages", activeConvRef.current] });
      }
      queryClient.invalidateQueries({ queryKey: ["/chat/inbox"] });
    });

    socket.on("disconnect", () => {
      setConnected(false);
    });

    // INSTANT incoming message (0ms direct cache append — zero HTTP wait!)
    socket.on("chat:message_received", (payload) => {
      const convId = String(payload?.conversationId || "");
      const msg = payload?.message;
      if (!convId || !msg) return;

      clearRemoteTyping(convId);
      queryClient.setQueryData(["/chat/messages", convId], (old) =>
        upsertMessageList(old, msg, payload?.clientTempId)
      );

      const isActive = activeConvRef.current === convId;
      patchInboxCaches(queryClient, convId, payload?.lastMessage || {
        senderId: msg.sender,
        previewText: msg.type === "img" ? "📷 Photo" : String(msg.content || "").slice(0, 80),
        type: msg.type,
        status: isActive ? "read" : "sent",
        createdAt: msg.createdAt,
      }, { bumpUnread: !isActive, resetUnread: isActive });

      if (isActive && msg.sender) {
        socket.emit("chat:mark_read", {
          conversationId: convId,
          recipientId: String(msg.sender),
        });
        queryClient.invalidateQueries({ queryKey: ["/notifications"] });
      }
    });

    // Instant sender confirmation (replaces optimistic bubble cleanly with zero duplicates)
    socket.on("chat:message_sent", (payload) => {
      const convId = String(payload?.conversationId || "");
      const msg = payload?.message;
      if (!convId || !msg) return;

      queryClient.setQueryData(["/chat/messages", convId], (old) =>
        upsertMessageList(old, msg, payload?.clientTempId)
      );
      patchInboxCaches(queryClient, convId, payload?.lastMessage || {
        senderId: msg.sender,
        previewText: msg.type === "img" ? "📷 Photo" : String(msg.content || "").slice(0, 80),
        type: msg.type,
        status: "sent",
        createdAt: msg.createdAt,
      });
    });

    // Live typing indicator with 4s safety auto-clear so it never gets stuck
    socket.on("chat:typing", ({ conversationId, senderId, isTyping } = {}) => {
      const sConvId = String(conversationId || "");
      if (!sConvId) return;

      const prevTimer = remoteTypingTimersRef.current.get(sConvId);
      if (prevTimer) clearTimeout(prevTimer);

      if (isTyping) {
        setTypingMap((prev) => ({
          ...prev,
          [sConvId]: { isTyping: true, senderId: String(senderId || "") },
        }));
        const timer = setTimeout(() => {
          remoteTypingTimersRef.current.delete(sConvId);
          setTypingMap((prev) => ({
            ...prev,
            [sConvId]: { ...prev[sConvId], isTyping: false },
          }));
        }, 4000);
        remoteTypingTimersRef.current.set(sConvId, timer);
      } else {
        remoteTypingTimersRef.current.delete(sConvId);
        setTypingMap((prev) => ({
          ...prev,
          [sConvId]: { isTyping: false, senderId: String(senderId || "") },
        }));
      }
    });

    // Instant read receipt update (zero refetch lag!)
    socket.on("chat:messages_read", ({ conversationId, readerId } = {}) => {
      const sConvId = String(conversationId || "");
      if (!sConvId) return;
      queryClient.setQueryData(["/chat/messages", sConvId], (old) => {
        if (!old || !Array.isArray(old.messages)) return old;
        return {
          ...old,
          messages: old.messages.map((m) =>
            String(m.sender) !== String(readerId) && m.status !== "sending"
              ? { ...m, status: "read" }
              : m
          ),
        };
      });
      queryClient.setQueriesData({ queryKey: ["/chat/inbox"] }, (old) => {
        if (!old || !Array.isArray(old.items)) return old;
        return {
          ...old,
          items: old.items.map((c) =>
            String(c._id) === sConvId && c.lastMessage && String(c.lastMessage.senderId) !== String(readerId)
              ? { ...c, lastMessage: { ...c.lastMessage, status: "read" } }
              : c
          ),
        };
      });
    });

    socket.on("notification:read", () => {
      queryClient.invalidateQueries({ queryKey: ["/notifications"] });
    });

    // Real-time online/offline + lastSeen updates (instant UI update, zero refetch!)
    socket.on("presence:update", ({ userId: targetId, status, lastSeen } = {}) => {
      const sId = String(targetId || "");
      if (!sId) return;
      const isOnline = status === "online";
      applyPresenceBatch({
        [sId]: { isOnline, lastSeen: isOnline ? null : lastSeen || new Date().toISOString() },
      });
    });

    return () => {
      for (const t of remoteTypingTimersRef.current.values()) clearTimeout(t);
      remoteTypingTimersRef.current.clear();
      if (outgoingTypingStopRef.current) clearTimeout(outgoingTypingStopRef.current);
      socket.disconnect();
      socketRef.current = null;
      setConnected(false);
    };
  }, [userId, queryClient, applyPresenceBatch, clearRemoteTyping]);

  // Batch-check presence for a list of user IDs (e.g. entire Inbox sidebar)
  const checkPresence = useCallback(
    (ids = []) => {
      const cleaned = Array.from(new Set(ids.filter(Boolean).map(String)));
      if (!cleaned.length) return;
      cleaned.forEach((id) => watchedIdsRef.current.add(id));
      if (!socketRef.current?.connected) return;
      socketRef.current.emit("presence:check", cleaned, (result) => {
        applyPresenceBatch(result);
      });
    },
    [applyPresenceBatch]
  );

  // Throttled typing emitter with instant false stop & 2.2s idle auto-stop
  const emitTyping = useCallback((conversationId, recipientId, isTyping = true) => {
    const socket = socketRef.current;
    if (!socket || !conversationId || !recipientId) return;

    const sConvId = String(conversationId);
    const sRecipId = String(recipientId);

    if (!isTyping) {
      if (outgoingTypingStopRef.current) {
        clearTimeout(outgoingTypingStopRef.current);
        outgoingTypingStopRef.current = null;
      }
      lastTypingTrueAtRef.current = 0;
      socket.emit("chat:typing", { conversationId: sConvId, recipientId: sRecipId, isTyping: false });
      return;
    }

    const now = Date.now();
    if (now - lastTypingTrueAtRef.current > 1100) {
      lastTypingTrueAtRef.current = now;
      socket.emit("chat:typing", { conversationId: sConvId, recipientId: sRecipId, isTyping: true });
    }
    if (outgoingTypingStopRef.current) clearTimeout(outgoingTypingStopRef.current);
    outgoingTypingStopRef.current = setTimeout(() => {
      lastTypingTrueAtRef.current = 0;
      socketRef.current?.emit("chat:typing", {
        conversationId: sConvId,
        recipientId: sRecipId,
        isTyping: false,
      });
    }, 2200);
  }, []);

  const emitMarkRead = useCallback((conversationId, recipientId) => {
    if (!socketRef.current || !conversationId || !recipientId) return;
    socketRef.current.emit("chat:mark_read", {
      conversationId: String(conversationId),
      recipientId: String(recipientId),
    });
  }, []);

  return {
    socket: socketRef.current,
    connected,
    typingMap,
    presenceMap,
    onlineUserIds,
    checkPresence,
    emitTyping,
    emitMarkRead,
  };
}
