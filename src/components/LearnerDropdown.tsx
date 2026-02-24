// ═══════════════════════════════════════════════════════════
// LEARNER DROPDOWN — custom styled, no native select weirdness
// Replace the existing LearnerDropdown component in CourseEditor.tsx
// ═══════════════════════════════════════════════════════════

import { useState, useRef, useEffect } from "react";
import { Users, ChevronDown, Check } from "lucide-react";

const LearnerDropdown = ({
  value,
  onChange,
  emailOptions,
  totalLearners,
}: {
  value: string;
  onChange: (v: string) => void;
  emailOptions: string[];
  totalLearners: number;
}) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const allOptions = [
    { value: "all", label: `All learners (${totalLearners})`, isAll: true },
    ...emailOptions.map((email) => ({ value: email, label: email, isAll: false })),
  ];

  const selected = allOptions.find((o) => o.value === value) ?? allOptions[0];

  return (
    <div ref={ref} style={{ position: "relative", minWidth: "200px" }}>
      {/* Trigger */}
      <button
        onClick={() => setOpen((v) => !v)}
        style={{
          display: "flex",
          alignItems: "center",
          gap: "6px",
          width: "100%",
          padding: "6px 10px 6px 8px",
          background: "var(--input-bg)",
          border: "1px solid var(--border)",
          borderRadius: "var(--radius-md)",
          color: "var(--fg)",
          fontSize: "12px",
          cursor: "pointer",
          fontFamily: "var(--font-body)",
          transition: "border-color 0.15s ease",
        }}
        onMouseEnter={(e) =>
          (e.currentTarget.style.borderColor = "var(--primary)")
        }
        onMouseLeave={(e) =>
          (e.currentTarget.style.borderColor = "var(--border)")
        }
      >
        <Users
          style={{ width: "12px", height: "12px", color: "var(--fg-muted)", flexShrink: 0 }}
        />
        <span style={{ flex: 1, textAlign: "left", color: "var(--fg)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {selected.isAll ? (
            <>
              <span style={{ color: "var(--fg-muted)" }}>👥 </span>
              {selected.label}
            </>
          ) : (
            <>
              <span style={{ color: "var(--fg-muted)" }}>👤 </span>
              {selected.label}
            </>
          )}
        </span>
        <ChevronDown
          style={{
            width: "12px",
            height: "12px",
            color: "var(--fg-muted)",
            flexShrink: 0,
            transform: open ? "rotate(180deg)" : "rotate(0deg)",
            transition: "transform 0.2s ease",
          }}
        />
      </button>

      {/* Dropdown panel */}
      {open && (
        <div
          style={{
            position: "absolute",
            top: "calc(100% + 4px)",
            right: 0,
            minWidth: "100%",
            background: "var(--bg-card, var(--glass-bg))",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-md)",
            boxShadow: "var(--shadow-card)",
            backdropFilter: "blur(16px)",
            WebkitBackdropFilter: "blur(16px)",
            zIndex: 100,
            overflow: "hidden",
            padding: "4px",
          }}
        >
          {allOptions.map((opt) => {
            const isActive = opt.value === value;
            return (
              <button
                key={opt.value}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  width: "100%",
                  padding: "8px 10px",
                  background: isActive
                    ? "color-mix(in srgb, var(--primary) 12%, transparent)"
                    : "transparent",
                  border: "none",
                  borderRadius: "calc(var(--radius-md) - 2px)",
                  color: isActive ? "var(--primary)" : "var(--fg)",
                  fontSize: "12px",
                  cursor: "pointer",
                  fontFamily: "var(--font-body)",
                  textAlign: "left",
                  transition: "background 0.12s ease",
                  whiteSpace: "nowrap",
                }}
                onMouseEnter={(e) => {
                  if (!isActive)
                    e.currentTarget.style.background = "var(--nav-hover, var(--muted))";
                }}
                onMouseLeave={(e) => {
                  if (!isActive) e.currentTarget.style.background = "transparent";
                }}
              >
                {/* Icon */}
                <span style={{ fontSize: "11px", flexShrink: 0 }}>
                  {opt.isAll ? "👥" : "👤"}
                </span>

                {/* Label */}
                <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis" }}>
                  {opt.label}
                </span>

                {/* Active check */}
                {isActive && (
                  <Check
                    style={{
                      width: "11px",
                      height: "11px",
                      color: "var(--primary)",
                      flexShrink: 0,
                    }}
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default LearnerDropdown;
