import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Brain, ArrowRight, Target } from "lucide-react";


export interface AssessmentQuestion {
  question: string;
  options: string[];
  correctIndex: number;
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

// ─── Generate questions FROM COURSE CONTENT ───────────────────────────────────
export const generateAssessmentFromContent = async (
  topic: string,
  courseCards: CardContentSummary[]
): Promise<AssessmentQuestion[]> => {
  // Course content ka summary banao - quiz/info/poll content extract karo
  const contentParts: string[] = [];

  courseCards.forEach((card) => {
    if (card.type === "info" && card.title && card.body) {
      contentParts.push(`Concept: "${card.title}" — ${card.body}`);
    } else if (card.type === "quiz" && card.question) {
      const correct = card.options?.find((o) => o.isCorrect)?.text ?? "";
      contentParts.push(`Key fact (quiz): "${card.question}" → Correct: ${correct}. Explanation: ${card.explanation ?? ""}`);
    } else if (card.type === "poll" && card.question) {
      contentParts.push(`Discussion topic (poll): "${card.question}"`);
    } else if (card.type === "podcast" && card.title) {
      contentParts.push(`Deep dive topic: "${card.title}"`);
    } else if (card.type === "video" && card.title) {
      contentParts.push(`Video lesson: "${card.title}" — ${card.body ?? ""}`);
    }
  });

  const contentSummary = contentParts.slice(0, 15).join("\n");

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: `You are creating a knowledge assessment quiz for a microlearning course on: "${topic}"

Here is the ACTUAL CONTENT from the course cards:
${contentSummary}

Generate exactly 5 multiple-choice questions STRICTLY based on the above course content.
Rules:
- Questions must be directly derived from the content above — not generic knowledge
- Each question has exactly 4 options (A, B, C, D)
- One clearly correct answer per question
- Questions test understanding of concepts taught in this specific course
- Mix of easy and medium difficulty

Return ONLY valid JSON array, no markdown:
[
  {
    "question": "...",
    "options": ["...", "...", "...", "..."],
    "correctIndex": 0
  }
]`,
              },
            ],
          },
        ],
        generationConfig: { temperature: 0.5, maxOutputTokens: 2048 },
      }),
    }
  );
  const data = await res.json();
  const raw = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "[]";
  return JSON.parse(raw.replace(/```json\n?|```\n?/g, "").trim());
};

// Fallback: generic questions agar content nahi hai
export const generateAssessmentQuestions = async (
  topic: string,
  difficulty: "foundational" | "mixed" = "mixed"
): Promise<AssessmentQuestion[]> => {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: `Generate exactly 5 multiple-choice questions to assess ${difficulty === "foundational" ? "foundational" : "comprehensive"} knowledge of: "${topic}"

Rules:
- Each question has exactly 4 options (A, B, C, D)
- Questions test practical understanding, not trivial facts
- ${difficulty === "foundational" ? "Questions should be accessible to beginners" : "Mix easy, medium, and hard questions"}
- One clearly correct answer per question

Return ONLY valid JSON array, no markdown:
[
  {
    "question": "...",
    "options": ["...", "...", "...", "..."],
    "correctIndex": 0
  }
]`,
              },
            ],
          },
        ],
        generationConfig: { temperature: 0.6, maxOutputTokens: 2048 },
      }),
    }
  );
  const data = await res.json();
  const raw = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "[]";
  return JSON.parse(raw.replace(/```json\n?|```\n?/g, "").trim());
};

// ─── Score Ring ───────────────────────────────────────────────────────────────
const ScoreRing = ({ score, size = 80 }: { score: number; size?: number }) => {
  const r = (size - 10) / 2;
  const circ = 2 * Math.PI * r;
  const fill = (score / 100) * circ;
  const color = score >= 80 ? "#4ade80" : score >= 50 ? "#fbbf24" : "#f87171";

  return (
    <svg width={size} height={size} className="-rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={8} />
      <motion.circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={8}
        strokeLinecap="round"
        initial={{ strokeDasharray: `0 ${circ}` }}
        animate={{ strokeDasharray: `${fill} ${circ - fill}` }}
        transition={{ duration: 1, ease: "easeOut" }}
      />
    </svg>
  );
};

