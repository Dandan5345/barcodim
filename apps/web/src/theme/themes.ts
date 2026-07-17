// Shared theme registry — the single source of truth for the guest-page look.
// Both the live guest page (PublicEventPage) and the creation/manage previews
// render through GuestExperience using these definitions, so the preview always
// matches the real page exactly.

export interface PaletteDef {
  id: string;
  /** Hebrew display name */
  name: string;
  primary: string;
  accent: string;
  text: string;
  /** Panel/surface background — may be translucent for glass palettes */
  surface: string;
  /** Background gradient stops */
  bg1: string;
  bg2: string;
  /** Text/icon color that sits on top of the primary color */
  onPrimary: string;
  /** Translucent frosted surfaces (iOS glass) */
  glass?: boolean;
  /** Dark base — the shell uses light text */
  dark?: boolean;
}

export interface LayoutDef {
  id: string;
  /** Hebrew display name */
  name: string;
  /** Short Hebrew tagline shown under the name */
  tagline: string;
}

/** The theme as persisted on the event (all optional for back-compat). */
export interface EventTheme {
  layout?: string | undefined;
  palette?: string | undefined;
  primaryColor?: string | undefined;
  accentColor?: string | undefined;
  textColor?: string | undefined;
  surfaceColor?: string | undefined;
  /** Legacy field kept for events created before the new theme system. */
  backgroundStyle?: string | undefined;
  fontFamily?: string | undefined;
}

export interface ResolvedTheme {
  layout: string;
  palette: string;
  primary: string;
  accent: string;
  text: string;
  surface: string;
  bg1: string;
  bg2: string;
  onPrimary: string;
  glass: boolean;
  dark: boolean;
}

export const LAYOUTS: LayoutDef[] = [
  {
    id: "classic-wedding",
    name: "חתונה קלאסית",
    tagline: "אלגנטי, כפתורים ריבועיים וגריד צמוד",
  },
  { id: "vintage", name: "וינטג׳", tagline: "מסגרות רכות בסגנון פולרויד" },
  {
    id: "modern-minimal",
    name: "מודרני מינימלי",
    tagline: "קווים נקיים וכפתורי מתאר דקים",
  },
  {
    id: "bold-party",
    name: "מסיבה נועזת",
    tagline: "כפתורים עגולים גדולים וצבעוניות",
  },
  {
    id: "elegant-glass",
    name: "זכוכית אלגנטית",
    tagline: "פאנלים מטושטשים בסגנון iOS",
  },
  {
    id: "film-strip",
    name: "סרט צילום",
    tagline: "גלריה אופקית וסרגל פעולה תחתון",
  },
  { id: "magazine", name: "מגזין", tagline: "כותרת עריכה ושתי עמודות" },
  {
    id: "playful-bubbles",
    name: "בועות שובבות",
    tagline: "כרטיסים מעוגלים וכפתורים צפים",
  },
  {
    id: "dark-cinema",
    name: "קולנוע כהה",
    tagline: "רקע כהה, ממורכז וגלריה גדולה",
  },
  { id: "botanical", name: "בוטני", tagline: "פינות מעוטרות ומראה טבעי" },
  { id: "postcard", name: "גלויה", tagline: "מראה של גלויית נופש" },
];

