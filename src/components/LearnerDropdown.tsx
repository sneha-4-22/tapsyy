import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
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
  const [dropPos, setDropPos] = useState({ top: 0, left: 0 });
  const btnRef = useRef<HTMLButtonElement>(null);
  const dropRef = useRef<HTMLDivElement>(null);

  const calcPos = () => {
    if (!btnRef.current) return;
    const r = btnRef.current.getBoundingClientRect();
    setDropPos({
      top: r.bottom + 6,
      left: r.right - 220,
    });
  };

  const handleOpen = () => {
    calcPos();
    setOpen((v) => !v);
  };

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        btnRef.current && !btnRef.current.contains(target) &&
        dropRef.current && !dropRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    window.addEventListener("scroll", calcPos, true);
    window.addEventListener("resize", calcPos);
    return () => {
      window.removeEventListener("scroll", calcPos, true);
      window.removeEventListener("resize", calcPos);
    };
  }, [open]);

  const allOptions = [
    { value: "all", label: `All learners (${totalLearners})`, isAll: true },
    ...emailOptions.map((email) => ({ value: email, label: email, isAll: false })),
  ];

  const selected = allOptions.find((o) => o.value === value) ?? allOptions[0];

  const dropdown = open ? createPortal(
    <div
      ref={dropRef}
      style={{
        position: "fixed",
        top: dropPos.top,
        left: Math.max(8, dropPos.left),
        minWidth: "220px",
        background: "var(--bg-card, var(--glass-bg))",
        border: "1px solid var(--border-strong)",
        borderRadius: "var(--radius-md)",
        boxShadow: "var(--shadow-card)",
        backdropFilter: "blur(20px)",
        WebkitBackdropFilter: "blur(20px)",
        zIndex: 2147483647,
        padding: "4px",
      }}
    >
      {allOptions.map((opt) => {
        const isActive = opt.value === value;
        return (
          <button
            key={opt.value}
            onClick={() => { onChange(opt.value); setOpen(false); }}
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
              if (!isActive) e.currentTarget.style.background = "var(--nav-hover, var(--muted))";
            }}
            onMouseLeave={(e) => {
              if (!isActive) e.currentTarget.style.background = "transparent";
            }}
          >
            <span style={{ fontSize: "11px", flexShrink: 0 }}>{opt.isAll ? "👥" : "👤"}</span>
            <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", color: isActive ? "var(--primary)" : "var(--fg)" }}>
              {opt.label}
            </span>
            {isActive && (
              <Check style={{ width: "11px", height: "11px", color: "var(--primary)", flexShrink: 0 }} />
            )}
          </button>
        );
      })}
    </div>,
    document.body
  ) : null;

  return (
    <>
      <button
        ref={btnRef}
        onClick={handleOpen}
        style={{
          display: "flex",
          alignItems: "center",
          gap: "6px",
          minWidth: "200px",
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
        onMouseEnter={(e) => (e.currentTarget.style.borderColor = "var(--primary)")}
        onMouseLeave={(e) => (e.currentTarget.style.borderColor = "var(--border)")}
      >
        <Users style={{ width: "12px", height: "12px", color: "var(--fg-muted)", flexShrink: 0 }} />
        <span style={{ flex: 1, textAlign: "left", color: "var(--fg)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {selected.isAll ? <>👥 {selected.label}</> : <>👤 {selected.label}</>}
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
      {dropdown}
    </>
  );
};

export default LearnerDropdown;