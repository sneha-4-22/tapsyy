import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Check, ArrowRight, ArrowLeft, Loader2, XCircle } from "lucide-react";
import { generateFullCourse } from "@/services/aiService";
import { createCourse, saveCards } from "@/services/courseService";
import { getCurrentUser } from "@/services/authService";
import { canConsumeTokens, consumeTokens, } from "@/services/tokenService";

const steps = [
  { label: "Skill", title: "What skill will people develop?" },
  { label: "Audience", title: "Define your audience" },
  { label: "Goal", title: "What should learners be able to do?" },
  { label: "Challenges", title: "Address current challenges" },
  { label: "Context", title: "Provide context" },
  { label: "Length", title: "Specify the number of cards" },
];

const careerStages = ["Entry-level", "Mid-career", "Senior", "N/A"];
const skillLevels = ["Beginner", "Intermediate", "Advanced"];
const cardCountOptions = [5, 8, 10, 15];

const CourseCreator = () => {
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState("Crafting your microlearning experience...");
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    skill: "",
    audience: "",
    careerStage: "" as string,
    skillLevel: "" as string,
    goal: "",
    challenges: "",
    context: "",
    cardCount: 10,
  });

  const update = (key: string, value: string | number) =>
    setFormData((prev) => ({ ...prev, [key]: value }));

  const handleGenerate = async () => {
    setLoading(true);
    setProgress(0);

    try {
      // Step 1 — Get current user
      setStatusText("Preparing your course...");
      setProgress(5);
      const user = await getCurrentUser();
      if (!user) {
        navigate("/auth");
        return;
      }

      // Step 2 — Check token budget before spending any AI calls
      // Estimate: ~3000 tokens per course (cards + podcast script + images)
      const estimatedCost = 3000 + formData.cardCount * 300;
      const { allowed, usage } = await canConsumeTokens(user.$id, estimatedCost);

      if (!allowed) {
        const used = usage.tokensUsed.toLocaleString();
        const limit = usage.tokensLimit === -1 ? "∞" : usage.tokensLimit.toLocaleString();
        setStatusText(
          `Token limit reached (${used} / ${limit}). Resets ${new Date(usage.resetAt).toLocaleDateString()}.`
        );
        setLoading(false);
        return;
      }

      setProgress(10);

      // Step 3 — Create course document in Appwrite
      setStatusText("Setting up your course...");
      setProgress(20);
      const course = await createCourse({
        userId: user.$id,
        title: formData.skill,
        description: `A microlearning course about ${formData.skill} for ${formData.audience}`,
        topic: formData.skill,
        audience: formData.audience,
        theme: "dark",
      });

      // Step 4 — Generate cards + audio with AI (returns actual token count)
      const { cards: generatedCards, totalTokens } = await generateFullCourse(
        {
          skill: formData.skill,
          audience: `${formData.audience} (${formData.careerStage}, ${formData.skillLevel})`,
          goal: formData.goal,
          challenges: formData.challenges,
          context: formData.context,
          cardCount: formData.cardCount,
        },
        (step, pct) => {
          setStatusText(step);
          setProgress(pct);
        }
      );

      // Step 5 — Deduct actual tokens used
      await consumeTokens(user.$id, totalTokens);

      // Step 6 — Save cards to Appwrite
      setStatusText("Saving your cards...");
      setProgress(90);
      await saveCards(course.id, generatedCards as never);

      // Done!
      setProgress(100);
      setStatusText("Done! Opening your course...");
      setTimeout(() => navigate(`/course/${course.id}/edit`), 800);

    } catch (err) {
      console.error("Course generation failed:", err);
      setStatusText("Something went wrong. Please try again.");
      setLoading(false);
    }
  };

  const canNext = () => {
    if (step === 0) return formData.skill.length > 0;
    if (step === 2) return formData.goal.length > 0;
    return true;
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-6">
        <motion.div
          animate={{ scale: [1, 1.2, 1], opacity: [0.5, 1, 0.5] }}
          transition={{ repeat: Infinity, duration: 2 }}
          className="w-20 h-20 rounded-full bg-primary/30 flex items-center justify-center"
        >
          <Loader2 className="w-8 h-8 text-primary animate-spin" />
        </motion.div>
        <p className="font-heading text-lg text-muted-foreground">{statusText}</p>
        <div className="w-64 h-2 bg-muted rounded-full overflow-hidden">
          <motion.div
            className="h-full bg-primary rounded-full"
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.4 }}
          />
        </div>
        <p className="text-xs text-muted-foreground">{progress}%</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex">
      {/* Step sidebar (desktop) */}
      <aside className="hidden md:flex flex-col w-64 border-r border-white/[0.06] p-6 gap-2">
        <span className="font-heading font-bold text-lg mb-6">tapsy</span>
        {steps.map((s, i) => (
          <div
            key={s.label}
            className={`flex items-center gap-3 px-3 py-2 rounded-xl text-sm ${i === step
              ? "bg-primary/10 text-primary"
              : i < step
                ? "text-primary/60"
                : "text-muted-foreground"
              }`}
          >
            {i < step ? (
              <Check className="w-4 h-4 text-primary" />
            ) : (
              <span className="w-4 h-4 rounded-full border border-current text-[10px] flex items-center justify-center">
                {i + 1}
              </span>
            )}
            {s.label}
          </div>
        ))}
      </aside>

      {/* Main wizard */}
      <main className="flex-1 flex items-center justify-center p-6">
        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="glass-card p-8 w-full max-w-lg"
          >
            {/* Mobile step indicator */}
            <div className="md:hidden flex items-center gap-1 mb-4">
              {steps.map((_, i) => (
                <div
                  key={i}
                  className={`h-1 flex-1 rounded-full ${i <= step ? "bg-primary" : "bg-muted"}`}
                />
              ))}
            </div>

            <h2 className="font-heading text-2xl mb-6">{steps[step].title}</h2>

            {/* Step 0: Skill */}
            {step === 0 && (
              <div>
                <input
                  className="glass-input w-full"
                  placeholder="e.g., Running effective one-on-ones"
                  value={formData.skill}
                  onChange={(e) => update("skill", e.target.value)}
                />
                <p className="text-xs text-muted-foreground mt-2">
                  Be specific about the skill you want to teach
                </p>
              </div>
            )}

            {/* Step 1: Audience */}
            {step === 1 && (
              <div className="space-y-4">
                <input
                  className="glass-input w-full"
                  placeholder="e.g., New managers, marketing teams"
                  value={formData.audience}
                  onChange={(e) => update("audience", e.target.value)}
                />
                <div>
                  <p className="text-sm text-muted-foreground mb-2">Career stage</p>
                  <div className="flex flex-wrap gap-2">
                    {careerStages.map((cs) => (
                      <button
                        key={cs}
                        onClick={() => update("careerStage", cs)}
                        className={`px-4 py-2 rounded-xl text-sm transition-all border ${formData.careerStage === cs
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-white/[0.08] text-muted-foreground hover:border-white/20"
                          }`}
                      >
                        {cs}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground mb-2">Skill level</p>
                  <div className="flex flex-wrap gap-2">
                    {skillLevels.map((sl) => (
                      <button
                        key={sl}
                        onClick={() => update("skillLevel", sl)}
                        className={`px-4 py-2 rounded-xl text-sm transition-all border ${formData.skillLevel === sl
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-white/[0.08] text-muted-foreground hover:border-white/20"
                          }`}
                      >
                        {sl}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Step 2: Goal */}
            {step === 2 && (
              <div>
                <textarea
                  className="glass-input w-full min-h-[120px] resize-none"
                  placeholder="Describe the learning outcome..."
                  value={formData.goal}
                  onChange={(e) => update("goal", e.target.value)}
                />
                <div className="flex items-center gap-1.5 text-xs text-primary/60 mt-2">
                  <Check className="w-3 h-3" />
                  <span>Good: "Learners will be able to structure a 30-minute 1-on-1"</span>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-destructive/60 mt-1">
                  <XCircle className="w-3 h-3" />
                  <span>Avoid: "Learners will understand leadership"</span>
                </div>
              </div>
            )}

            {/* Step 3: Challenges */}
            {step === 3 && (
              <div>
                <textarea
                  className="glass-input w-full min-h-[120px] resize-none"
                  placeholder="What challenges do learners currently face?"
                  value={formData.challenges}
                  onChange={(e) => update("challenges", e.target.value)}
                />
                <div className="flex items-center gap-1.5 text-xs text-primary/60 mt-2">
                  <Check className="w-3 h-3" />
                  <span>Good: "Managers often cancel 1-on-1s or run them without structure"</span>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-destructive/60 mt-1">
                  <XCircle className="w-3 h-3" />
                  <span>Avoid: "They're bad at it"</span>
                </div>
              </div>
            )}

            {/* Step 4: Context */}
            {step === 4 && (
              <div>
                <textarea
                  className="glass-input w-full min-h-[120px] resize-none"
                  placeholder="Add any relevant context for the AI..."
                  value={formData.context}
                  onChange={(e) => update("context", e.target.value)}
                />
                <div className="flex items-center gap-1.5 text-xs text-primary/60 mt-2">
                  <Check className="w-3 h-3" />
                  <span>Good: "Our company uses agile methodology with 2-week sprints"</span>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-destructive/60 mt-1">
                  <XCircle className="w-3 h-3" />
                  <span>Avoid: Generic or empty context</span>
                </div>
              </div>
            )}

            {/* Step 5: Card count */}
            {step === 5 && (
              <div>
                <div className="grid grid-cols-2 gap-3">
                  {cardCountOptions.map((count) => (
                    <button
                      key={count}
                      onClick={() => update("cardCount", count)}
                      className={`p-4 rounded-2xl text-center transition-all border ${formData.cardCount === count
                        ? "border-primary bg-primary/10 text-primary lime-glow"
                        : "border-white/[0.08] text-muted-foreground hover:border-white/20"
                        }`}
                    >
                      <span className="font-heading text-3xl block">{count}</span>
                      <span className="text-xs">cards</span>
                    </button>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground text-center mt-4">
                  10 cards is the optimal choice for engagement
                </p>
              </div>
            )}

            {/* Navigation */}
            <div className="flex items-center justify-between mt-8">
              <button
                onClick={() => setStep((s) => s - 1)}
                disabled={step === 0}
                className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              >
                <ArrowLeft className="w-4 h-4" /> Back
              </button>
              {step < 5 ? (
                <button
                  onClick={() => setStep((s) => s + 1)}
                  disabled={!canNext()}
                  className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-primary text-primary-foreground font-heading text-sm hover:scale-105 active:scale-95 transition-transform disabled:opacity-50"
                >
                  Next <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  onClick={handleGenerate}
                  className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-primary text-primary-foreground font-heading font-bold text-sm hover:scale-105 active:scale-95 transition-transform lime-glow"
                >
                  Generate Course <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
};

export default CourseCreator;