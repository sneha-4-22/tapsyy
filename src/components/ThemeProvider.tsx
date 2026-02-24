/**
 * ThemeProvider.tsx  (v2)
 *
 * - Sets data-theme on <html>
 * - Also sets background-color directly on <html> so there's
 *   zero "black flash" between the body and the card.
 * - Persists to localStorage.
 * - Floating toggle pill bottom-left (auto-rendered).
 */

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { motion, AnimatePresence } from "framer-motion";

export type ThemeId = "electric" | "midnight" | "paper";

interface ThemeMeta {
  id: ThemeId;
  label: string;
  description: string;
  preview: [string, string];   // [bg, accent]
  emoji: string;
  /** Applied directly to <html> bg so no flash */
  bgColor: string;
}

export const THEMES: ThemeMeta[] = [
  {
    id: "electric",
    label: "Electric Glass",
    description: "True black · Neon teal · Outfit",
    preview: ["#0a0a12", "#00ffc8"],
    emoji: "⚡",
    bgColor: "#0a0a12",
  },
  {
    id: "midnight",
    label: "Midnight Bloom",
    description: "Deep navy · Peach coral · Playfair",
    preview: ["#0d1b2a", "#f4a261"],
    emoji: "🌙",
    bgColor: "#0d1b2a",
  },
  {
    id: "paper",
    label: "Paper Craft",
    description: "Warm parchment · Ink red · Baskerville",
    preview: ["#f0eeea", "#c0392b"],
    emoji: "📄",
    bgColor: "#f0eeea",
  },
];

interface ThemeContextValue {
  theme: ThemeId;
  setTheme: (id: ThemeId) => void;
  toggleNext: () => void;
  themeMeta: ThemeMeta;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "electric",
  setTheme: () => {},
  toggleNext: () => {},
  themeMeta: THEMES[0],
});

export const useTheme = () => useContext(ThemeContext);

const STORAGE_KEY = "tapsy_theme";

// ─── Provider ─────────────────────────────────────────────────
export const ThemeProvider = ({ children }: { children: ReactNode }) => {
  const [theme, setThemeState] = useState<ThemeId>(() => {
    const saved = typeof window !== "undefined"
      ? (localStorage.getItem(STORAGE_KEY) as ThemeId | null)
      : null;
    return (saved && THEMES.find((t) => t.id === saved)) ? saved : "electric";
  });

  useEffect(() => {
    const meta = THEMES.find((t) => t.id === theme)!;
    const html = document.documentElement;

    // Set data-theme so CSS variables kick in
    html.setAttribute("data-theme", theme);

    // Set bg color DIRECTLY on html element — kills the black body flash
    html.style.backgroundColor = meta.bgColor;
    html.style.color = theme === "paper" ? "#1a1008" : "#f0f0f8";

    localStorage.setItem(STORAGE_KEY, theme);
  }, [theme]);

  const setTheme = (id: ThemeId) => setThemeState(id);
  const toggleNext = () => {
    const idx = THEMES.findIndex((t) => t.id === theme);
    setTheme(THEMES[(idx + 1) % THEMES.length].id);
  };
  const themeMeta = THEMES.find((t) => t.id === theme)!;

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleNext, themeMeta }}>
      {children}
      <ThemeToggle />
    </ThemeContext.Provider>
  );
};

