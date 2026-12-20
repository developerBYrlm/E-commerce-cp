import { createContext, useCallback, useContext, useState } from "react";

const SupportChatContext = createContext(null);

export function SupportChatProvider({ children }) {
  const [isOpen, setIsOpen] = useState(false);
  const [channel, setChannel] = useState("customer"); // "customer" | "owner"

  const openSupport = useCallback((nextChannel = "customer") => {
    setChannel(nextChannel === "owner" ? "owner" : "customer");
    setIsOpen(true);
  }, []);

  const closeSupport = useCallback(() => {
    setIsOpen(false);
  }, []);

  return (
    <SupportChatContext.Provider
      value={{ isOpen, channel, setChannel, openSupport, closeSupport }}
    >
      {children}
    </SupportChatContext.Provider>
  );
}

export function useSupportChat() {
  const ctx = useContext(SupportChatContext);
  if (!ctx) {
    return {
      isOpen: false,
      channel: "customer",
      setChannel: () => {},
      openSupport: () => {},
      closeSupport: () => {},
    };
  }
  return ctx;
}