export const PALETTES: PaletteDef[] = [
  {
    id: "blush",
    name: "ורוד רך",
    primary: "#d98a94",
    accent: "#b56576",
    text: "#4a2c34",
    surface: "rgba(255,255,255,0.72)",
    bg1: "#fbe9ec",
    bg2: "#f3d0d9",
    onPrimary: "#ffffff",
  },
  {
    id: "midnight",
    name: "חצות",
    primary: "#6c8cff",
    accent: "#a17cff",
    text: "#e8ecff",
    surface: "rgba(30,36,68,0.6)",
    bg1: "#10152e",
    bg2: "#1b2350",
    onPrimary: "#0a0f24",
    dark: true,
  },
  {
    id: "emerald",
    name: "אמרלד",
    primary: "#2fae76",
    accent: "#1f8a5b",
    text: "#103a2a",
    surface: "rgba(255,255,255,0.7)",
    bg1: "#dff5ea",
    bg2: "#bfe9d4",
    onPrimary: "#ffffff",
  },
  {
    id: "sunset",
    name: "שקיעה",
    primary: "#ff7a59",
    accent: "#ff477e",
    text: "#4a1f2b",
    surface: "rgba(255,255,255,0.7)",
    bg1: "#ffe3d3",
    bg2: "#ffc9d5",
    onPrimary: "#ffffff",
  },
  {
    id: "ocean",
    name: "אוקיינוס",
    primary: "#2f8fd0",
    accent: "#1f6fb0",
    text: "#0e2f47",
    surface: "rgba(255,255,255,0.72)",
    bg1: "#d9eefb",
    bg2: "#bfe0f3",
    onPrimary: "#ffffff",
  },
  {
    id: "gold-noir",
    name: "זהב־שחור",
    primary: "#caa24a",
    accent: "#b8860b",
    text: "#f4ecdc",
    surface: "rgba(20,18,14,0.6)",
    bg1: "#14110c",
    bg2: "#241d12",
    onPrimary: "#14110c",
    dark: true,
  },
  {
    id: "sepia",
    name: "ספיה",
    primary: "#a9743f",
    accent: "#855b30",
    text: "#3d2b1a",
    surface: "rgba(250,242,230,0.72)",
    bg1: "#efe1cd",
    bg2: "#e0cba8",
    onPrimary: "#ffffff",
  },
  {
    id: "lavender",
    name: "לבנדר",
    primary: "#9b7cd4",
    accent: "#7d5fb8",
    text: "#33254d",
    surface: "rgba(255,255,255,0.72)",
    bg1: "#ece3fb",
    bg2: "#dccbf5",
    onPrimary: "#ffffff",
  },
  {
    id: "coral",
    name: "אלמוג",
    primary: "#ff6b6b",
    accent: "#ee5253",
    text: "#4a1f22",
    surface: "rgba(255,255,255,0.72)",
    bg1: "#ffe0e0",
    bg2: "#ffc7c7",
    onPrimary: "#ffffff",
  },
  {
    id: "forest",
    name: "יער",
    primary: "#4a7c59",
    accent: "#35603f",
    text: "#1c3524",
    surface: "rgba(255,255,255,0.7)",
    bg1: "#dfeede",
    bg2: "#c2ddc2",
    onPrimary: "#ffffff",
  },
  {
    id: "rose-gold",
    name: "רוז־גולד",
    primary: "#d98c74",
    accent: "#c56b52",
    text: "#4a2a22",
    surface: "rgba(255,255,255,0.72)",
    bg1: "#f7e2da",
    bg2: "#f0cabc",
    onPrimary: "#ffffff",
  },
  {
    id: "mono",
    name: "שחור־לבן",
    primary: "#1a1a1a",
    accent: "#444444",
    text: "#111111",
    surface: "rgba(255,255,255,0.82)",
    bg1: "#f5f5f5",
    bg2: "#e2e2e2",
    onPrimary: "#ffffff",
  },
  {
    id: "ios-glass",
    name: "זכוכית iOS",
    primary: "#0a84ff",
    accent: "#64d2ff",
    text: "#0b1424",
    surface: "rgba(255,255,255,0.32)",
    bg1: "#eaf1ff",
    bg2: "#d6e2ff",
    onPrimary: "#ffffff",
    glass: true,
  },
  {
    id: "peach",
    name: "אפרסק",
    primary: "#ff9a76",
    accent: "#ff7e5f",
    text: "#4a2a1e",
    surface: "rgba(255,255,255,0.72)",
    bg1: "#ffe9de",
    bg2: "#ffd4c2",
    onPrimary: "#ffffff",
  },
  {
    id: "teal",
    name: "טורקיז",
    primary: "#17a2a2",
    accent: "#0e8080",
    text: "#0c3535",
    surface: "rgba(255,255,255,0.72)",
    bg1: "#d6f2f2",
    bg2: "#b3e6e6",
    onPrimary: "#ffffff",
  },
  {
    id: "burgundy",
    name: "בורדו",
    primary: "#c0555f",
    accent: "#8c2f39",
    text: "#f4e3e0",
    surface: "rgba(28,12,14,0.55)",
    bg1: "#2a0d12",
    bg2: "#451820",
    onPrimary: "#ffffff",
    dark: true,
  },
  {
    id: "sky",
    name: "תכלת",
    primary: "#4aa8ff",
    accent: "#2f8fe0",
    text: "#0e2c47",
    surface: "rgba(255,255,255,0.72)",
    bg1: "#e2f1ff",
    bg2: "#c7e4ff",
    onPrimary: "#ffffff",
  },
  {
    id: "sand",
    name: "חול",
    primary: "#c2a878",
    accent: "#a88c5a",
    text: "#43371f",
    surface: "rgba(255,255,255,0.72)",
    bg1: "#f2ead6",
    bg2: "#e4d5b3",
    onPrimary: "#ffffff",
  },
  {
    id: "plum",
    name: "שזיף",
    primary: "#a35cc0",
    accent: "#7d3c98",
    text: "#f2e6f5",
    surface: "rgba(28,14,32,0.55)",
    bg1: "#2a1233",
    bg2: "#431a52",
    onPrimary: "#ffffff",
    dark: true,
  },
  {
    id: "mint",
    name: "מנטה",
    primary: "#3ec9a7",
    accent: "#2aa588",
    text: "#103a30",
    surface: "rgba(255,255,255,0.72)",
    bg1: "#dcf7ee",
    bg2: "#bdeede",
    onPrimary: "#ffffff",
  },
];

