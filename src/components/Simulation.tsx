import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Zap, ArrowRight, Send, Loader2, ChevronRight, Brain } from "lucide-react";
import {
  generateSimulation,
  generateFollowUp,
  type SimulationScenario,
  type SimulationResponse,
} from "@/services/simulationService";
import type { CardContentSummary } from "@/components/Assessment";

interface SimulationProps {
  courseTitle: string;
  courseTopic: string;
  courseCards: CardContentSummary[];
  courseId: string;
  onComplete: (responses: SimulationResponse[]) => void;
}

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
      ref.current.style.height = Math.min(ref.current.scrollHeight, 120) + "px";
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
        background: "transparent",
        border: "none",
        padding: "0",
        fontSize: "14px",
        lineHeight: "1.65",
        color: "var(--fg)",
        overflow: "hidden",
        minHeight: "60px",
        fontFamily: "inherit",
      }}
    />
  );
};

// ─── Main Simulation Component ────────────────────────────────────────────────
// This renders ONLY card inner content — no card shell.
// LearnerView wraps it in the same glass-card shell as learning cards.
const Simulation = ({ courseTitle, courseTopic, courseCards, courseId, onComplete }: SimulationProps) => {
  type Phase = "loading" | "intro" | "question" | "thinking" | "done";

  const [phase, setPhase] = useState<Phase>("loading");
  const [scenario, setScenario] = useState<SimulationScenario | null>(null);
  const [history, setHistory] = useState<SimulationResponse[]>([]);
  const [currentQ, setCurrentQ] = useState<{ text: string; type: "opening" | "followup"; index: number } | null>(null);
  const [inputValue, setInputValue] = useState("");

  useEffect(() => {
    generateSimulation(courseTopic, courseCards, courseId).then(({ scenario: s }) => {
      setScenario(s);
      setPhase("intro");
    });
  }, [courseTopic]);

  const startConversation = () => {
    if (!scenario) return;
    setCurrentQ({ text: scenario.openingQuestion, type: "opening", index: 0 });
    setPhase("question");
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

    const nextIndex = currentQ!.index + 1;

    if (nextIndex >= scenario.totalQuestions) {
      setPhase("done");
      onComplete(newHistory);
      return;
    }

    setPhase("thinking");
    const followUp = await generateFollowUp(
      courseTopic,
      scenario.scenario,
      newHistory,
      nextIndex
    );

    setCurrentQ({ text: followUp, type: "followup", index: nextIndex });
    setPhase("question");
  };

  // ── LOADING ──────────────────────────────────────────────────────────────────
  if (phase === "loading") {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-5 px-8 pt-16 pb-6">
        <motion.div
          animate={{ rotate: [0, 10, -10, 0] }}
          transition={{ repeat: Infinity, duration: 2.5, ease: "easeInOut" }}
          className="w-16 h-16 rounded-2xl flex items-center justify-center"
          style={{ background: "var(--muted)", border: "1px solid var(--border)" }}
        >
          <Zap className="w-7 h-7 text-secondary" />
        </motion.div>
        <div className="text-center">
          <p className="font-heading text-xl font-bold mb-2" style={{ color: "var(--fg)" }}>
            Building your simulation…
          </p>
          <p className="text-sm" style={{ color: "var(--fg-muted)", opacity: 0.7 }}>
            Real-world scenario based on {courseTopic}
          </p>
        </div>
        <div className="flex gap-1.5">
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
        className="flex-1 flex flex-col px-6 pt-20 pb-4 gap-4 overflow-y-auto"
      >
        {/* Title + context */}
        <div>
         
          <h2 className="font-heading font-extrabold leading-tight mb-1.5"
            style={{ fontSize: "22px", color: "var(--fg)", letterSpacing: "-0.02em" }}>
            {scenario.title}
          </h2>
          <p className="text-xs leading-relaxed" style={{ color: "var(--fg-muted)", opacity: 0.7 }}>
            {scenario.context}
          </p>
        </div>

        {/* Scenario card */}
        <div className="rounded-2xl p-4 flex-1 overflow-y-auto"
          style={{ background: "var(--muted)", border: "1px solid var(--border)" }}>
          <p className="text-[10px] font-bold uppercase tracking-widest mb-2.5"
            style={{ color: "var(--fg-muted)", opacity: 0.45 }}>
            🎬 The Situation
          </p>
          <p className="text-[13px] leading-[1.72]" style={{ color: "var(--fg)", opacity: 0.9 }}>
            {scenario.scenario}
          </p>
        </div>

        {/* Note */}
        <div className="rounded-2xl px-4 py-3"
          style={{ background: "rgba(var(--secondary-rgb,167,139,250),0.07)", border: "1px solid rgba(var(--secondary-rgb,167,139,250),0.2)" }}>
          <p className="text-[11px] leading-relaxed" style={{ color: "var(--fg-muted)", opacity: 0.8 }}>
            💬 Write freely — there are{" "}
            <strong style={{ color: "var(--fg)" }}>no right or wrong answers</strong>.
          </p>
        </div>

        {/* CTA */}
        <motion.button
          whileTap={{ scale: 0.97 }}
          whileHover={{ scale: 1.02 }}
          onClick={startConversation}
          className="w-full py-4 rounded-2xl font-heading font-extrabold text-sm flex items-center justify-center gap-2 text-white"
          style={{ background: "linear-gradient(135deg, var(--secondary,#a78bfa) 0%, var(--primary,#7c3aed) 100%)" }}
        >
          Begin Simulation <ArrowRight className="w-4 h-4" />
        </motion.button>
      </motion.div>
    );
  }

  // ── QUESTION ──────────────────────────────────────────────────────────────────
  if ((phase === "question" || phase === "thinking") && scenario && currentQ) {
    const answeredCount = history.length;
    const isLast = currentQ.index === scenario.totalQuestions - 1;
    const progress = (answeredCount / scenario.totalQuestions) * 100;

    return (
      <div className="flex-1 flex flex-col pt-16 pb-4 overflow-hidden">
        {/* Progress bar */}
        <div className="px-6 mb-4">
          <div className="h-0.5 rounded-full overflow-hidden" style={{ background: "var(--muted)" }}>
            <motion.div
              className="h-full rounded-full"
              style={{ background: "var(--secondary,#a78bfa)" }}
              animate={{ width: `${progress}%` }}
              transition={{ duration: 0.4 }}
            />
          </div>
          <div className="flex justify-between mt-1.5">
            <span className="text-[9px]" style={{ color: "var(--fg-muted)", opacity: 0.4 }}>
              {currentQ.type === "opening" ? "Opening question" : `Follow-up ${currentQ.index}`}
            </span>
            <span className="text-[9px] font-mono" style={{ color: "var(--fg-muted)", opacity: 0.4 }}>
              {answeredCount}/{scenario.totalQuestions}
            </span>
          </div>
        </div>

        {/* Question card — floats in the middle */}
        <div className="flex-1 px-6 overflow-y-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={`q-${currentQ.index}`}
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.35, ease: [0.23, 1, 0.32, 1] }}
              className="flex flex-col items-center justify-center text-center gap-5 py-8"
            >
              <motion.div
                initial={{ scale: 0, rotate: -10 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: "spring", stiffness: 300, delay: 0.1 }}
                className="w-14 h-14 rounded-2xl flex items-center justify-center"
                style={{
                  background: "rgba(var(--secondary-rgb,167,139,250),0.1)",
                  border: "1px solid rgba(var(--secondary-rgb,167,139,250),0.2)",
                }}
              >
                <Brain className="w-7 h-7 text-secondary" />
              </motion.div>

              <motion.h2
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15, duration: 0.4 }}
                className="font-heading font-bold leading-snug tracking-tight"
                style={{ fontSize: "19px", color: "var(--fg)" }}
              >
                {currentQ.text.replace(/\*+([^*]+)\*+/g, "$1")}
              </motion.h2>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Input area pinned at bottom */}
        <div className="px-4 pb-1 shrink-0">
          <AnimatePresence mode="wait">
            {phase === "question" && (
              <motion.div
                key="input"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                transition={{ delay: 0.2, duration: 0.3 }}
                className="rounded-2xl px-4 pt-3 pb-3"
                style={{ background: "var(--muted)", border: "1px solid var(--border)" }}
              >
                <AutoTextarea
                  value={inputValue}
                  onChange={setInputValue}
                  placeholder="Write your response… no right or wrong answer."
                  disabled={false}
                  onSubmit={handleSubmit}
                />
                <div className="flex items-center justify-between mt-2 pt-2"
                  style={{ borderTop: "1px solid var(--border)" }}>
                  <p className="text-[10px]" style={{ color: "var(--fg-muted)", opacity: 0.4 }}>
                    {isLast ? "Last question" : `${scenario.totalQuestions - answeredCount - 1} more`} · ⌘↵
                  </p>
                  <motion.button
                    whileTap={{ scale: 0.95 }}
                    whileHover={inputValue.trim() ? { scale: 1.05 } : {}}
                    onClick={handleSubmit}
                    disabled={!inputValue.trim()}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl font-heading font-bold text-xs"
                    style={{
                      background: inputValue.trim()
                        ? "linear-gradient(135deg,var(--secondary,#a78bfa),var(--primary,#7c3aed))"
                        : "var(--muted)",
                      color: inputValue.trim() ? "white" : "var(--fg-muted)",
                      border: "none",
                      opacity: inputValue.trim() ? 1 : 0.35,
                      transition: "all 0.2s",
                    }}
                  >
                    {isLast ? <>Finish <ChevronRight className="w-3.5 h-3.5" /></> : <>Send <Send className="w-3 h-3" /></>}
                  </motion.button>
                </div>
              </motion.div>
            )}

            {phase === "thinking" && (
              <motion.div
                key="thinking"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex items-center justify-center gap-3 py-4 rounded-2xl"
                style={{ background: "var(--muted)", border: "1px solid var(--border)" }}
              >
                <Loader2 className="w-4 h-4 text-secondary animate-spin" />
                <span className="text-xs font-medium" style={{ color: "var(--fg-muted)", opacity: 0.6 }}>
                  Preparing next question…
                </span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    );
  }

  // ── DONE ──────────────────────────────────────────────────────────────────────
  if (phase === "done") {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex-1 flex flex-col items-center px-6 pt-16 pb-4 gap-4 text-center overflow-y-auto"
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
          <h2 className="font-heading font-extrabold mb-2"
            style={{ fontSize: "22px", color: "var(--fg)", letterSpacing: "-0.02em" }}>
            Simulation Complete
          </h2>
          <p className="text-xs leading-relaxed" style={{ color: "var(--fg-muted)", opacity: 0.75 }}>
            Your responses have been saved. Your instructor will review how you approached the scenario —
            there was nothing to score here, just your thinking.
          </p>
        </div>

        {/* Response summary */}
        <div className="w-full rounded-2xl overflow-hidden"
          style={{ background: "var(--muted)", border: "1px solid var(--border)" }}>
          <div className="px-4 py-2.5" style={{ borderBottom: "1px solid var(--border)" }}>
            <p className="text-[10px] font-bold uppercase tracking-widest text-left"
              style={{ color: "var(--fg-muted)", opacity: 0.45 }}>
              Your responses
            </p>
          </div>
          {history.map((ex, i) => (
            <div key={i} className="px-4 py-3 text-left"
              style={{ borderBottom: i < history.length - 1 ? "1px solid var(--border)" : "none" }}>
              <p className="text-[10px] mb-1 font-medium" style={{ color: "var(--fg-muted)", opacity: 0.55 }}>
                Q{i + 1} · {ex.questionText.length > 65 ? ex.questionText.slice(0, 65) + "…" : ex.questionText}
              </p>
              <p className="text-xs leading-relaxed" style={{ color: "var(--fg)" }}>
                {ex.learnerResponse.length > 100 ? ex.learnerResponse.slice(0, 100) + "…" : ex.learnerResponse}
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