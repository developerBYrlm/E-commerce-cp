import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { MessageSquare, ShieldAlert } from "lucide-react";
import toast from "react-hot-toast";
import api from "../../api/client";
import { useAuth } from "../../contexts/AuthContext";
import { useChatSocket } from "../../hooks/useChatSocket";
import InboxSidebar from "./InboxSidebar";
import ChatWindow from "./ChatWindow";
import NewChatModal from "./NewChatModal";

export default function ChatContainer({ embedded = false }) {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const queryClient = useQueryClient();

  const [activeFilter, setActiveFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedConversationId, setSelectedConversationId] = useState(null);
  const [selectedParticipant, setSelectedParticipant] = useState(null);
  const [newChatModalOpen, setNewChatModalOpen] = useState(false);

  const recipientParam = params.get("with") || params.get("userId") || "";

  // 1. Fetch denormalized Inbox snapshot (Socket.IO handles instant live updates; 30s fallback sync)
  const { data: inboxData, isLoading: isInboxLoading } = useQuery({
    queryKey: ["/chat/inbox", activeFilter, searchQuery],
    queryFn: async () => {
      const res = await api.get("/chat/inbox", {
        params: {
          filter: activeFilter !== "all" ? activeFilter : undefined,
          q: searchQuery || undefined,
        },
      });
      return res.data;
    },
    refetchInterval: 30000,
  });

  const conversations = inboxData?.items || [];
  const counts = inboxData?.counts || { all: 0, unread: 0, pinned: 0, archived: 0 };

  // 2. Fetch or initiate conversation when ?with=<userId> is present
  useEffect(() => {
    if (!recipientParam || !user) return;
    if (recipientParam === user.id || recipientParam === user._id) {
      toast.error("You cannot message your own account");
      return;
    }

    // Skip redundant network call if this conversation is already active
    if (
      selectedParticipant &&
      (String(selectedParticipant._id) === String(recipientParam) ||
        String(selectedParticipant.id) === String(recipientParam))
    ) {
      return;
    }

    // If conversation already exists in loaded inbox items, select it directly
    const existing = conversations.find(
      (c) =>
        String(c.participant?._id) === String(recipientParam) ||
        String(c.participant?.id) === String(recipientParam)
    );
    if (existing) {
      setSelectedConversationId(existing._id);
      setSelectedParticipant(existing.participant);
      return;
    }

    let active = true;
    api
      .post("/chat/conversations", { recipientId: recipientParam })
      .then(({ data }) => {
        if (!active) return;
        const conv = data.conversation;
        setSelectedConversationId(conv._id);
        setSelectedParticipant(conv.participant);
        queryClient.invalidateQueries({ queryKey: ["/chat/inbox"] });
      })
      .catch((err) => {
        if (!active) return;
        toast.error(err.message || "Failed to open conversation");
      });

    return () => {
      active = false;
    };
  }, [recipientParam, user, queryClient, selectedParticipant, conversations]);

  // When clicking on an inbox item - preserve all existing searchParams (e.g. tab=inbox)
  const handleSelectConversation = (convId, participant) => {
    setSelectedConversationId(convId);
    setSelectedParticipant(participant);
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set("with", participant._id);
      return next;
    });
  };

  // 3. Fetch messages for active conversation
  const { data: messagesData, isLoading: isMessagesLoading } = useQuery({
    queryKey: ["/chat/messages", selectedConversationId],
    queryFn: async () => {
      const res = await api.get(`/chat/conversations/${selectedConversationId}/messages`);
      return res.data;
    },
    enabled: Boolean(selectedConversationId),
  });

  const messages = messagesData?.messages || [];

  // Active selected conversation object from inbox
  const activeConv = conversations.find((c) => c._id === selectedConversationId);
  const currentParticipant = selectedParticipant || activeConv?.participant || null;

  // Real-time persistent socket hook (ONE connection across all chats!)
  const { typingMap, presenceMap, onlineUserIds, checkPresence, emitTyping, emitMarkRead } = useChatSocket(
    selectedConversationId,
    currentParticipant?._id
  );

  // Batch-check live online/lastSeen presence for every participant in the inbox
  useEffect(() => {
    const ids = conversations.map((c) => c.participant?._id).filter(Boolean);
    if (currentParticipant?._id) ids.push(currentParticipant._id);
    if (ids.length > 0) checkPresence(ids);
  }, [conversations, currentParticipant?._id, checkPresence]);

  // Helper returning accurate live presence (presenceMap always overrides stale initial REST flag!)
  const getPresence = (participant) => {
    const id = participant?._id ? String(participant._id) : "";
    if (id && Object.prototype.hasOwnProperty.call(presenceMap, id)) {
      return presenceMap[id];
    }
    return { isOnline: Boolean(participant?.isOnline), lastSeen: participant?.lastSeen || null };
  };

  // Send message mutation with 0ms OPTIMISTIC append & seamless temp->real swap!
  const sendMutation = useMutation({
    mutationFn: async ({ content, type, metadata, clientTempId }) => {
      const payload = {
        conversationId: selectedConversationId,
        recipientId: currentParticipant?._id,
        content,
        type,
        metadata,
        clientTempId,
      };
      const res = await api.post("/chat/messages", payload);
      return res.data;
    },
    onSuccess: (data, variables) => {
      const convId = String(data.conversationId || selectedConversationId);
      const tempId = variables?.clientTempId || data.clientTempId;
      queryClient.setQueryData(["/chat/messages", convId], (old) => {
        const list = Array.isArray(old?.messages) ? [...old.messages] : [];
        const realId = String(data.message._id);
        const tIdx = tempId ? list.findIndex((m) => m._id === tempId || m.clientTempId === tempId) : -1;
        if (tIdx !== -1) {
          list[tIdx] = data.message;
        } else if (!list.some((m) => String(m._id) === realId)) {
          list.push(data.message);
        }
        const seen = new Set();
        return {
          ...(old || {}),
          messages: list.filter((m) => {
            const k = String(m._id);
            if (seen.has(k)) return false;
            seen.add(k);
            return true;
          }),
        };
      });
      // Immediately patch sidebar preview & move thread to top
      queryClient.setQueriesData({ queryKey: ["/chat/inbox"] }, (old) => {
        if (!old || !Array.isArray(old.items)) return old;
        const idx = old.items.findIndex((c) => String(c._id) === convId);
        if (idx === -1) return old;
        const nextItems = [...old.items];
        nextItems[idx] = {
          ...nextItems[idx],
          lastMessage: {
            senderId: data.message.sender,
            previewText: data.message.type === "img" ? "📷 Photo" : String(data.message.content || "").slice(0, 80),
            type: data.message.type,
            status: "sent",
            createdAt: data.message.createdAt,
          },
          updatedAt: data.message.createdAt,
        };
        nextItems.sort((a, b) => {
          if (a.isPinned && !b.isPinned) return -1;
          if (!a.isPinned && b.isPinned) return 1;
          return new Date(b.updatedAt) - new Date(a.updatedAt);
        });
        return { ...old, items: nextItems };
      });
    },
    onError: (_err, variables) => {
      // Remove failed optimistic message cleanly
      const tempId = variables?.clientTempId;
      if (!tempId || !selectedConversationId) return;
      queryClient.setQueryData(["/chat/messages", String(selectedConversationId)], (old) => {
        if (!old || !Array.isArray(old.messages)) return old;
        return { ...old, messages: old.messages.filter((m) => m._id !== tempId) };
      });
    },
  });

  const handleSendMessage = async (msgData) => {
    const convId = String(selectedConversationId || "");
    const myId = String(user?.id || user?._id || "");
    const clientTempId = `temp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    // 0ms instant UI bubble BEFORE network call even starts!
    if (convId) {
      const optimisticMsg = {
        _id: clientTempId,
        clientTempId,
        sender: myId,
        content: msgData.content,
        type: msgData.type || "text",
        status: "sending",
        createdAt: new Date().toISOString(),
        metadata: msgData.metadata || null,
        conversationId: convId,
      };
      queryClient.setQueryData(["/chat/messages", convId], (old) => ({
        ...(old || {}),
        messages: [...(old?.messages || []), optimisticMsg],
      }));
    }

    // Stop typing indicator immediately when message is submitted
    if (selectedConversationId && currentParticipant?._id) {
      emitTyping(selectedConversationId, currentParticipant._id, false);
    }

    await sendMutation.mutateAsync({ ...msgData, clientTempId });
  };

  // Quick Action mutations: Pin, Mute, Archive, MarkRead
  const handleTogglePin = async (convId) => {
    try {
      await api.patch(`/chat/conversations/${convId}/pin`);
      queryClient.invalidateQueries({ queryKey: ["/chat/inbox"] });
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleToggleMute = async (convId) => {
    try {
      await api.patch(`/chat/conversations/${convId}/mute`);
      queryClient.invalidateQueries({ queryKey: ["/chat/inbox"] });
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleToggleArchive = async (convId) => {
    try {
      await api.patch(`/chat/conversations/${convId}/archive`);
      queryClient.invalidateQueries({ queryKey: ["/chat/inbox"] });
      if (selectedConversationId === convId) {
        setSelectedConversationId(null);
        setSelectedParticipant(null);
        setParams((prev) => {
          const next = new URLSearchParams(prev);
          next.delete("with");
          next.delete("userId");
          return next;
        });
      }
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleMarkRead = async (convId) => {
    try {
      await api.patch(`/chat/conversations/${convId}/read`);
      queryClient.invalidateQueries({ queryKey: ["/chat/inbox"] });
      queryClient.invalidateQueries({ queryKey: ["/notifications"] });
      if (currentParticipant?._id) {
        emitMarkRead(convId, currentParticipant._id);
      }
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleBackToInbox = () => {
    setSelectedConversationId(null);
    setSelectedParticipant(null);
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete("with");
      next.delete("userId");
      return next;
    });
  };

  return (
    <div className={embedded ? "w-full min-w-0" : "mx-auto max-w-7xl px-2.5 py-4 sm:px-6 sm:py-6 lg:px-8"}>
      {/* Top Banner */}
      <div className={`${embedded ? "mb-3 hidden sm:flex" : "mb-3 sm:mb-4 flex"} flex-wrap items-center justify-between gap-2.5 sm:gap-3`}>
        <div className="min-w-0">
          <p className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-700 sm:text-xs">
            Neighborhood Real-Time Chat
          </p>
          <h1 className="text-xl font-extrabold text-forest sm:text-3xl">
            LocalSphere Inbox
          </h1>
        </div>

        {user?.role === "admin" && (
          <div className="inline-flex max-w-full items-center gap-1.5 rounded-xl bg-amber-100/90 border border-amber-300/80 px-2.5 py-1 text-[11px] font-bold text-slate-900 shadow-2xs sm:gap-2 sm:rounded-2xl sm:px-3.5 sm:py-1.5 sm:text-xs">
            <ShieldAlert size={14} className="shrink-0 text-amber-700" />
            <span className="truncate">Admin Direct Inbox · Message Owners &amp; Customers directly</span>
          </div>
        )}
        {user?.role === "owner" && (
          <div className="inline-flex max-w-full items-center gap-1.5 rounded-xl bg-emerald-100/90 border border-emerald-300/80 px-2.5 py-1 text-[11px] font-bold text-forest shadow-2xs sm:gap-2 sm:rounded-2xl sm:px-3.5 sm:py-1.5 sm:text-xs">
            <ShieldAlert size={14} className="shrink-0 text-emerald-700" />
            <span className="truncate">Store Owner Portal · Replies to customer inquiries</span>
          </div>
        )}
      </div>

      {/* Main Split-Pane Shell */}
      <div className="flex h-[calc(100dvh-132px)] min-h-[460px] md:h-[calc(100vh-180px)] md:min-h-[580px] max-h-[820px] w-full min-w-0 overflow-hidden rounded-2xl sm:rounded-[28px] border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#111915] shadow-[0_16px_50px_-10px_rgba(22,42,32,0.07)]">
        {/* Left Column: Inbox Sidebar */}
        <div
          className={`h-full w-full min-w-0 md:w-[380px] shrink-0 ${selectedConversationId ? "hidden md:flex" : "flex"
            }`}
        >
          <InboxSidebar
            conversations={conversations}
            counts={counts}
            selectedConversationId={selectedConversationId}
            currentUserId={user?.id || user?._id}
            userRole={user?.role}
            activeFilter={activeFilter}
            setActiveFilter={setActiveFilter}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            typingMap={typingMap}
            presenceMap={presenceMap}
            onlineUserIds={onlineUserIds}
            onSelectConversation={handleSelectConversation}
            onOpenNewChat={() => setNewChatModalOpen(true)}
            onTogglePin={handleTogglePin}
            onToggleMute={handleToggleMute}
            onToggleArchive={handleToggleArchive}
            onMarkRead={handleMarkRead}
            isLoading={isInboxLoading}
          />
        </div>

        {/* Right Column: Chat Window or Empty Splash */}
        <div
          className={`h-full w-full min-w-0 flex-1 ${!selectedConversationId ? "hidden md:flex" : "flex"
            }`}
        >
          {selectedConversationId && currentParticipant ? (
            <ChatWindow
              conversation={activeConv || { _id: selectedConversationId }}
              participant={currentParticipant}
              messages={messages}
              currentUserId={user?.id || user?._id}
              isOnline={getPresence(currentParticipant).isOnline}
              lastSeen={getPresence(currentParticipant).lastSeen}
              isTyping={Boolean(typingMap[selectedConversationId]?.isTyping)}
              onBack={handleBackToInbox}
              onSendMessage={handleSendMessage}
              onTyping={emitTyping}
              onTogglePin={handleTogglePin}
              onToggleMute={handleToggleMute}
              onToggleArchive={handleToggleArchive}
              isPinned={activeConv?.isPinned}
              isMuted={activeConv?.isMuted}
              isArchived={activeConv?.isArchived}
              isLoading={isMessagesLoading}
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center p-8 text-center bg-[#f8f9f7] dark:bg-[#0c1310]">
              <div className="grid h-16 w-16 place-items-center rounded-3xl bg-white dark:bg-[#16221c] text-emerald-700 dark:text-emerald-400 mb-4 shadow-xs border border-slate-200/80 dark:border-white/[0.08]">
                <MessageSquare size={28} />
              </div>
              <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                Select a conversation
              </h3>
              <p className="mt-2 max-w-sm text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {user?.role === "admin"
                  ? "Choose a conversation on the left or click New Chat to message any Shop Owner or Customer directly."
                  : "Choose a chat from the inbox on the left, or click New Chat to message a shop owner. For Admin support, use Live Support at the bottom of the website."}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* New Chat Shop Selector Modal */}
      <NewChatModal
        isOpen={newChatModalOpen}
        onClose={() => setNewChatModalOpen(false)}
        onSelectOwner={(ownerId) => {
          setParams((prev) => {
            const next = new URLSearchParams(prev);
            next.set("with", ownerId);
            return next;
          });
        }}
      />
    </div >
  );
}
