import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import type { Player } from "@shared/schema";
import { getAvatar } from "@/lib/avatars";

interface Props {
  style?: React.CSSProperties;
}

export default function AvatarBadge({ style }: Props) {
  const [, setLocation] = useLocation();
  const { data: player } = useQuery<Player>({ queryKey: ["/api/player"] });

  const avatar = getAvatar(player?.avatarEmoji ?? "");

  return (
    <button
      onClick={() => setLocation("/profile")}
      data-testid="button-avatar-badge"
      style={{
        position: "absolute",
        top: "2%",
        left: "3%",
        width: 42,
        height: 42,
        borderRadius: "50%",
        background: avatar.bg,
        border: "2.5px solid rgba(212,175,55,.7)",
        boxShadow: "0 2px 10px rgba(0,0,0,.4)",
        fontSize: 22,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        cursor: "pointer",
        zIndex: 10,
        padding: 0,
        ...style,
      }}
      aria-label="Open profile"
    >
      {avatar.emoji}
    </button>
  );
}
