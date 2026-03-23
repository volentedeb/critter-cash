export interface AnimalAvatar {
  id: string;
  emoji: string;
  name: string;
  bg: string;
}

export const AVATARS: AnimalAvatar[] = [
  { id: "pig",     emoji: "🐷", name: "Penny",   bg: "#f9a8d4" },
  { id: "dog",     emoji: "🐶", name: "Buddy",   bg: "#fcd34d" },
  { id: "cat",     emoji: "🐱", name: "Whiskers",bg: "#a78bfa" },
  { id: "chicken", emoji: "🐔", name: "Clucky",  bg: "#fde68a" },
  { id: "monkey",  emoji: "🐒", name: "Chico",   bg: "#86efac" },
  { id: "dolphin", emoji: "🐬", name: "Flipper", bg: "#7dd3fc" },
  { id: "panda",   emoji: "🐼", name: "Bamboo",  bg: "#d1d5db" },
  { id: "lion",    emoji: "🦁", name: "Leo",     bg: "#fbbf24" },
  { id: "fox",     emoji: "🦊", name: "Foxy",    bg: "#fb923c" },
  { id: "koala",   emoji: "🐨", name: "Kobi",    bg: "#94a3b8" },
  { id: "frog",    emoji: "🐸", name: "Hoppy",   bg: "#4ade80" },
  { id: "parrot",  emoji: "🦜", name: "Polly",   bg: "#34d399" },
];

export function getAvatar(id: string): AnimalAvatar {
  return AVATARS.find(a => a.id === id) ?? { id: "paw", emoji: "🐾", name: "Guest", bg: "#d4af37" };
}