// ─── Main Assessment Component ────────────────────────────────────────────────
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
  const [selectedNow, setSelectedNow] = useState<number | null>(null);
  const [showResult, setShowResult] = useState(false);
  const [finalScore, setFinalScore] = useState(0);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        // Post-assessment mein same questions reuse karo (cached)
        if (cachedQuestions && cachedQuestions.length > 0) {
          setQuestions(cachedQuestions);
        } else if (courseCards && courseCards.length > 0) {
          // Course content se questions generate karo
          const qs = await generateAssessmentFromContent(courseTopic, courseCards);
          setQuestions(qs);
        } else {
          // Fallback: generic questions
          const qs = await generateAssessmentQuestions(
            courseTopic,
            type === "pre" ? "foundational" : "mixed"
          );
          setQuestions(qs);
        }
      } catch {
        setQuestions([
          {
            question: `What is the most important aspect of ${courseTopic}?`,
            options: ["Understanding fundamentals", "Skipping basics", "Avoiding practice", "Ignoring feedback"],
            correctIndex: 0,
          },
        ]);
      }
      setLoading(false);
    };
    load();
  }, [courseTopic, type, courseCards]);

  const handleSelect = (idx: number) => {
    if (selectedNow !== null) return;
    setSelectedNow(idx);

    setTimeout(() => {
      const newAnswers = [...selectedAnswers, idx];
      setSelectedAnswers(newAnswers);
      setSelectedNow(null);

      if (current + 1 >= questions.length) {
        const correct = newAnswers.filter((ans, i) => ans === questions[i].correctIndex).length;
        const score = Math.round((correct / questions.length) * 100);
        setFinalScore(score);
        setShowResult(true);
      } else {
        setCurrent((c) => c + 1);
      }
    }, 350);
  };

  // ── Loading ──
  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-4 px-6 py-12">
        <motion.div
          animate={{ scale: [1, 1.15, 1] }}
          transition={{ repeat: Infinity, duration: 1.5 }}
          className="w-14 h-14 rounded-full bg-primary/15 flex items-center justify-center"
        >
          <Brain className="w-6 h-6 text-primary" />
        </motion.div>
        <p className="text-sm text-muted-foreground text-center">
          {type === "pre" ? "Preparing your skill check" : "Generating final assessment..."}
        </p>
        <div className="flex gap-1">
          {[0, 1, 2].map((i) => (
            <motion.div
              key={i}
              className="w-1.5 h-1.5 rounded-full bg-primary/50"
              animate={{ opacity: [0.3, 1, 0.3] }}
              transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.2 }}
            />
          ))}
        </div>
      </div>
    );
  }

  // ── Results Screen ──
  if (showResult) {
    const correct = selectedAnswers.filter((ans, i) => ans === questions[i].correctIndex).length;
    const scoreColor =
      finalScore >= 80 ? "text-emerald-400" : finalScore >= 50 ? "text-amber-400" : "text-red-400";

    // ── PRE-ASSESSMENT RESULT: sahi/galat mat batao, sirf "done" batao ──
    if (type === "pre") {
      return (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex-1 flex flex-col items-center justify-center px-6 py-8 text-center max-w-sm mx-auto w-full"
        >
          <motion.span
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 260 }}
            className="text-5xl block mb-4"
          >
            ✅
          </motion.span>
          <h2 className="font-heading text-xl font-bold mb-2">Pre-check done!</h2>
          <p className="text-sm text-muted-foreground mb-2">
            We've mapped your current understanding.
          </p>
          <p className="text-xs text-muted-foreground/60 mb-8">
            Your results will be revealed after you complete the course 🎯
          </p>

          {/* Adaptive hint */}
          <div className="w-full mb-6 p-3 rounded-xl bg-primary/5 border border-primary/15 text-left">
            <p className="text-xs text-primary font-medium mb-1">✨ Adaptive Learning Activated</p>
            <p className="text-xs text-muted-foreground">
              Based on your responses, we'll personalize your learning path for maximum impact.
            </p>
          </div>

          <motion.button
            whileTap={{ scale: 0.97 }}
            whileHover={{ scale: 1.02 }}
            onClick={() => onComplete(finalScore, selectedAnswers, questions)}
            className="w-full py-3.5 rounded-2xl bg-primary text-black font-heading font-bold text-sm flex items-center justify-center gap-2"
          >
            Start Learning <ArrowRight className="w-4 h-4" />
          </motion.button>
        </motion.div>
      );
    }

    // ── POST-ASSESSMENT RESULT: score + comparison dikhao ──
    return (
       <motion.div
  initial={{ opacity: 0, scale: 0.95 }}
  animate={{ opacity: 1, scale: 1 }}
  className="flex-1 flex flex-col items-center px-6 pt-10 pb-8 text-center max-w-sm mx-auto w-full overflow-y-auto"
>
  <div className="relative mb-4 mt-2">
    <ScoreRing score={finalScore} size={100} />
          <div className="absolute inset-0 flex items-center justify-center">
            <span className={`font-heading font-bold text-2xl ${scoreColor}`}>{finalScore}%</span>
          </div>
        </div>
        <h2 className="font-heading text-xl font-bold mb-1">Assessment Complete!</h2>
        <p className="text-sm text-muted-foreground mb-4">
          {correct} out of {questions.length} correct
        </p>

        {/* Pre vs Post comparison */}
        {preScore !== undefined && (
          <div className="mb-5 p-4 rounded-xl bg-white/[0.04] border border-white/[0.08] w-full text-left">
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-3">📊 Learning Growth</p>
            <div className="flex items-center gap-3">
              <div className="text-center flex-1">
                <div className="text-2xl font-heading font-bold text-muted-foreground">{preScore}%</div>
                <div className="text-[9px] text-muted-foreground/60 mt-0.5">Before course</div>
              </div>
              <div className="flex flex-col items-center px-2">
                <div className={`text-base font-heading font-bold ${finalScore > preScore ? "text-emerald-400" : finalScore === preScore ? "text-amber-400" : "text-red-400"}`}>
                  {finalScore > preScore ? `+${finalScore - preScore}%` : finalScore === preScore ? "→" : `${finalScore - preScore}%`}
                </div>
                <div className="text-muted-foreground/30 text-xs">→</div>
              </div>
              <div className="text-center flex-1">
                <div className={`text-2xl font-heading font-bold ${scoreColor}`}>{finalScore}%</div>
                <div className="text-[9px] text-muted-foreground/60 mt-0.5">After course</div>
              </div>
            </div>
            {finalScore > preScore && (
              <p className="text-xs text-emerald-400 text-center mt-3 font-medium">
                🚀 {finalScore - preScore}% improvement! Great job!
              </p>
            )}
          </div>
        )}

        {/* Question-wise review — post mein hi dikhao */}
        <div className="w-full mb-5 space-y-2">
          <p className="text-[10px] text-muted-foreground uppercase tracking-wider text-left mb-2">📝 Question Review</p>
          {questions.map((q, i) => {
            const userAns = selectedAnswers[i];
            const isCorrect = userAns === q.correctIndex;
            return (
              <div
                key={i}
                className={`p-3 rounded-xl border text-left ${isCorrect ? "border-emerald-500/20 bg-emerald-500/5" : "border-red-500/20 bg-red-500/5"}`}
              >
                <p className="text-[11px] font-medium text-foreground mb-1.5 leading-snug">{q.question}</p>
                <div className="flex items-start gap-1.5">
                  <span className={`text-[10px] mt-0.5 ${isCorrect ? "text-emerald-400" : "text-red-400"}`}>
                    {isCorrect ? "✓" : "✗"}
                  </span>
                  <div>
                    {!isCorrect && (
                      <p className="text-[10px] text-red-400">
                        You: {q.options[userAns] ?? "—"}
                      </p>
                    )}
                    <p className="text-[10px] text-emerald-400">
                      Correct: {q.options[q.correctIndex]}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <motion.button
          whileTap={{ scale: 0.97 }}
          whileHover={{ scale: 1.02 }}
          onClick={() => onComplete(finalScore, selectedAnswers, questions)}
          className="w-full py-3.5 rounded-2xl bg-primary text-black font-heading font-bold text-sm flex items-center justify-center gap-2"
        >
          See My Full Report <Target className="w-4 h-4" />
        </motion.button>
      </motion.div>
    );
  }

  // ── Question Screen ──
  const q = questions[current];
  const progress = (current / questions.length) * 100;

  return (
    <motion.div
      key={current}
      initial={{ opacity: 0, x: 30 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -30 }}
      className="flex-1 flex flex-col justify-center px-6 py-6 max-w-sm mx-auto w-full"
    >
      {/* Header */}
      <div className="mb-5">
        <div className="flex items-center justify-between mb-3">
          <span className="text-[10px] uppercase tracking-widest text-primary font-medium">
            {type === "pre" ? "Pre-Assessment" : "Post-Assessment"} · Q{current + 1}/{questions.length}
          </span>
          <span className="text-[10px] text-muted-foreground">{Math.round(progress)}%</span>
        </div>
        <div className="h-1 bg-white/[0.06] rounded-full overflow-hidden">
          <motion.div
            className="h-full bg-gradient-to-r from-primary to-secondary rounded-full"
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.4 }}
          />
        </div>
        {type === "pre" && (
          <p className="text-[9px] text-muted-foreground/50 mt-2 text-center">
            Answer honestly
          </p>
        )}
      </div>

      <h2 className="font-heading text-lg font-bold mb-5 leading-snug">
        {q.question.replace(/\*+([^*]+)\*+/g, "$1")}
      </h2>

      <div className="space-y-2.5">
        {q.options.map((opt, i) => {
          const isSelected = selectedNow === i;
          return (
            <motion.button
              key={i}
              whileTap={selectedNow === null ? { scale: 0.98 } : {}}
              onClick={() => handleSelect(i)}
              className={`w-full text-left px-4 py-3 rounded-2xl border text-sm transition-all ${
                isSelected
                  ? "border-primary/60 bg-primary/10 text-primary"
                  : "border-white/[0.08] text-foreground hover:border-primary/40 hover:bg-primary/5 cursor-pointer"
              } ${selectedNow !== null && !isSelected ? "opacity-40" : ""}`}
            >
              <span className="mr-2 text-muted-foreground">{String.fromCharCode(65 + i)}.</span>
              {opt.replace(/\*+([^*]+)\*+/g, "$1")}
            </motion.button>
          );
        })}
      </div>
    </motion.div>
  );
};

export default Assessment;