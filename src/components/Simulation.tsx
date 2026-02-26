import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Zap, ArrowRight, Send, Loader2, User, Sparkles, ChevronRight } from "lucide-react";
import {
  generateSimulation,
  generateFollowUp,
  type SimulationScenario,
  type SimulationResponse,
} from "@/services/simulationService";
import type { CardContentSummary } from "@/components/Assessment";

// ─── Props ────────────────────────────────────────────────────────────────────

interface SimulationProps {
  courseTitle: string;
  courseTopic: string;
  courseCards: CardContentSummary[];
  courseId: string;
  onComplete: (responses: SimulationResponse[]) => void;
}

// ─── Typewriter hook ──────────────────────────────────────────────────────────

const useTypewriter = (text: string, speed = 16, active = true) => {
  const [displayed, setDisplayed] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!active || !text) { setDisplayed(text); setDone(true); return; }
    setDisplayed("");
    setDone(false);
    let i = 0;
    const id = setInterval(() => {
      setDisplayed(text.slice(0, i + 1));
      i++;
      if (i >= text.length) { clearInterval(id); setDone(true); }
    }, speed);
    return () => clearInterval(id);
  }, [text, active]);

  return { displayed, done };
};

// ─── Auto-resize textarea ─────────────────────────────────────────────────────

const AutoTextarea = ({
  value, onChange, placeholder, disabled, onSubmit,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  disabled: boolean;
  onSubmit: () => void;
}) => {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (ref.current) {
      ref.current.style.height = "auto";
      ref.current.style.height = ref.current.scrollHeight + "px";
    }
  }, [value]);

  return (
    <textarea
      ref={ref}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) onSubmit(); }}
      placeholder={placeholder}
      disabled={disabled}
      rows={3}
      className="w-full resize-none outline-none font-sans"
      style={{
        background: "var(--muted)",
        border: "1.5px solid var(--border)",
        borderRadius: "16px",
        padding: "13px 16px",
        fontSize: "13px",
        lineHeight: "1.65",
        color: "var(--fg)",
        overflow: "hidden",
        minHeight: "86px",
        transition: "border-color 0.2s",
        fontFamily: "inherit",
      }}
      onFocus={(e) => (e.target.style.borderColor = "var(--secondary, #a78bfa)")}
      onBlur={(e) => (e.target.style.borderColor = "var(--border)")}
    />
  );
};

// ─── Chat bubble ──────────────────────────────────────────────────────────────

const Bubble = ({
  role, text, animate = false,
}: {
  role: "ai" | "learner";
  text: string;
  animate?: boolean;
}) => {
  const { displayed, done } = useTypewriter(text, 14, animate && role === "ai");
  const content = animate && role === "ai" ? displayed : text;
  const isAI = role === "ai";

  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className={`flex gap-2.5 items-end ${isAI ? "" : "flex-row-reverse"}`}
    >
      {/* Avatar */}
      <div
        className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0 mb-0.5"
        style={{
          background: isAI
            ? "linear-gradient(135deg, var(--secondary, #a78bfa) 0%, var(--primary, #7c3aed) 100%)"
            : "var(--muted)",
          border: "1px solid var(--border)",
        }}
      >
        {isAI
          ? <Sparkles className="w-3 h-3 text-white" />
          : <User className="w-3 h-3" style={{ color: "var(--fg-muted)" }} />
        }
      </div>

      {/* Bubble */}
      <div
        className="max-w-[80%] text-[13px] leading-relaxed"
        style={{
          padding: "11px 15px",
          borderRadius: isAI ? "4px 18px 18px 18px" : "18px 4px 18px 18px",
          background: isAI ? "var(--muted)" : "rgba(var(--secondary-rgb, 167,139,250), 0.12)",
          border: isAI
            ? "1px solid var(--border)"
            : "1px solid rgba(var(--secondary-rgb, 167,139,250), 0.3)",
          color: "var(--fg)",
        }}
      >
        {content}
        {animate && role === "ai" && !done && (
          <span
            className="inline-block w-0.5 h-3.5 ml-0.5 align-text-bottom rounded-full"
            style={{
              background: "var(--secondary, #a78bfa)",
              animation: "sim-blink 0.8s step-end infinite",
            }}
          />
        )}
      </div>
    </motion.div>
  );
};

// ─── Progress bar ─────────────────────────────────────────────────────────────

const ProgressTrack = ({ current, total }: { current: number; total: number }) => (
  <div className="flex items-center gap-2">
    <div className="flex gap-1.5 items-center">
      {Array.from({ length: total }).map((_, i) => (
        <div
          key={i}
          className="h-1.5 rounded-full transition-all duration-500"
          style={{
            width: i < current ? "18px" : "6px",
            background: i < current
              ? "var(--secondary, #a78bfa)"
              : i === current
              ? "var(--fg)"
              : "var(--border)",
            opacity: i === current ? 0.85 : i < current ? 0.65 : 0.3,
          }}
        />
      ))}
    </div>
    <span className="text-[10px] font-bold tabular-nums" style={{ color: "var(--fg-muted)", opacity: 0.5 }}>
      {current}/{total}
    </span>
  </div>
);

