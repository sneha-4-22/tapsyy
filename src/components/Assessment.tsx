import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Brain, ArrowRight, Target, ChevronLeft, ChevronRight } from "lucide-react";

export interface AssessmentQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  sourceCardIndex: number;
  sourceCardType: string;
  conceptTag: string;
}
export interface CardContentSummary {
  type: string;
  title?: string;
  body?: string;
  question?: string;
  options?: { text: string; isCorrect?: boolean }[];
  explanation?: string;
}

interface AssessmentProps {
  courseTitle: string;
  courseTopic: string;
  type: "pre" | "post";
  preScore?: number;
  onComplete: (score: number, answers: number[], questions: AssessmentQuestion[]) => void;
  cachedQuestions?: AssessmentQuestion[];
  courseCards?: CardContentSummary[];
}

const API_KEY = import.meta.env.VITE_GEMINI_API_KEY;

export const generateAssessmentFromContent = async (
  topic: string,
  courseCards: CardContentSummary[]
): Promise<AssessmentQuestion[]> => {
  const contentParts: string[] = [];
  courseCards.forEach((card, idx) => {
    if (card.type === "info" && card.title)
      contentParts.push(`[Card ${idx + 1} - Concept] "${card.title}": ${card.body ?? ""}`);
    else if (card.type === "quiz" && card.question) {
      const correct = card.options?.find((o) => o.isCorrect)?.text ?? "";
      contentParts.push(
        `[Card ${idx + 1} - Quiz] Q: "${card.question}" → Correct: "${correct}". ${card.explanation ? `Explanation: ${card.explanation}` : ""}`
      );
    } else if (card.type === "poll" && card.question)
      contentParts.push(`[Card ${idx + 1} - Poll] "${card.question}"`);
    else if (card.type === "video" && card.title)
      contentParts.push(`[Card ${idx + 1} - Video] "${card.title}": ${card.body ?? ""}`);
    else if (card.type === "podcast" && card.title)
      contentParts.push(`[Card ${idx + 1} - Deep Dive] "${card.title}"`);
  });


  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{
          parts: [{
            text: `You are creating a knowledge assessment for a microlearning course on: "${topic}"

This course has ${courseCards.length} cards. Here is the complete course content:

${contentParts.join("\n\n")}

Generate between 3 and 20 MCQs that COMPREHENSIVELY cover this content.
Rules:
- Each question MUST come from a specific card (record 0-based index)
- Each question has exactly 4 options (A–D), one correct
- Mix easy and medium difficulty
- Derive questions DIRECTLY from content above

Return ONLY a valid JSON array, no markdown:
[{"question":"...","options":["...","...","...","..."],"correctIndex":0,"sourceCardIndex":0,"sourceCardType":"info","conceptTag":"Short label"}]`,
          }],
        }],
        generationConfig: { temperature: 0.4, maxOutputTokens: 4096 },
      }),
    }
  );
  const data = await res.json();
  const raw = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "[]";
  const parsed = JSON.parse(raw.replace(/```json\n?|```\n?/g, "").trim());
  return parsed.map((q: any, i: number) => ({
    question: q.question ?? "",
    options: q.options ?? [],
    correctIndex: q.correctIndex ?? 0,
    sourceCardIndex: q.sourceCardIndex ?? i % courseCards.length,
    sourceCardType: q.sourceCardType ?? "info",
    conceptTag: q.conceptTag ?? topic,
  }));
};

export const generateAssessmentQuestions = async (
  topic: string
): Promise<AssessmentQuestion[]> => {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{
          parts: [{
            text: `Generate 5 MCQs to assess foundational knowledge of: "${topic}"
Each question has 4 options, one correct. Be practical, not trivial.
Return ONLY valid JSON array:
[{"question":"...","options":["...","...","...","..."],"correctIndex":0,"sourceCardIndex":0,"sourceCardType":"info","conceptTag":"topic"}]`,
          }],
        }],
        generationConfig: { temperature: 0.6, maxOutputTokens: 2048 },
      }),
    }
  );
  const data = await res.json();
  const raw = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "[]";
  const parsed = JSON.parse(raw.replace(/```json\n?|```\n?/g, "").trim());
  return parsed.map((q: any, i: number) => ({
    question: q.question ?? "",
    options: q.options ?? [],
    correctIndex: q.correctIndex ?? 0,
    sourceCardIndex: i,
    sourceCardType: "info",
    conceptTag: topic,
  }));
};