export const DEFAULT_LAYOUT = "classic-wedding";
export const DEFAULT_PALETTE = "gold-noir";

const paletteById = new Map(PALETTES.map((palette) => [palette.id, palette]));
const layoutIds = new Set(LAYOUTS.map((layout) => layout.id));

/** Legacy `backgroundStyle` → new layout+palette pairing. */
const LEGACY_MAP: Record<string, { layout: string; palette: string }> = {
  glass: { layout: "elegant-glass", palette: "ios-glass" },
  soft: { layout: "modern-minimal", palette: "blush" },
  classic: { layout: "classic-wedding", palette: "gold-noir" },
};

export function paletteDef(id: string | undefined): PaletteDef {
  return (id && paletteById.get(id)) || paletteById.get(DEFAULT_PALETTE)!;
}

/**
 * Resolve a stored (possibly legacy or partial) theme into a fully-populated
 * theme with per-token colors, applying any custom color overrides.
 */
export function resolveTheme(theme: EventTheme | undefined): ResolvedTheme {
  const legacy = theme?.backgroundStyle
    ? LEGACY_MAP[theme.backgroundStyle]
    : undefined;
  const layout =
    theme?.layout && layoutIds.has(theme.layout)
      ? theme.layout
      : (legacy?.layout ?? DEFAULT_LAYOUT);
  const paletteId =
    theme?.palette && paletteById.has(theme.palette)
      ? theme.palette
      : (legacy?.palette ?? DEFAULT_PALETTE);
  const palette = paletteDef(paletteId);
  return {
    layout,
    palette: paletteId,
    primary: theme?.primaryColor || palette.primary,
    accent: theme?.accentColor || palette.accent,
    text: theme?.textColor || palette.text,
    surface: theme?.surfaceColor || palette.surface,
    bg1: palette.bg1,
    bg2: palette.bg2,
    onPrimary: palette.onPrimary,
    glass: Boolean(palette.glass),
    dark: Boolean(palette.dark),
  };
}

/** CSS custom properties consumed by guest-experience.css. */
export function themeVars(theme: ResolvedTheme): React.CSSProperties {
  return {
    "--gx-primary": theme.primary,
    "--gx-accent": theme.accent,
    "--gx-text": theme.text,
    "--gx-surface": theme.surface,
    "--gx-bg-1": theme.bg1,
    "--gx-bg-2": theme.bg2,
    "--gx-on-primary": theme.onPrimary,
    // Legacy token still referenced by a few chrome styles
    "--event-color": theme.primary,
  } as React.CSSProperties;
}

/** Root className for the guest shell (live + preview share this). */
export function themeClassName(theme: ResolvedTheme, extra = ""): string {
  return [
    "gx-root",
    `gx-palette-${theme.palette}`,
    theme.glass ? "gx-glass" : "",
    theme.dark ? "gx-dark" : "",
    extra,
  ]
    .filter(Boolean)
    .join(" ");
}
