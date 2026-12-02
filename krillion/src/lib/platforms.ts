/** Platform family for a RAWG platform slug — drives the small platform icons on cards. */
export function parentOf(slug: string): string {
  if (slug === "pc") return "pc";
  if (/^(playstation|ps-vita|psp)/.test(slug)) return "playstation";
  if (/^xbox/.test(slug)) return "xbox";
  if (/^(nintendo|wii|game-boy|nes|snes|gamecube|3ds|famicom)/.test(slug)) return "nintendo";
  if (slug === "ios") return "ios";
  if (slug === "android") return "android";
  if (/^(macos|macintosh|apple)/.test(slug)) return "mac";
  if (slug === "linux") return "linux";
  if (slug === "web") return "web";
  return "other";
}

export const PARENT_LABELS: Record<string, string> = {
  pc: "PC",
  playstation: "PlayStation",
  xbox: "Xbox",
  nintendo: "Nintendo",
  ios: "iOS",
  android: "Android",
  mac: "macOS",
  linux: "Linux",
  web: "Web",
  other: "Other",
};

/**
 * Platform filters offered in Discover. Each maps to one or more RAWG platform slugs; ids are
 * resolved at runtime from RAWG's platform list, so a platform RAWG doesn't list is shown as
 * unavailable rather than guessed.
 */
export const PLATFORM_FILTERS: { key: string; label: string; slugs: string[]; note?: string }[] = [
  { key: "pc", label: "PC", slugs: ["pc"] },
  { key: "ps5", label: "PlayStation 5", slugs: ["playstation5"] },
  { key: "ps4", label: "PlayStation 4", slugs: ["playstation4"] },
  { key: "xsx", label: "Xbox Series X/S", slugs: ["xbox-series-x"] },
  { key: "xone", label: "Xbox One", slugs: ["xbox-one"] },
  { key: "switch", label: "Nintendo Switch", slugs: ["nintendo-switch"] },
  { key: "switch2", label: "Nintendo Switch 2", slugs: ["nintendo-switch-2"] },
  {
    key: "steamdeck",
    label: "Steam Deck",
    slugs: [],
    note: "RAWG doesn't track Steam Deck compatibility. Deck support is shown on game pages when Steam provides it.",
  },
  { key: "android", label: "Android", slugs: ["android"] },
  { key: "ios", label: "iOS", slugs: ["ios"] },
  {
    key: "retro",
    label: "Retro consoles",
    slugs: [
      "nes", "snes", "nintendo-64", "gamecube", "game-boy", "game-boy-color", "game-boy-advance",
      "playstation1", "playstation2", "psp", "sega-master-system", "genesis", "sega-saturn", "dreamcast",
      "sega-cd", "game-gear", "atari-2600", "atari-7800", "jaguar", "neogeo", "3do", "commodore-amiga", "xbox-old",
    ],
  },
];

/** Gameplay-mode and feature filters that map to RAWG tags (slugs). */
export const TAG_FILTERS = [
  { slug: "singleplayer", label: "Single-player", group: "modes" },
  { slug: "multiplayer", label: "Multiplayer", group: "modes" },
  { slug: "co-op", label: "Co-op", group: "modes" },
  { slug: "online-co-op", label: "Online co-op", group: "modes" },
  { slug: "local-co-op", label: "Local co-op", group: "modes" },
  { slug: "split-screen", label: "Split screen", group: "modes" },
  { slug: "pvp", label: "PvP", group: "modes" },
  { slug: "open-world", label: "Open world", group: "features" },
  { slug: "free-to-play", label: "Free to play", group: "features" },
  { slug: "full-controller-support", label: "Full controller support", group: "features" },
] as const;
