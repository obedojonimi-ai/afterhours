import { ChatInbox } from "@/components/chat-inbox";

export default function ChatsPage() {
  return <><span className="eyebrow">PRIVATE MESSAGING</span><h2 className="page-heading">Chats, kept simple.</h2><p className="page-description">Find someone by their full account ID and continue a private conversation.</p><ChatInbox /></>;
}
