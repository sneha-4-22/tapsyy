import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Brain, ArrowRight, Target } from "lucide-react";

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
    if (card.type === "info" && card.title) {
      contentParts.push(`[Card ${idx + 1} - Concept] "${card.title}": ${card.body ?? ""}`);
    } else if (card.type === "quiz" && card.question) {
      const correct = card.options?.find((o) => o.isCorrect)?.text ?? "";
      contentParts.push(
        `[Card ${idx + 1} - Quiz] Q: "${card.question}" → Correct answer: "${correct}". ${card.explanation ? `Explanation: ${card.explanation}` : ""}`
      );
    } else if (card.type === "poll" && card.question) {
      contentParts.push(`[Card ${idx + 1} - Poll/Discussion] "${card.question}"`);
    } else if (card.type === "video" && card.title) {
      contentParts.push(`[Card ${idx + 1} - Video] "${card.title}": ${card.body ?? ""}`);
    } else if (card.type === "podcast" && card.title) {
      contentParts.push(`[Card ${idx + 1} - Deep Dive] "${card.title}"`);
    }
  });

  const contentSummary = contentParts.join("\n\n");
  const totalCards = courseCards.length;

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
                text: `You are creating a knowledge assessment for a microlearning course on: "${topic}"

This course has ${totalCards} cards. Here is the complete course content:

${contentSummary}

Your task: Generate multiple-choice questions that COMPREHENSIVELY cover this course content.

Rules:
- Read ALL card content carefully before deciding how many questions to make
- Generate between 3 and 20 questions — YOU decide the right number based on content depth
- Each question MUST be derived from a specific card — record which card index (0-based) it came from
- Each question has exactly 4 options (A, B, C, D)
- One clearly correct answer per question
- Mix easy and medium difficulty
- Questions must be DIRECTLY derived from the course content above
- Do NOT make questions about meta-topics

Return ONLY a valid JSON array, no markdown, no explanation:
[
  {
    "question": "...",
    "options": ["...", "...", "...", "..."],
    "correctIndex": 0,
    "sourceCardIndex": 0,
    "sourceCardType": "info",
    "conceptTag": "Short topic label (2-4 words)"
  }
]`,
              },
            ],
          },
        ],
        generationConfig: { temperature: 0.4, maxOutputTokens: 4096 },
      }),
    }
  );

  const data = await res.json();
  const raw = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "[]";
  const cleaned = raw.replace(/```json\n?|```\n?/g, "").trim();
  const parsed = JSON.parse(cleaned);

  return parsed.map((q: any, i: number) => ({
    question: q.question ?? "",
    options: q.options ?? [],
    correctIndex: q.correctIndex ?? 0,
    sourceCardIndex: q.sourceCardIndex ?? i % totalCards,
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
        contents: [
          {
            parts: [
              {
                text: `Generate 5 multiple-choice questions to assess foundational knowledge of: "${topic}"

Rules:
- Each question has exactly 4 options (A, B, C, D)
- One clearly correct answer per question
- Practical, not trivial

Return ONLY valid JSON array:
[{"question":"...","options":["...","...","...","..."],"correctIndex":0}]`,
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

const ScoreRing = ({ score, size = 80 }: { score: number; size?: number }) => {
  const r = (size - 10) / 2;
  const circ = 2 * Math.PI * r;
  const fill = (score / 100) * circ;
  const color = score >= 80 ? "#4ade80" : score >= 50 ? "#fbbf24" : "#f87171";
  return (
    <svg width={size} height={size} className="-rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(128,128,128,0.15)" strokeWidth={8} />
      <motion.circle
        cx={size / 2} cy={size / 2} r={r} fill="none"
        stroke={color} strokeWidth={8} strokeLinecap="round"
        initial={{ strokeDasharray: `0 ${circ}` }}
        animate={{ strokeDasharray: `${fill} ${circ - fill}` }}
        transition={{ duration: 1, ease: "easeOut" }}
      />
    </svg>
  );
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
  const [selectedNow, setSelectedNow] = useState<number | null>(null);
  const [showResult, setShowResult] = useState(false);
  const [finalScore, setFinalScore] = useState(0);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        if (cachedQuestions && cachedQuestions.length > 0) {
          setQuestions(cachedQuestions);
        } else if (courseCards && courseCards.length > 0) {
          const qs = await generateAssessmentFromContent(courseTopic, courseCards);
          setQuestions(qs);
        } else {
          const qs = await generateAssessmentQuestions(courseTopic);
          setQuestions(qs);
        }
      } catch {
        setQuestions([
          {
            question: `What is the most important aspect of ${courseTopic}?`,
            options: ["Understanding fundamentals", "Skipping basics", "Avoiding practice", "Ignoring feedback"],
            correctIndex: 0,
            sourceCardIndex: 0,
            sourceCardType: "info",
            conceptTag: courseTopic,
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

  // ── LOADING STATE ──
  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-4 px-6 py-12">
        <motion.div
          animate={{ scale: [1, 1.15, 1] }}
          transition={{ repeat: Infinity, duration: 1.5 }}
          className="w-14 h-14 rounded-2xl flex items-center justify-center"
          style={{ background: "var(--muted)", border: "1px solid var(--border)" }}
        >
          <Brain className="w-6 h-6 text-primary" />
        </motion.div>
        <p className="font-heading text-sm font-bold text-center" style={{ color: "var(--fg)" }}>
          {type === "pre" ? "Analysing course content..." : "Preparing final assessment..."}
        </p>
        <p className="text-xs text-center" style={{ color: "var(--fg-muted)" }}>
          {type === "pre" ? "Building your personalised quiz" : "Same questions, see your growth"}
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

  // ── RESULT: PRE ──
  if (showResult && type === "pre") {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="flex-1 flex flex-col items-center justify-center px-6 py-8 text-center max-w-sm mx-auto w-full"
      >
        {/* Card chrome bar */}
        <div className="w-full flex items-center justify-between mb-6 px-1 py-2 rounded-2xl"
          style={{ background: "var(--muted)", border: "1px solid var(--border)" }}>
          <span className="text-[10px] font-bold uppercase tracking-widest ml-3" style={{ color: "var(--fg-muted)" }}>
            Pre-Assessment
          </span>
          <div className="flex gap-1 mr-3">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="w-1 h-1 rounded-full bg-primary" />
            ))}
          </div>
        </div>

        <motion.span
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 260 }}
          className="text-5xl block mb-4"
        >
          ✅
        </motion.span>
        <h2 className="font-heading text-xl font-bold mb-2" style={{ color: "var(--fg)" }}>Pre-check done!</h2>
        <p className="text-sm mb-2" style={{ color: "var(--fg-muted)" }}>
          We've mapped your current understanding.
        </p>
        <p className="text-xs mb-8" style={{ color: "var(--fg-muted)", opacity: 0.6 }}>
          Your results will be revealed after you complete the course 🎯
        </p>
        <div className="w-full mb-6 p-3 rounded-2xl text-left"
          style={{ background: "var(--muted)", border: "1px solid var(--border)" }}>
          <p className="text-xs font-bold mb-1 text-primary">✨ Personalised Learning Activated</p>
          <p className="text-xs" style={{ color: "var(--fg-muted)" }}>
            Based on your responses, we'll tailor your learning path for maximum impact.
          </p>
        </div>
        <motion.button
          whileTap={{ scale: 0.97 }} whileHover={{ scale: 1.02 }}
          onClick={() => onComplete(finalScore, selectedAnswers, questions)}
          className="w-full py-3.5 rounded-2xl bg-primary text-primary-foreground font-heading font-bold text-sm flex items-center justify-center gap-2"
        >
          Start Learning <ArrowRight className="w-4 h-4" />
        </motion.button>
      </motion.div>
    );
  }

  // ── RESULT: POST ──
  if (showResult && type === "post") {
    const correct = selectedAnswers.filter((ans, i) => ans === questions[i].correctIndex).length;
    const scoreColor = finalScore >= 80 ? "text-emerald-500" : finalScore >= 50 ? "text-amber-500" : "text-red-500";

    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="flex-1 flex flex-col items-center px-6 pt-6 pb-8 text-center max-w-sm mx-auto w-full overflow-y-auto"
      >
        {/* Card chrome bar */}
        <div className="w-full flex items-center justify-between mb-6 px-3 py-2 rounded-2xl"
          style={{ background: "var(--muted)", border: "1px solid var(--border)" }}>
          <span className="text-[10px] font-bold uppercase tracking-widest" style={{ color: "var(--fg-muted)" }}>
            Final Assessment
          </span>
          <div className="flex gap-1">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="w-1 h-1 rounded-full bg-primary" />
            ))}
          </div>
        </div>

        <div className="relative mb-4">
          <ScoreRing score={finalScore} size={100} />
          <div className="absolute inset-0 flex items-center justify-center">
            <span className={`font-heading font-bold text-2xl ${scoreColor}`}>{finalScore}%</span>
          </div>
        </div>
        <h2 className="font-heading text-xl font-bold mb-1" style={{ color: "var(--fg)" }}>Assessment Complete!</h2>
        <p className="text-sm mb-4" style={{ color: "var(--fg-muted)" }}>
          {correct} out of {questions.length} correct
        </p>

        {preScore !== undefined && (
          <div className="mb-5 p-4 rounded-2xl w-full text-left"
            style={{ background: "var(--muted)", border: "1px solid var(--border)" }}>
            <p className="text-[10px] uppercase tracking-wider mb-3" style={{ color: "var(--fg-muted)" }}>📊 Learning Growth</p>
            <div className="flex items-center gap-3">
              <div className="text-center flex-1">
                <div className="text-2xl font-heading font-bold" style={{ color: "var(--fg-muted)" }}>{preScore}%</div>
                <div className="text-[9px] mt-0.5" style={{ color: "var(--fg-muted)", opacity: 0.6 }}>Before course</div>
              </div>
              <div className="flex flex-col items-center px-2">
                <div className={`text-base font-heading font-bold ${finalScore > preScore ? "text-emerald-500" : finalScore === preScore ? "text-amber-500" : "text-red-500"}`}>
                  {finalScore > preScore ? `+${finalScore - preScore}%` : finalScore === preScore ? "→" : `${finalScore - preScore}%`}
                </div>
                <div className="text-xs" style={{ color: "var(--fg-muted)", opacity: 0.3 }}>→</div>
              </div>
              <div className="text-center flex-1">
                <div className={`text-2xl font-heading font-bold ${scoreColor}`}>{finalScore}%</div>
                <div className="text-[9px] mt-0.5" style={{ color: "var(--fg-muted)", opacity: 0.6 }}>After course</div>
              </div>
            </div>
            {finalScore > preScore && (
              <p className="text-xs text-emerald-500 text-center mt-3 font-medium">
                🚀 {finalScore - preScore}% improvement! Great job!
              </p>
            )}
          </div>
        )}

        <div className="w-full mb-5 space-y-2">
          <p className="text-[10px] uppercase tracking-wider text-left mb-2" style={{ color: "var(--fg-muted)" }}>
            📝 Question Review
          </p>
          {questions.map((q, i) => {
            const userAns = selectedAnswers[i];
            const isCorrect = userAns === q.correctIndex;
            return (
              <div key={i} className={`p-3 rounded-2xl border text-left ${isCorrect ? "border-emerald-500/20 bg-emerald-500/5" : "border-red-500/20 bg-red-500/5"}`}>
                <p className="text-[11px] font-medium mb-1.5 leading-snug" style={{ color: "var(--fg)" }}>{q.question}</p>
                <div className="flex items-start gap-1.5">
                  <span className={`text-[10px] mt-0.5 ${isCorrect ? "text-emerald-500" : "text-red-500"}`}>
                    {isCorrect ? "✓" : "✗"}
                  </span>
                  <div>
                    {!isCorrect && (
                      <p className="text-[10px] text-red-500">You: {q.options[userAns] ?? "—"}</p>
                    )}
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
          className="w-full py-3.5 rounded-2xl bg-primary text-primary-foreground font-heading font-bold text-sm flex items-center justify-center gap-2"
        >
          See My Full Report <Target className="w-4 h-4" />
        </motion.button>
      </motion.div>
    );
  }

  // ── QUESTION VIEW ──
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
      {/* Card chrome top bar */}
      <div className="flex items-center justify-between mb-5 px-3 py-2 rounded-2xl"
        style={{ background: "var(--muted)", border: "1px solid var(--border)" }}>
        <span className="text-[10px] font-bold uppercase tracking-widest text-primary">
          {type === "pre" ? "Pre-Assessment" : "Post-Assessment"} · Q{current + 1}/{questions.length}
        </span>
        <div className="flex gap-1">
          {Array.from({ length: Math.min(questions.length, 5) }).map((_, i) => (
            <div key={i} className={`w-1 h-1 rounded-full ${i <= current ? "bg-primary" : ""}`}
              style={i > current ? { background: "var(--border)" } : {}} />
          ))}
        </div>
      </div>

      {/* Progress bar */}
      <div className="mb-5">
        <div className="h-1 rounded-full overflow-hidden" style={{ background: "var(--muted)" }}>
          <motion.div
            className="h-full bg-gradient-to-r from-primary to-secondary rounded-full"
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.4 }}
          />
        </div>
        {type === "pre" && (
          <p className="text-[9px] mt-2 text-center" style={{ color: "var(--fg-muted)", opacity: 0.5 }}>
            Answer honestly — no right or wrong yet
          </p>
        )}
      </div>

      <h2 className="font-heading text-lg font-bold mb-5 leading-snug" style={{ color: "var(--fg)" }}>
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
              className={`w-full text-left px-4 py-3.5 rounded-2xl border text-sm font-bold transition-all flex items-center gap-3 ${
                isSelected
                  ? "border-primary/60 bg-primary/10 text-primary"
                  : "hover:border-primary/40 hover:bg-primary/5"
              } ${selectedNow !== null && !isSelected ? "opacity-40" : ""}`}
              style={!isSelected ? { borderColor: "var(--border)", background: "var(--muted)", color: "var(--fg)" } : {}}
            >
              <span
                className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs border shrink-0 font-bold ${isSelected ? "bg-primary text-primary-foreground border-transparent" : ""}`}
                style={!isSelected ? { background: "var(--bg)", borderColor: "var(--border)", color: "var(--fg-muted)" } : {}}
              >
                {String.fromCharCode(65 + i)}
              </span>
              {opt.replace(/\*+([^*]+)\*+/g, "$1")}
            </motion.button>
          );
        })}
      </div>
    </motion.div>
  );
};

export default Assessment;