const ScoreRing = ({ score, size = 100 }: { score: number; size?: number }) => {
  const r = (size - 10) / 2;
  const circ = 2 * Math.PI * r;
  const fill = (score / 100) * circ;
  const strokeClass =
    score >= 80 ? "stroke-emerald-500" : score >= 50 ? "stroke-amber-400" : "stroke-red-500";
  const textClass =
    score >= 80 ? "text-emerald-500" : score >= 50 ? "text-amber-400" : "text-red-500";

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2} cy={size / 2} r={r}
          fill="none" className="stroke-border" strokeWidth={8}
        />
        <motion.circle
          cx={size / 2} cy={size / 2} r={r}
          fill="none" className={strokeClass}
          strokeWidth={8} strokeLinecap="round"
          initial={{ strokeDasharray: `0 ${circ}` }}
          animate={{ strokeDasharray: `${fill} ${circ - fill}` }}
          transition={{ duration: 1, ease: "easeOut" }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className={`font-heading font-bold text-2xl ${textClass}`}>{score}%</span>
      </div>
    </div>
  );
};

// ─── Option badge — pure Tailwind, zero inline style ──────────────────────────

const OptionBadge = ({
  letter,
  revealed,
  isCorrect,
  isSelected,
}: {
  letter: string;
  revealed: boolean;
  isCorrect: boolean;
  isSelected: boolean;
}) => {
  const base = "w-7 h-7 rounded-lg flex items-center justify-center text-xs border shrink-0 font-bold transition-all";
  if (revealed && isCorrect)
    return <span className={`${base} bg-emerald-500/15 border-emerald-500/30 text-emerald-500`}>✓</span>;
  if (revealed && isSelected && !isCorrect)
    return <span className={`${base} bg-red-500/15 border-red-500/30 text-red-500`}>✗</span>;
  if (isSelected)
    return <span className={`${base} bg-primary border-transparent text-primary-foreground`}>{letter}</span>;
  return <span className={`${base} bg-background border-border text-muted-foreground`}>{letter}</span>;
};