// ─── Floating toggle ──────────────────────────────────────────
export const ThemeToggle = () => {
  const { theme, setTheme, themeMeta } = useTheme();
  const [open, setOpen] = useState(false);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [open]);

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      style={{
        position: "fixed",
        bottom: "24px",
        left: "24px",
        zIndex: 9999,
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-start",
        gap: "6px",
      }}
    >
      {/* ── Picker panel ─────────────────────────────────── */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            style={{
              background: "var(--glass-bg)",
              border: "1px solid var(--glass-border)",
              borderRadius: "var(--radius-lg)",
              boxShadow: "var(--shadow-card)",
              padding: "8px",
              display: "flex",
              flexDirection: "column",
              gap: "3px",
              minWidth: "220px",
              backdropFilter: "blur(20px)",
              WebkitBackdropFilter: "blur(20px)",
              // Override any body transition on this element
              transition: "none",
            }}
          >
            {/* Header */}
            <div
              style={{
                fontFamily: "var(--font-mono)",
                fontSize: "8px",
                letterSpacing: "2px",
                textTransform: "uppercase",
                color: "var(--fg-muted)",
                padding: "4px 8px 8px",
                borderBottom: "1px solid var(--border)",
                marginBottom: "2px",
              }}
            >
              Choose Theme
            </div>

            {THEMES.map((t) => {
              const isActive = t.id === theme;
              return (
                <motion.button
                  key={t.id}
                  whileHover={{ x: 2 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => { setTheme(t.id); setOpen(false); }}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    padding: "9px 10px",
                    borderRadius: "var(--radius-sm)",
                    border: isActive
                      ? "1px solid var(--primary)"
                      : "1px solid transparent",
                    background: isActive ? "var(--badge-bg)" : "transparent",
                    cursor: "pointer",
                    width: "100%",
                    textAlign: "left",
                    transition: "background 0.15s ease",
                  }}
                >
                  {/* Swatch */}
                  <div
                    style={{
                      width: "30px",
                      height: "30px",
                      borderRadius: "7px",
                      background: t.bgColor,
                      border: "1px solid rgba(128,128,128,0.2)",
                      flexShrink: 0,
                      position: "relative",
                      overflow: "hidden",
                    }}
                  >
                    {/* Accent quarter-circle */}
                    <div
                      style={{
                        position: "absolute",
                        bottom: 0,
                        right: 0,
                        width: "16px",
                        height: "16px",
                        borderRadius: "7px 0 0 0",
                        background: t.preview[1],
                      }}
                    />
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontFamily: "var(--font-heading)",
                        fontWeight: 700,
                        fontSize: "12px",
                        color: isActive ? "var(--primary)" : "var(--fg)",
                        lineHeight: 1.25,
                      }}
                    >
                      {t.emoji} {t.label}
                    </div>
                    <div
                      style={{
                        fontFamily: "var(--font-mono)",
                        fontSize: "8px",
                        color: "var(--fg-muted)",
                        letterSpacing: "0.3px",
                        marginTop: "2px",
                      }}
                    >
                      {t.description}
                    </div>
                  </div>

                  {isActive && (
                    <div
                      style={{
                        width: "6px",
                        height: "6px",
                        borderRadius: "50%",
                        background: "var(--primary)",
                        flexShrink: 0,
                      }}
                    />
                  )}
                </motion.button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Trigger pill ─────────────────────────────────── */}
      <motion.button
        whileHover={{ scale: 1.04 }}
        whileTap={{ scale: 0.96 }}
        onClick={() => setOpen((v) => !v)}
        style={{
          display: "flex",
          alignItems: "center",
          gap: "8px",
          padding: "7px 13px",
          borderRadius: "9999px",
          background: "var(--glass-bg)",
          border: "1px solid var(--border-strong)",
          boxShadow: "var(--shadow-card)",
          cursor: "pointer",
          backdropFilter: "blur(16px)",
          WebkitBackdropFilter: "blur(16px)",
          color: "var(--fg)",
          fontFamily: "var(--font-body)",
          fontSize: "12px",
          fontWeight: 500,
          transition: "transform 0.15s ease",
          whiteSpace: "nowrap",
        }}
      >
        {/* Swatch dot */}
        <div
          style={{
            width: "16px",
            height: "16px",
            borderRadius: "50%",
            background: `linear-gradient(135deg, ${themeMeta.preview[0]} 55%, ${themeMeta.preview[1]} 55%)`,
            border: "1.5px solid rgba(128,128,128,0.25)",
            flexShrink: 0,
          }}
        />
        <span style={{ color: "var(--fg-muted)" }}>
          {themeMeta.emoji} {themeMeta.label}
        </span>
        <motion.span
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ duration: 0.2 }}
          style={{ color: "var(--fg-subtle)", fontSize: "9px" }}
        >
          ▲
        </motion.span>
      </motion.button>
    </div>
  );
};

export default ThemeProvider;