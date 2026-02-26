import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Zap, ArrowRight, CheckCircle2, XCircle } from "lucide-react";
import {
  generateSimulation,
  type SimulationScenario,
  type SimulationResponse,
} from "@/services/simulationService";
import type { CardContentSummary } from "@/components/Assessment";

interface SimulationProps {
  courseTitle: string;
  courseTopic: string;
  courseCards: CardContentSummary[];
  onComplete: (score: number, responses: SimulationResponse[]) => void;
}

const ScoreRing = ({ score, size = 80 }: { score: number; size?: number }) => {
  const r = (size - 10) / 2;
  const circ = 2 * Math.PI * r;
  const fill = (score / 100) * circ;
  const color = score >= 70 ? "#4ade80" : score >= 40 ? "#fbbf24" : "#f87171";
  return (
    <svg width={size} height={size} className="-rotate-90">
      <circle
        cx={size / 2} cy={size / 2} r={r}
        fill="none" stroke="rgba(128,128,128,0.15)" strokeWidth={8}
      />
      <motion.circle
        cx={size / 2} cy={size / 2} r={r}
        fill="none" stroke={color} strokeWidth={8} strokeLinecap="round"
        initial={{ strokeDasharray: `0 ${circ}` }}
        animate={{ strokeDasharray: `${fill} ${circ - fill}` }}
        transition={{ duration: 1, ease: "easeOut" }}
      />
    </svg>
  );
};

