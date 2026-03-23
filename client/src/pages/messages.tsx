import { useState, useEffect, useRef } from "react";
import { Link } from "wouter";
import { BottomNav } from "@/components/BottomNav";
import { useQuery, useMutation } from "@tanstack/react-query";
import type { Message, Player } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import {
  ArrowLeft, MessageCircle, Send, Search, User, ChevronLeft,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

interface PlayerSearchResult {
  id: number;
  displayName: string;
  avatarEmoji: string;
  level: number;
}

interface ConversationPreview {
  playerId: number;
  playerName: string;
  playerEmoji: string;
  lastMessage: string;
  lastTime: string;
  unread: boolean;
}

export default function Messages() {
  const { toast } = useToast();
  const [activeConversation, setActiveConversation] = useState<number | null>(null);
  const [activePlayerName, setActivePlayerName] = useState("");
  const [messageText, setMessageText] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const { data: currentPlayer } = useQuery<Player>({
    queryKey: ["/api/player"],
  });

  const { data: allMessages = [] } = useQuery<Message[]>({
    queryKey: ["/api/messages"],
  });

  const { data: searchResults = [] } = useQuery<PlayerSearchResult[]>({
    queryKey: ["/api/players/search", `?q=${searchQuery}`],
    enabled: searchQuery.length >= 1,
  });

  const { data: conversationMessages = [] } = useQuery<Message[]>({
    queryKey: ["/api/messages", activeConversation],
    enabled: !!activeConversation,
  });

  const sendMutation = useMutation({
    mutationFn: async ({ recipientId, content }: { recipientId: number; content: string }) => {
      const res = await apiRequest("POST", "/api/messages", { recipientId, content });
      return res.json();
    },
    onSuccess: () => {
      setMessageText("");
      queryClient.invalidateQueries({ queryKey: ["/api/messages"] });
      queryClient.invalidateQueries({ queryKey: ["/api/messages", activeConversation] });
    },
    onError: () => {
      toast({ title: "Failed to send message", variant: "destructive" });
    },
  });

  const markReadMutation = useMutation({
    mutationFn: async (messageId: number) => {
      await apiRequest("POST", `/api/messages/${messageId}/read`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/messages"] });
      queryClient.invalidateQueries({ queryKey: ["/api/messages/unread-count"] });
    },
  });

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [conversationMessages]);

  useEffect(() => {
    if (!currentPlayer || !conversationMessages.length) return;
    const unreadIncoming = conversationMessages.filter(
      (m) => m.recipientId === currentPlayer.id && !m.read
    );
    for (const msg of unreadIncoming) {
      markReadMutation.mutate(msg.id);
    }
  }, [conversationMessages, currentPlayer]);

  const conversations: ConversationPreview[] = (() => {
    if (!currentPlayer) return [];
    const convMap = new Map<number, ConversationPreview>();

    for (const msg of allMessages) {
      const otherId = msg.senderId === currentPlayer.id ? msg.recipientId : msg.senderId;
      const otherName = msg.senderId === currentPlayer.id ? `Player ${otherId}` : msg.senderName;

      if (!convMap.has(otherId)) {
        convMap.set(otherId, {
          playerId: otherId,
          playerName: otherName,
          playerEmoji: "🐾",
          lastMessage: msg.content,
          lastTime: msg.createdAt ? new Date(msg.createdAt).toLocaleDateString() : "",
          unread: msg.recipientId === currentPlayer.id && !msg.read,
        });
      }
    }

    return Array.from(convMap.values());
  })();

  const handleSend = () => {
    if (!activeConversation || !messageText.trim()) return;
    sendMutation.mutate({ recipientId: activeConversation, content: messageText.trim() });
  };

  const handleStartConversation = (player: PlayerSearchResult) => {
    setActiveConversation(player.id);
    setActivePlayerName(player.displayName);
    setShowSearch(false);
    setSearchQuery("");
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header
        className="sticky top-0 z-50 border-b border-border/40"
        style={{ background: "rgba(10,12,20,0.85)", backdropFilter: "blur(12px)" }}
      >
        <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {activeConversation ? (
              <Button
                size="icon"
                variant="ghost"
                onClick={() => setActiveConversation(null)}
                data-testid="button-back-inbox"
              >
                <ChevronLeft className="w-4 h-4" />
              </Button>
            ) : (
              <Link href="/">
                <Button size="icon" variant="ghost" data-testid="button-back">
                  <ArrowLeft className="w-4 h-4" />
                </Button>
              </Link>
            )}
            <div className="flex items-center gap-2">
              <MessageCircle className="w-5 h-5 text-primary" />
              <span className="font-mono text-sm font-bold tracking-widest text-foreground">
                {activeConversation ? activePlayerName.toUpperCase() : "MESSAGES"}
              </span>
            </div>
          </div>

          {!activeConversation && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setShowSearch(!showSearch)}
              data-testid="button-new-message"
            >
              <Search className="w-4 h-4 mr-1" />
              <span className="font-mono text-xs">NEW</span>
            </Button>
          )}
        </div>
      </header>

      <div className="flex-1 max-w-3xl mx-auto w-full px-4">
        <AnimatePresence mode="wait">
          {showSearch && !activeConversation && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="py-3 border-b border-border/30"
            >
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search players by name..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-md font-mono text-sm bg-background/50 border border-border/40 text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary/50"
                  autoFocus
                  data-testid="input-search-players"
                />
              </div>

              {searchResults.length > 0 && (
                <div className="mt-2 space-y-1">
                  {searchResults
                    .filter((p) => p.id !== currentPlayer?.id)
                    .map((player) => (
                      <button
                        key={player.id}
                        onClick={() => handleStartConversation(player)}
                        className="w-full flex items-center gap-3 p-3 rounded-lg text-left transition-all hover:bg-white/5"
                        style={{ border: "1px solid rgba(255,255,255,0.04)" }}
                        data-testid={`button-player-${player.id}`}
                      >
                        <div
                          className="w-9 h-9 rounded-full flex items-center justify-center text-lg"
                          style={{ background: "rgba(255,215,0,0.1)", border: "1px solid rgba(255,215,0,0.2)" }}
                        >
                          {player.avatarEmoji}
                        </div>
                        <div className="flex-1">
                          <p className="font-mono text-sm font-bold text-foreground">{player.displayName}</p>
                          <p className="text-[11px] text-muted-foreground">Level {player.level}</p>
                        </div>
                      </button>
                    ))}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {!activeConversation ? (
          <div className="py-4">
            {conversations.length === 0 ? (
              <div className="text-center py-20">
                <MessageCircle className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
                <p className="text-muted-foreground text-sm">No messages yet</p>
                <p className="text-xs text-muted-foreground/60 mt-1">
                  Search for players to start a conversation about animal donations!
                </p>
                <Button
                  variant="ghost"
                  className="mt-4 font-mono text-xs"
                  onClick={() => setShowSearch(true)}
                  data-testid="button-start-search"
                >
                  <Search className="w-4 h-4 mr-1" />
                  FIND PLAYERS
                </Button>
              </div>
            ) : (
              <div className="space-y-1">
                {conversations.map((conv) => (
                  <button
                    key={conv.playerId}
                    onClick={() => {
                      setActiveConversation(conv.playerId);
                      setActivePlayerName(conv.playerName);
                    }}
                    className="w-full flex items-center gap-3 p-3 rounded-lg text-left transition-all hover:bg-white/5"
                    style={{
                      background: conv.unread ? "rgba(255,215,0,0.04)" : "transparent",
                      border: `1px solid ${conv.unread ? "rgba(255,215,0,0.1)" : "rgba(255,255,255,0.04)"}`,
                    }}
                    data-testid={`button-conversation-${conv.playerId}`}
                  >
                    <div
                      className="w-10 h-10 rounded-full flex items-center justify-center text-lg"
                      style={{ background: "rgba(255,215,0,0.1)", border: "1px solid rgba(255,215,0,0.2)" }}
                    >
                      {conv.playerEmoji}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-mono text-sm font-bold text-foreground truncate">{conv.playerName}</p>
                        <span className="text-[10px] text-muted-foreground/50 whitespace-nowrap">{conv.lastTime}</span>
                      </div>
                      <p className="text-xs text-muted-foreground truncate">{conv.lastMessage}</p>
                    </div>
                    {conv.unread && (
                      <div className="w-2 h-2 rounded-full bg-primary flex-shrink-0" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col h-[calc(100vh-3.5rem)]">
            <div className="flex-1 overflow-y-auto py-4 space-y-3">
              {conversationMessages.length === 0 ? (
                <div className="text-center py-10">
                  <MessageCircle className="w-8 h-8 text-muted-foreground/30 mx-auto mb-2" />
                  <p className="text-xs text-muted-foreground">Start the conversation!</p>
                </div>
              ) : (
                conversationMessages.map((msg) => {
                  const isMine = msg.senderId === currentPlayer?.id;
                  return (
                    <motion.div
                      key={msg.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`flex ${isMine ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className="max-w-[75%] rounded-lg px-4 py-2.5"
                        style={{
                          background: isMine
                            ? "linear-gradient(135deg, rgba(212,175,55,0.15) 0%, rgba(212,175,55,0.08) 100%)"
                            : "rgba(255,255,255,0.04)",
                          border: `1px solid ${isMine ? "rgba(212,175,55,0.2)" : "rgba(255,255,255,0.06)"}`,
                        }}
                        data-testid={`message-${msg.id}`}
                      >
                        {!isMine && (
                          <p className="text-[10px] font-mono text-primary/70 mb-1">{msg.senderName}</p>
                        )}
                        <p className="text-sm text-foreground">{msg.content}</p>
                        <p className="text-[10px] text-muted-foreground/40 mt-1 text-right">
                          {msg.createdAt ? new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ""}
                        </p>
                      </div>
                    </motion.div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            <div
              className="border-t border-border/30 py-3 flex items-center gap-2"
              style={{ background: "rgba(10,12,20,0.9)" }}
            >
              <input
                type="text"
                placeholder="Type a message..."
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSend()}
                className="flex-1 px-4 py-2.5 rounded-md font-mono text-sm bg-background/50 border border-border/40 text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary/50"
                maxLength={500}
                data-testid="input-message"
              />
              <Button
                size="icon"
                onClick={handleSend}
                disabled={!messageText.trim() || sendMutation.isPending}
                data-testid="button-send"
              >
                <Send className="w-4 h-4" />
              </Button>
            </div>
          </div>
        )}
      </div>
      <BottomNav />
    </div>
  );
}