// ─── Main Simulation Component ────────────────────────────────────────────────

const Simulation = ({ courseTitle, courseTopic, courseCards, courseId, onComplete }: SimulationProps) => {
  type Phase = "loading" | "intro" | "conversation" | "thinking" | "done";

  const [phase, setPhase] = useState<Phase>("loading");
  const [scenario, setScenario] = useState<SimulationScenario | null>(null);
  const [history, setHistory] = useState<SimulationResponse[]>([]);
  const [currentQ, setCurrentQ] = useState<{ text: string; type: "opening" | "followup"; index: number } | null>(null);
  const [animateLatest, setAnimateLatest] = useState(false);
  const [inputValue, setInputValue] = useState("");

  const scrollRef = useRef<HTMLDivElement>(null);

  // Load scenario
  useEffect(() => {
    generateSimulation(courseTopic, courseCards, courseId).then(({ scenario: s }) => {
      setScenario(s);
      setPhase("intro");
    });
  }, [courseTopic]);

  // Auto-scroll
  useEffect(() => {
    setTimeout(() => {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
    }, 80);
  }, [history, currentQ, phase]);

  const startConversation = () => {
    if (!scenario) return;
    setCurrentQ({ text: scenario.openingQuestion, type: "opening", index: 0 });
    setAnimateLatest(true);
    setPhase("conversation");
  };

  const handleSubmit = async () => {
    if (!inputValue.trim() || !scenario || phase === "thinking") return;

    const response = inputValue.trim();
    setInputValue("");

    const entry: SimulationResponse = {
      questionIndex: currentQ!.index,
      questionText: currentQ!.text,
      questionType: currentQ!.type,
      learnerResponse: response,
      timestamp: new Date().toISOString(),
    };

    const newHistory = [...history, entry];
    setHistory(newHistory);
    setCurrentQ(null);

    const nextIndex = currentQ!.index + 1;

    if (nextIndex >= scenario.totalQuestions) {
      setPhase("done");
      onComplete(newHistory);
      return;
    }

    // Get follow-up
    setPhase("thinking");
    const followUp = await generateFollowUp(
      courseTopic,
      scenario.scenario,
      newHistory,
      nextIndex
    );

    setCurrentQ({ text: followUp, type: "followup", index: nextIndex });
    setAnimateLatest(true);
    setPhase("conversation");
  };

  // ── LOADING ──────────────────────────────────────────────────────────────────
  if (phase === "loading") {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-4 px-6 py-14">
        <motion.div
          animate={{ rotate: [0, 10, -10, 0] }}
          transition={{ repeat: Infinity, duration: 2.5, ease: "easeInOut" }}
          className="w-14 h-14 rounded-2xl flex items-center justify-center"
          style={{ background: "var(--muted)", border: "1px solid var(--border)" }}
        >
          <Zap className="w-6 h-6 text-secondary" />
        </motion.div>
        <p className="font-heading text-sm font-bold text-center" style={{ color: "var(--fg)" }}>
          Building your simulation…
        </p>
        <p className="text-xs text-center" style={{ color: "var(--fg-muted)", opacity: 0.6 }}>
          Real-world scenario based on {courseTopic}
        </p>
        <div className="flex gap-1.5 mt-1">
          {[0, 1, 2].map((i) => (
            <motion.div
              key={i}
              className="w-1.5 h-1.5 rounded-full"
              style={{ background: "var(--secondary, #a78bfa)", opacity: 0.5 }}
              animate={{ opacity: [0.3, 1, 0.3] }}
              transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.2 }}
            />
          ))}
        </div>
      </div>
    );
  }

  // ── INTRO ─────────────────────────────────────────────────────────────────────
  if (phase === "intro" && scenario) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex-1 flex flex-col px-5 py-5 gap-4 max-w-sm mx-auto w-full"
      >
        {/* Label bar */}
        <div
          className="flex items-center justify-between px-3 py-2 rounded-2xl"
          style={{ background: "var(--muted)", border: "1px solid var(--border)" }}
        >
          <div className="flex items-center gap-2">
            <Zap className="w-3.5 h-3.5 text-secondary" />
            <span className="text-[10px] font-bold uppercase tracking-widest text-secondary">
              Simulation
            </span>
          </div>
          <span className="text-[10px] font-bold uppercase tracking-widest" style={{ color: "var(--fg-muted)", opacity: 0.45 }}>
            {scenario.totalQuestions} questions
          </span>
        </div>

        {/* Title + context */}
        <div>
          <h2
            className="font-heading font-extrabold leading-tight mb-1.5"
            style={{ fontSize: "21px", color: "var(--fg)", letterSpacing: "-0.02em" }}
          >
            {scenario.title}
          </h2>
          <p className="text-xs leading-relaxed" style={{ color: "var(--fg-muted)", opacity: 0.7 }}>
            {scenario.context}
          </p>
        </div>

        {/* Scenario card */}
        <div
          className="rounded-2xl p-4 flex-1"
          style={{ background: "var(--muted)", border: "1px solid var(--border)" }}
        >
          <p
            className="text-[10px] font-bold uppercase tracking-widest mb-2.5"
            style={{ color: "var(--fg-muted)", opacity: 0.45 }}
          >
            🎬 The Situation
          </p>
          <p className="text-[13px] leading-[1.72]" style={{ color: "var(--fg)", opacity: 0.9 }}>
            {scenario.scenario}
          </p>
        </div>

        {/* What to expect */}
        <div
          className="rounded-2xl px-4 py-3"
          style={{
            background: "rgba(var(--secondary-rgb, 167,139,250), 0.07)",
            border: "1px solid rgba(var(--secondary-rgb, 167,139,250), 0.2)",
          }}
        >
          <p className="text-[11px] leading-relaxed" style={{ color: "var(--fg-muted)", opacity: 0.8 }}>
            💬 Write freely — there are{" "}
            <strong style={{ color: "var(--fg)" }}>no right or wrong answers</strong>. Your responses
            help your instructor understand how you think.
          </p>
        </div>

        {/* CTA */}
        <motion.button
          whileTap={{ scale: 0.97 }}
          whileHover={{ scale: 1.02 }}
          onClick={startConversation}
          className="w-full py-4 rounded-2xl font-heading font-extrabold text-sm flex items-center justify-center gap-2 text-white"
          style={{
            background: "linear-gradient(135deg, var(--secondary, #a78bfa) 0%, var(--primary, #7c3aed) 100%)",
            border: "none",
          }}
        >
          Begin Simulation <ArrowRight className="w-4 h-4" />
        </motion.button>
      </motion.div>
    );
  }

  // ── CONVERSATION ──────────────────────────────────────────────────────────────
  if ((phase === "conversation" || phase === "thinking") && scenario) {
    const answeredCount = history.length;
    const isLast = currentQ?.index === scenario.totalQuestions - 1;

    return (
      <div className="flex-1 flex flex-col max-w-sm mx-auto w-full min-h-0">
        {/* Header */}
        <div
          className="flex items-center justify-between px-5 pt-4 pb-2 shrink-0"
        >
          <div>
            <p
              className="text-[11px] font-bold uppercase tracking-widest mb-1.5"
              style={{ color: "var(--secondary, #a78bfa)" }}
            >
              {scenario.title}
            </p>
            <ProgressTrack current={answeredCount} total={scenario.totalQuestions} />
          </div>
        </div>

        {/* Chat scroll area */}
        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto px-4 py-2 flex flex-col gap-3"
          style={{ scrollbarWidth: "none" }}
        >
          {/* Scenario context pill */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="rounded-xl px-3 py-2.5 text-[11px] leading-relaxed"
            style={{
              background: "var(--muted)",
              border: "1px solid var(--border)",
              color: "var(--fg-muted)",
              opacity: 0.65,
            }}
          >
            <span
              className="block text-[9px] font-bold uppercase tracking-widest mb-1"
              style={{ opacity: 0.5 }}
            >
              Scenario
            </span>
            {scenario.scenario.slice(0, 110)}…
          </motion.div>

          {/* Past exchanges */}
          {history.map((ex, i) => (
            <div key={i} className="flex flex-col gap-2.5">
              <Bubble role="ai" text={ex.questionText} animate={false} />
              <Bubble role="learner" text={ex.learnerResponse} animate={false} />
            </div>
          ))}

          {/* Current question */}
          {currentQ && (
            <Bubble
              key={`q-${currentQ.index}`}
              role="ai"
              text={currentQ.text}
              animate={animateLatest}
            />
          )}

          {/* AI thinking dots */}
          {phase === "thinking" && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-center gap-2.5"
            >
              <div
                className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0"
                style={{
                  background: "linear-gradient(135deg, var(--secondary, #a78bfa), var(--primary, #7c3aed))",
                }}
              >
                <Loader2 className="w-3 h-3 text-white" style={{ animation: "sim-spin 1s linear infinite" }} />
              </div>
              <div
                className="flex gap-1 items-center px-3.5 py-2.5 rounded-2xl"
                style={{ background: "var(--muted)", border: "1px solid var(--border)", borderRadius: "4px 18px 18px 18px" }}
              >
                {[0, 1, 2].map((i) => (
                  <motion.div
                    key={i}
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ background: "var(--fg-muted)", opacity: 0.4 }}
                    animate={{ opacity: [0.3, 0.9, 0.3], y: [0, -3, 0] }}
                    transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.15 }}
                  />
                ))}
              </div>
            </motion.div>
          )}
        </div>

        {/* Input area */}
        <AnimatePresence>
          {currentQ && phase === "conversation" && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              className="px-4 pb-5 pt-3 shrink-0"
              style={{ borderTop: "1px solid var(--border)" }}
            >
              <AutoTextarea
                value={inputValue}
                onChange={setInputValue}
                placeholder="Write your response… no right or wrong answer."
                disabled={phase !== "conversation"}
                onSubmit={handleSubmit}
              />
              <div className="flex items-center justify-between mt-2.5">
                <p
                  className="text-[10px]"
                  style={{ color: "var(--fg-muted)", opacity: 0.4, letterSpacing: "0.04em" }}
                >
                  {isLast ? "Last question" : `${scenario.totalQuestions - answeredCount - 1} more after this`}
                  {" · "}⌘↵ to send
                </p>
                <motion.button
                  whileTap={{ scale: 0.95 }}
                  whileHover={inputValue.trim() ? { scale: 1.05 } : {}}
                  onClick={handleSubmit}
                  disabled={!inputValue.trim()}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl font-heading font-bold text-xs"
                  style={{
                    background: inputValue.trim()
                      ? "linear-gradient(135deg, var(--secondary, #a78bfa), var(--primary, #7c3aed))"
                      : "var(--muted)",
                    color: inputValue.trim() ? "white" : "var(--fg-muted)",
                    border: "none",
                    opacity: inputValue.trim() ? 1 : 0.4,
                    transition: "all 0.2s",
                    cursor: inputValue.trim() ? "pointer" : "default",
                  }}
                >
                  {isLast ? <>Finish <ChevronRight className="w-3.5 h-3.5" /></> : <>Send <Send className="w-3 h-3" /></>}
                </motion.button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  // ── DONE ──────────────────────────────────────────────────────────────────────
  if (phase === "done") {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="flex-1 flex flex-col items-center px-5 py-6 gap-4 max-w-sm mx-auto w-full text-center overflow-y-auto"
      >
        <motion.span
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 280, delay: 0.1 }}
          className="text-5xl"
        >
          🧠
        </motion.span>

        <div>
          <h2
            className="font-heading font-extrabold mb-2"
            style={{ fontSize: "22px", color: "var(--fg)", letterSpacing: "-0.02em" }}
          >
            Simulation Complete
          </h2>
          <p className="text-xs leading-relaxed" style={{ color: "var(--fg-muted)", opacity: 0.75 }}>
            Your responses have been saved. Your instructor will review how you approached the scenario —
            there was nothing to score here, just your thinking.
          </p>
        </div>

        {/* Response summary */}
        <div
          className="w-full rounded-2xl overflow-hidden"
          style={{ background: "var(--muted)", border: "1px solid var(--border)" }}
        >
          <div
            className="px-4 py-2.5"
            style={{ borderBottom: "1px solid var(--border)" }}
          >
            <p className="text-[10px] font-bold uppercase tracking-widest text-left" style={{ color: "var(--fg-muted)", opacity: 0.45 }}>
              Your responses
            </p>
          </div>
          {history.map((ex, i) => (
            <div
              key={i}
              className="px-4 py-3 text-left"
              style={{ borderBottom: i < history.length - 1 ? "1px solid var(--border)" : "none" }}
            >
              <p className="text-[10px] mb-1 font-medium" style={{ color: "var(--fg-muted)", opacity: 0.55 }}>
                Q{i + 1} · {ex.questionText.length > 65 ? ex.questionText.slice(0, 65) + "…" : ex.questionText}
              </p>
              <p className="text-xs leading-relaxed" style={{ color: "var(--fg)" }}>
                {ex.learnerResponse.length > 100
                  ? ex.learnerResponse.slice(0, 100) + "…"
                  : ex.learnerResponse}
              </p>
            </div>
          ))}
        </div>
      </motion.div>
    );
  }

  return null;
};

export default Simulation;
export type { SimulationResponse };

// Inject keyframes once
if (typeof document !== "undefined" && !document.getElementById("sim-keyframes")) {
  const s = document.createElement("style");
  s.id = "sim-keyframes";
  s.textContent = `
    @keyframes sim-blink { 50% { opacity: 0; } }
    @keyframes sim-spin { to { transform: rotate(360deg); } }
  `;
  document.head.appendChild(s);
}