const Simulation = ({
  courseTitle,
  courseTopic,
  courseCards,
  onComplete,
}: SimulationProps) => {
  const [scenario, setScenario] = useState<SimulationScenario | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentStep, setCurrentStep] = useState(0);
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const [showConsequence, setShowConsequence] = useState(false);
  const [responses, setResponses] = useState<SimulationResponse[]>([]);
  const [showResult, setShowResult] = useState(false);
  const [finalScore, setFinalScore] = useState(0);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const { scenario: s } = await generateSimulation(courseTopic, courseCards);
        setScenario(s);
      } catch {
        // fallback handled in service
      }
      setLoading(false);
    };
    load();
  }, [courseTopic]);

  const handleChoiceSelect = (choiceIdx: number) => {
    if (selectedChoice !== null || !scenario) return;
    setSelectedChoice(choiceIdx);
    setShowConsequence(true);

    const step = scenario.steps[currentStep];
    const choice = step.choices[choiceIdx];
    const response: SimulationResponse = {
      stepIndex: currentStep,
      scenarioTitle: step.situation.slice(0, 60),
      choiceText: choice.text,
      wasOptimal: choice.isOptimal,
      consequence: choice.consequence,
    };

    const newResponses = [...responses, response];
    setResponses(newResponses);

    setTimeout(() => {
      const nextStep = currentStep + 1;
      if (nextStep >= scenario.steps.length) {
        const optimal = newResponses.filter((r) => r.wasOptimal).length;
        const score = Math.round((optimal / scenario.steps.length) * 100);
        setFinalScore(score);
        setShowResult(true);
      } else {
        setCurrentStep(nextStep);
        setSelectedChoice(null);
        setShowConsequence(false);
      }
    }, 2200);
  };

  // ── LOADING ──
  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-4 px-6 py-12">
        <motion.div
          animate={{ scale: [1, 1.15, 1] }}
          transition={{ repeat: Infinity, duration: 1.5 }}
          className="w-14 h-14 rounded-2xl flex items-center justify-center"
          style={{ background: "var(--muted)", border: "1px solid var(--border)" }}
        >
          <Zap className="w-6 h-6 text-secondary" />
        </motion.div>
        <p className="font-heading text-sm font-bold text-center" style={{ color: "var(--fg)" }}>
          Building your simulation...
        </p>
        <p className="text-xs text-center" style={{ color: "var(--fg-muted)" }}>
          Real-world scenario based on course content
        </p>
        <div className="flex gap-1">
          {[0, 1, 2].map((i) => (
            <motion.div
              key={i}
              className="w-1.5 h-1.5 rounded-full bg-secondary/50"
              animate={{ opacity: [0.3, 1, 0.3] }}
              transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.2 }}
            />
          ))}
        </div>
      </div>
    );
  }

  if (!scenario) return null;

  // ── RESULT ──
  if (showResult) {
    const scoreColor = finalScore >= 70 ? "text-emerald-500" : finalScore >= 40 ? "text-amber-500" : "text-red-500";
    const optimalCount = responses.filter((r) => r.wasOptimal).length;

    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="flex-1 flex flex-col items-center px-6 pt-6 pb-6 text-center max-w-sm mx-auto w-full overflow-y-auto"
      >
        {/* Card chrome bar */}
        <div className="w-full flex items-center justify-between mb-6 px-3 py-2 rounded-2xl"
          style={{ background: "var(--muted)", border: "1px solid var(--border)" }}>
          <span className="text-[10px] font-bold uppercase tracking-widest" style={{ color: "var(--fg-muted)" }}>
            Simulation Complete
          </span>
          <div className="flex gap-1">
            {Array.from({ length: scenario.steps.length }).map((_, i) => (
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

        <h2 className="font-heading text-xl font-bold mb-1" style={{ color: "var(--fg)" }}>Simulation Complete!</h2>
        <p className="text-sm mb-1" style={{ color: "var(--fg-muted)" }}>
          {optimalCount} of {scenario.steps.length} optimal decisions
        </p>
        <p className="text-xs mb-5" style={{ color: "var(--fg-muted)", opacity: 0.6 }}>
          {finalScore >= 70
            ? "🏆 Excellent! You're ready for certification."
            : finalScore >= 40
            ? "📈 Good effort! Review the decisions below."
            : "💪 Keep practicing — real-world skills take time."}
        </p>

        <div className="w-full mb-5 space-y-2">
          <p className="text-[10px] uppercase tracking-wider text-left mb-2" style={{ color: "var(--fg-muted)" }}>
            🧭 Decision Review
          </p>
          {responses.map((r, i) => (
            <div
              key={i}
              className={`p-3 rounded-2xl border text-left ${r.wasOptimal ? "border-emerald-500/20 bg-emerald-500/5" : "border-red-500/20 bg-red-500/5"}`}
            >
              <p className="text-[10px] uppercase tracking-wider font-bold mb-1" style={{ color: "var(--fg-muted)" }}>
                Step {i + 1}
              </p>
              <p className="text-[11px] font-medium mb-1.5 leading-snug" style={{ color: "var(--fg)" }}>
                {r.scenarioTitle}
              </p>
              <div className="flex items-start gap-1.5">
                <span className={`text-[10px] mt-0.5 shrink-0 ${r.wasOptimal ? "text-emerald-500" : "text-red-500"}`}>
                  {r.wasOptimal ? "✓" : "✗"}
                </span>
                <div>
                  <p className={`text-[10px] font-medium ${r.wasOptimal ? "text-emerald-500" : "text-red-500"}`}>
                    You chose: {r.choiceText}
                  </p>
                  <p className="text-[10px] mt-0.5" style={{ color: "var(--fg-muted)" }}>{r.consequence}</p>
                </div>
              </div>
            </div>
          ))}
        </div>

        <motion.button
          whileTap={{ scale: 0.97 }}
          whileHover={{ scale: 1.02 }}
          onClick={() => onComplete(finalScore, responses)}
          className={`w-full py-3.5 rounded-2xl font-heading font-bold text-sm flex items-center justify-center gap-2 ${
            finalScore >= 70 ? "bg-emerald-500 text-white" : "bg-primary text-primary-foreground"
          }`}
        >
          {finalScore >= 70 ? (
            <>Get My Certificate <CheckCircle2 className="w-4 h-4" /></>
          ) : (
            <>See My Report <ArrowRight className="w-4 h-4" /></>
          )}
        </motion.button>
      </motion.div>
    );
  }

  // ── STEP VIEW ──
  const step = scenario.steps[currentStep];
  const progress = (currentStep / scenario.steps.length) * 100;
  const totalSteps = scenario.steps.length;

  return (
    <motion.div
      key={currentStep}
      initial={{ opacity: 0, x: 30 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -30 }}
      className="flex-1 flex flex-col justify-center px-6 py-6 max-w-sm mx-auto w-full"
    >
      {/* Card chrome top bar */}
      <div className="flex items-center justify-between mb-5 px-3 py-2 rounded-2xl"
        style={{ background: "var(--muted)", border: "1px solid var(--border)" }}>
        <span className="text-[10px] font-bold uppercase tracking-widest text-secondary">
          Simulation · Step {currentStep + 1}/{totalSteps}
        </span>
        <div className="flex gap-1">
          {Array.from({ length: totalSteps }).map((_, i) => (
            <div key={i} className={`w-1 h-1 rounded-full ${i <= currentStep ? "bg-secondary" : ""}`}
              style={i > currentStep ? { background: "var(--border)" } : {}} />
          ))}
        </div>
      </div>

      {/* Progress bar */}
      <div className="mb-5">
        <div className="h-1 rounded-full overflow-hidden" style={{ background: "var(--muted)" }}>
          <motion.div
            className="h-full bg-gradient-to-r from-secondary to-primary rounded-full"
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.4 }}
          />
        </div>
      </div>

      {currentStep === 0 && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-4 p-3 rounded-2xl"
          style={{ background: "var(--muted)", border: "1px solid var(--border)" }}
        >
          <p className="text-[10px] text-secondary uppercase tracking-wider font-bold mb-1">🎯 Scenario</p>
          <p className="text-xs leading-relaxed" style={{ color: "var(--fg-muted)" }}>{scenario.context}</p>
        </motion.div>
      )}

      {currentStep === 0 && (
        <p className="text-[10px] uppercase tracking-widest mb-2 font-bold" style={{ color: "var(--fg-muted)", opacity: 0.6 }}>
          {scenario.title}
        </p>
      )}

      <h2 className="font-heading text-lg font-bold mb-5 leading-snug" style={{ color: "var(--fg)" }}>
        {step.situation}
      </h2>

      <div className="space-y-2.5">
        {step.choices.map((choice, i) => {
          const isSelected = selectedChoice === i;
          const isOtherSelected = selectedChoice !== null && selectedChoice !== i;
          const showFeedback = showConsequence && isSelected;

          return (
            <div key={i}>
              <motion.button
                whileTap={selectedChoice === null ? { scale: 0.98 } : {}}
                onClick={() => handleChoiceSelect(i)}
                disabled={selectedChoice !== null}
                className={`w-full text-left px-4 py-3.5 rounded-2xl border text-sm font-bold transition-all ${
                  isSelected
                    ? choice.isOptimal
                      ? "border-emerald-500/60 bg-emerald-500/10 text-emerald-500"
                      : "border-red-500/60 bg-red-500/10 text-red-500"
                    : isOtherSelected
                    ? "opacity-30"
                    : "hover:border-secondary/40 hover:bg-secondary/5"
                }`}
                style={!isSelected && !isOtherSelected
                  ? { borderColor: "var(--border)", background: "var(--muted)", color: "var(--fg)" }
                  : isOtherSelected
                  ? { borderColor: "var(--border)", background: "var(--muted)" }
                  : {}}
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center text-[10px] font-bold shrink-0 border ${
                      isSelected
                        ? choice.isOptimal
                          ? "bg-emerald-500 text-white border-transparent"
                          : "bg-red-500 text-white border-transparent"
                        : ""
                    }`}
                    style={!isSelected ? { background: "var(--bg)", borderColor: "var(--border)", color: "var(--fg-muted)" } : {}}
                  >
                    {String.fromCharCode(65 + i)}
                  </span>
                  <span>{choice.text}</span>
                  {isSelected && (
                    <span className="ml-auto shrink-0">
                      {choice.isOptimal
                        ? <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        : <XCircle className="w-4 h-4 text-red-500" />}
                    </span>
                  )}
                </div>
              </motion.button>

              <AnimatePresence>
                {showFeedback && (
                  <motion.div
                    initial={{ opacity: 0, height: 0, y: -4 }}
                    animate={{ opacity: 1, height: "auto", y: 0 }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.3 }}
                    className={`mt-2 px-4 py-3 rounded-2xl text-xs leading-relaxed border ${
                      choice.isOptimal
                        ? "bg-emerald-500/5 border-emerald-500/20 text-emerald-500"
                        : "bg-red-500/5 border-red-500/20 text-red-500"
                    }`}
                  >
                    <span className="font-bold uppercase tracking-widest text-[9px] block mb-1 opacity-60">
                      {choice.isOptimal ? "✓ Great decision" : "✗ Suboptimal choice"}
                    </span>
                    {choice.consequence}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>

      {showConsequence && (
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="text-[10px] text-center mt-4 uppercase tracking-widest"
          style={{ color: "var(--fg-muted)", opacity: 0.4 }}
        >
          {currentStep + 1 < totalSteps ? "Moving to next step..." : "Calculating your score..."}
        </motion.p>
      )}
    </motion.div>
  );
};

export default Simulation;
export type { SimulationResponse };