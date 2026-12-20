import ChatContainer from "../components/chat/ChatContainer";

export default function MessagesPage({ embedded = false }) {
  return <ChatContainer embedded={embedded} />;
}