const Assessment = ({
  courseTitle,
  courseTopic,
  type,
  preScore,
  onComplete,
  cachedQuestions,
  courseCards,
}: AssessmentProps) => {
  const [questions, setQuestions] = useState<AssessmentQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [current, setCurrent] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<number[]>([]);
  const [showResult, setShowResult] = useState(false);
  const [finalScore, setFinalScore] = useState(0);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        if (cachedQuestions && cachedQuestions.length > 0) {
          setQuestions(cachedQuestions);
        } else if (courseCards && courseCards.length > 0) {
          setQuestions(await generateAssessmentFromContent(courseTopic, courseCards));
        } else {
          setQuestions(await generateAssessmentQuestions(courseTopic));
        }
      } catch {
        setQuestions([{
          question: `What is the most important aspect of ${courseTopic}?`,
          options: ["Understanding fundamentals", "Skipping basics", "Avoiding practice", "Ignoring feedback"],
          correctIndex: 0,
          sourceCardIndex: 0,
          sourceCardType: "info",
          conceptTag: courseTopic,
        }]);
      }
      setLoading(false);
    };
    load();
  }, [courseTopic, type]);

  useEffect(() => {
    if (questions.length > 0) setSelectedAnswers(new Array(questions.length).fill(-1));
  }, [questions.length]);

  const currentAnswer = selectedAnswers[current] ?? -1;
  const hasAnswered = currentAnswer !== -1;
  const isFirst = current === 0;
  const isLast = current === questions.length - 1;

  const handleSelect = (idx: number) => {
    if (hasAnswered) return;
    setSelectedAnswers((prev) => { const u = [...prev]; u[current] = idx; return u; });
  };

  const handleNext = () => {
    if (!hasAnswered) return;
    if (isLast) {
      const correct = selectedAnswers.filter((ans, i) => ans === questions[i].correctIndex).length;
      setFinalScore(Math.round((correct / questions.length) * 100));
      setShowResult(true);
    } else {
      setCurrent((c) => c + 1);
    }
  };

  const handlePrev = () => { if (!isFirst) setCurrent((c) => c - 1); };

  // ── LOADING ───────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-5 px-8 pt-16 pb-6">
        <motion.div
          animate={{ scale: [1, 1.15, 1] }}
          transition={{ repeat: Infinity, duration: 1.5 }}
          className="w-16 h-16 rounded-2xl flex items-center justify-center bg-muted border border-border"
        >
          <Brain className="w-7 h-7 text-primary" />
        </motion.div>
        <div className="text-center">
          <p className="font-heading text-xl font-bold mb-2 text-foreground">
            {type === "pre" ? "Analysing course content..." : "Preparing final assessment..."}
          </p>
          <p className="text-sm text-muted-foreground">
            {type === "pre" ? "Building your personalised quiz" : "Same questions, see your growth"}
          </p>
        </div>
        <div className="flex gap-1.5 mt-2">
          {[0, 1, 2].map((i) => (
            <motion.div key={i} className="w-1.5 h-1.5 rounded-full bg-primary/50"
              animate={{ opacity: [0.3, 1, 0.3] }}
              transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.2 }} />
          ))}
        </div>
      </div>
    );
  }

  // ── RESULT: PRE ───────────────────────────────────────────────────────────────
  if (showResult && type === "pre") {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
        className="flex-1 flex flex-col items-center justify-center px-8 pt-16 pb-4 text-center overflow-y-auto"
      >
        <motion.span
          initial={{ scale: 0 }} animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 260 }}
          className="text-5xl block mb-4"
        >✅</motion.span>
        <h2 className="font-heading text-2xl font-bold mb-2 text-foreground">Pre-check done!</h2>
        <p className="text-sm mb-2 text-muted-foreground">We've mapped your current understanding.</p>
        <p className="text-xs mb-6 text-muted-foreground/60">
          Your results will be revealed after you complete the course 🎯
        </p>
        <div className="w-full mb-6 p-4 rounded-2xl text-left bg-muted border border-border">
          <p className="text-xs font-bold mb-1 text-primary">✨ Personalised Learning Activated</p>
          <p className="text-xs text-muted-foreground">
            Based on your responses, we'll tailor your learning path for maximum impact.
          </p>
        </div>
        <motion.button
          whileTap={{ scale: 0.97 }} whileHover={{ scale: 1.02 }}
          onClick={() => onComplete(finalScore, selectedAnswers, questions)}
          className="w-full py-3.5 rounded-2xl font-heading font-bold text-sm flex items-center justify-center gap-2 bg-primary text-primary-foreground"
        >
          Start Learning <ArrowRight className="w-4 h-4" />
        </motion.button>
      </motion.div>
    );
  }

  // ── RESULT: POST ──────────────────────────────────────────────────────────────
  if (showResult && type === "post") {
    const correct = selectedAnswers.filter((ans, i) => ans === questions[i].correctIndex).length;
    const diff = finalScore - (preScore ?? 0);
    const growthClass = diff > 0 ? "text-emerald-500" : diff === 0 ? "text-amber-400" : "text-red-500";

    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
        className="flex-1 flex flex-col items-center px-6 pt-16 pb-4 text-center overflow-y-auto"
      >
        <ScoreRing score={finalScore} size={100} />
        <h2 className="font-heading text-xl font-bold mt-4 mb-1 text-foreground">Assessment Complete!</h2>
        <p className="text-sm mb-5 text-muted-foreground">{correct} out of {questions.length} correct</p>

        {preScore !== undefined && (
          <div className="mb-5 p-4 rounded-2xl w-full text-left bg-muted border border-border">
            <p className="text-[10px] uppercase tracking-wider mb-3 text-muted-foreground">📊 Learning Growth</p>
            <div className="flex items-center gap-3">
              <div className="text-center flex-1">
                <div className="text-2xl font-heading font-bold text-muted-foreground">{preScore}%</div>
                <div className="text-[9px] mt-0.5 text-muted-foreground/60">Before course</div>
              </div>
              <div className="flex flex-col items-center px-2">
                <div className={`text-base font-heading font-bold ${growthClass}`}>
                  {diff > 0 ? `+${diff}%` : diff === 0 ? "→" : `${diff}%`}
                </div>
              </div>
              <div className="text-center flex-1">
                <div className={`text-2xl font-heading font-bold ${growthClass}`}>{finalScore}%</div>
                <div className="text-[9px] mt-0.5 text-muted-foreground/60">After course</div>
              </div>
            </div>
            {diff > 0 && (
              <p className="text-xs text-emerald-500 text-center mt-3 font-medium">
                🚀 {diff}% improvement! Great job!
              </p>
            )}
          </div>
        )}

        <div className="w-full mb-5 space-y-2">
          <p className="text-[10px] uppercase tracking-wider text-left mb-2 text-muted-foreground">
            📝 Question Review
          </p>
          {questions.map((q, i) => {
            const userAns = selectedAnswers[i];
            const isCorrect = userAns === q.correctIndex;
            return (
              <div key={i} className={`p-3 rounded-2xl border text-left ${isCorrect ? "border-emerald-500/20 bg-emerald-500/5" : "border-red-500/20 bg-red-500/5"}`}>
                <p className="text-[11px] font-medium mb-1.5 leading-snug text-foreground">{q.question}</p>
                <div className="flex items-start gap-1.5">
                  <span className={`text-[10px] mt-0.5 ${isCorrect ? "text-emerald-500" : "text-red-500"}`}>
                    {isCorrect ? "✓" : "✗"}
                  </span>
                  <div>
                    {!isCorrect && <p className="text-[10px] text-red-500">You: {q.options[userAns] ?? "—"}</p>}
                    <p className="text-[10px] text-emerald-500">Correct: {q.options[q.correctIndex]}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <motion.button
          whileTap={{ scale: 0.97 }} whileHover={{ scale: 1.02 }}
          onClick={() => onComplete(finalScore, selectedAnswers, questions)}
          className="w-full py-3.5 rounded-2xl font-heading font-bold text-sm flex items-center justify-center gap-2 bg-primary text-primary-foreground"
        >
          See My Full Report <Target className="w-4 h-4" />
        </motion.button>
      </motion.div>
    );
  }

  // ── QUESTION VIEW ─────────────────────────────────────────────────────────────
  const q = questions[current];

  return (
    <div className="flex-1 flex flex-col min-h-0">

      <AnimatePresence mode="wait">
        <motion.div
          key={current}
          initial={{ opacity: 0, x: 40 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -40 }}
          transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
          className="flex-1 flex flex-col px-6 pt-20 pb-4 overflow-y-auto"
        >
          {/* Progress bar */}
          <div className="mb-6">
            <div className="h-0.5 rounded-full overflow-hidden bg-muted">
              <motion.div
                className="h-full rounded-full bg-primary"
                animate={{ width: `${((current + 1) / questions.length) * 100}%` }}
                transition={{ duration: 0.4 }}
              />
            </div>
            <div className="flex justify-between items-center mt-2">
              <p className="text-[9px] text-muted-foreground/50">
                {type === "pre" ? "Answer honestly — no right or wrong yet" : "Choose the best answer"}
              </p>
              <span className="text-[9px] font-mono font-bold text-muted-foreground/50">
                {current + 1} / {questions.length}
              </span>
            </div>
          </div>

          {/* Question text */}
          <h2 className="font-heading text-xl font-bold mb-6 leading-snug text-foreground">
            {q.question.replace(/\*+([^*]+)\*+/g, "$1")}
          </h2>

          {/* Options */}
          <div className="space-y-2.5 flex-1">
            {q.options.map((opt, i) => {
              const isSelected = currentAnswer === i;
              const isCorrect = i === q.correctIndex;
              // For POST: reveal correct/wrong after answering
              // For PRE: just show selected state, no correct/wrong reveal
              const revealResult = hasAnswered && type === "post";
              const optClass = revealResult
                ? isCorrect
                  ? "border-emerald-500/40 bg-emerald-500/5 text-emerald-400"
                  : isSelected
                  ? "border-red-500/40 bg-red-500/10 text-red-400"
                  : "opacity-35 border-border bg-muted text-foreground"
                : isSelected
                ? "border-primary/60 bg-primary/10 text-primary"
                : hasAnswered
                ? "opacity-50 border-border bg-muted text-foreground"
                : "border-border bg-muted text-foreground hover:border-primary/40 hover:bg-primary/5";

              return (
                <motion.button
                  key={i}
                  whileTap={!hasAnswered ? { scale: 0.98 } : {}}
                  onClick={() => handleSelect(i)}
                  disabled={hasAnswered}
                  className={`w-full text-left px-4 py-3.5 rounded-2xl border text-sm font-bold transition-all flex items-center gap-3 ${optClass}`}
                >
                  <OptionBadge
                    letter={String.fromCharCode(65 + i)}
                    revealed={revealResult}
                    isCorrect={isCorrect}
                    isSelected={isSelected}
                  />
                  {opt.replace(/\*+([^*]+)\*+/g, "$1")}
                </motion.button>
              );
            })}
          </div>

          {hasAnswered && type === "pre" && (
            <motion.p
              initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="text-center text-[11px] mt-4 font-bold text-muted-foreground/50"
            >
              {isLast ? "Hit Submit to finish" : "Tap Next to continue →"}
            </motion.p>
          )}
        </motion.div>
      </AnimatePresence>

      {/* ── Bottom nav ── */}
      <div className="shrink-0 flex items-center justify-between px-4 py-3 border-t border-border">

        <button
          onClick={handlePrev}
          disabled={isFirst}
          className={`flex items-center gap-1.5 px-5 py-2.5 rounded-xl font-heading font-bold text-sm transition-all active:scale-95 bg-muted border border-border text-muted-foreground ${isFirst ? "opacity-0 pointer-events-none" : ""}`}
        >
          <ChevronLeft className="w-4 h-4" /> Back
        </button>

        {/* Dots — only these need CSS vars since Tailwind can't express dynamic widths */}
        <div className="flex items-center gap-1.5">
          {Array.from({ length: Math.min(questions.length, 5) }).map((_, i) => (
            <div
              key={i}
              className={`rounded-full transition-all duration-300 h-[5px] ${
                i === current % 5
                  ? "w-[18px] bg-primary"
                  : selectedAnswers[i] !== -1
                  ? "w-[5px] bg-muted-foreground"
                  : "w-[5px] bg-border"
              }`}
            />
          ))}
        </div>

        <button
          onClick={handleNext}
          disabled={!hasAnswered}
          className={`flex items-center gap-1.5 px-5 py-2.5 rounded-xl font-heading font-bold text-sm transition-all active:scale-95 shadow-lg text-primary-foreground ${
            isLast ? "bg-secondary" : "bg-primary"
          } ${!hasAnswered ? "opacity-40 cursor-not-allowed" : ""}`}
        >
          {isLast ? "Submit" : "Next"} <ChevronRight className="w-4 h-4" />
        </button>

      </div>
    </div>
  );
};

export default Assessment;