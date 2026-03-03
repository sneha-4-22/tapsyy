import type { CourseCard } from "@/types";
import type { AssessmentQuestion } from "@/components/Assessment";

const API_KEY = import.meta.env.VITE_GEMINI_API_KEY;
const BASE = "https://generativelanguage.googleapis.com/v1beta";

export const rewriteCardsForLearner = async (
  courseTopic: string,
  originalCards: CourseCard[],
  preScore: number,
  preQuestions: AssessmentQuestion[],
  preAnswers: number[]
): Promise<CourseCard[]> => {

  // ── Build Q&A breakdown ──
  const correctConcepts: string[] = [];
  const wrongConcepts: string[] = [];

  const qaBreakdown = preQuestions
    .map((q, i) => {
      const isCorrect = preAnswers[i] === q.correctIndex;
      const learnerAnswer = q.options[preAnswers[i]] ?? "No answer";
      const correctAnswer = q.options[q.correctIndex];

      if (isCorrect) {
        correctConcepts.push(q.conceptTag);
      } else {
        wrongConcepts.push(q.conceptTag);
      }

      return `- "${q.question}"
  Learner said: "${learnerAnswer}" — ${isCorrect ? "CORRECT ✓" : "WRONG ✗"}${!isCorrect ? `\n  Correct was: "${correctAnswer}"` : ""}
  Concept: ${q.conceptTag}`;
    })
    .join("\n\n");

  // ── Original course summary for context ──
  const originalCourseSummary = originalCards
    .map((c) => {
      if (c.type === "info") return `[INFO] "${c.title}": ${c.body}`;
      if (c.type === "quiz") return `[QUIZ] "${c.question}" → Correct: "${c.options.find(o => o.isCorrect)?.text}"`;
      if (c.type === "poll") return `[POLL] "${c.question}"`;
      if (c.type === "podcast") return `[PODCAST] "${(c as any).title}"`;
      if (c.type === "video") return `[VIDEO] "${(c as any).title}"`;
      return "";
    })
    .filter(Boolean)
    .join("\n");

  // ── Non-rewritable cards (poll, podcast, video) — keep as-is ──
  const fixedCards = originalCards.filter(
    (c) => c.type === "poll" || c.type === "podcast" || c.type === "video"
  );

  const originalInfoAndQuizCount = originalCards.filter(
    (c) => c.type === "info" || c.type === "quiz"
  ).length;

  const levelLabel =
    preScore >= 70 ? "ADVANCED" : preScore >= 40 ? "INTERMEDIATE" : "BEGINNER";

  const cardCountInstruction =
    preScore >= 40
      ? `Generate exactly ${originalInfoAndQuizCount} info and quiz cards total (same as original).`
      : `Generate between ${originalInfoAndQuizCount} and ${originalInfoAndQuizCount + 3} info and quiz cards total. Add extra cards only where the learner clearly needs more explanation on weak concepts.`;

  const levelInstruction =
    preScore >= 70
      ? `This learner is ADVANCED. They have solid foundational knowledge.
- For concepts they got RIGHT: Do NOT repeat what they already know. Take it further. Write about the next level — advanced applications, nuances, expert insights, real-world complexity around that concept.
- For concepts they got WRONG: These are their blind spots. Explain deeply but at an expert level — not basics, more like "here is what you are missing".
- Quizzes should challenge them — situational, analytical, not factual recall.`
      : preScore >= 40
      ? `This learner is INTERMEDIATE. They have some knowledge but clear gaps.
- For concepts they got RIGHT: Reinforce with a practical angle. Show how it connects to other concepts. Give a real-world application they might not have considered.
- For concepts they got WRONG: Slow down. Use clear examples and analogies. Make it click.
- Quizzes should mix application and understanding — not too easy, not too hard.`
      : `This learner is a BEGINNER. Assume minimal prior knowledge.
- For concepts they got RIGHT: Good start — now add a little more depth, one extra layer. Keep it encouraging.
- For concepts they got WRONG: Start from scratch on these. Use the simplest possible language, relatable everyday analogies, very concrete examples. Be warm and encouraging.
- Add extra info cards for weak concepts where needed to build understanding step by step.
- Quizzes should be straightforward and confidence-building.`;

  const prompt = `You are a world-class personalised microlearning designer.

COURSE TOPIC: "${courseTopic}"

ORIGINAL COURSE CONTENT (for context only — do NOT copy this):
${originalCourseSummary}

LEARNER PERFORMANCE:
- Score: ${preScore}% — ${levelLabel}
- Concepts they got RIGHT: ${correctConcepts.length > 0 ? correctConcepts.join(", ") : "none"}
- Concepts they got WRONG: ${wrongConcepts.length > 0 ? wrongConcepts.join(", ") : "none"}

DETAILED Q&A BREAKDOWN:
${qaBreakdown}

YOUR MISSION:
Create a brand new personalised course for this specific learner. 
The original course is just your reference — do NOT copy it.
Write completely fresh content based on what this learner knows and does not know.

${levelInstruction}

CARD COUNT:
${cardCountInstruction}

CONTENT STYLE:
- Info card body: MAX 50 words. Punchy, direct, one clear idea per card.
- No fluff, no "In this card you will learn..." intros
- Quiz: exactly 4 options, only 1 correct, explanation max 25 words
- Write like a brilliant tutor who knows exactly what this person needs

OUTPUT FORMAT — return ONLY a valid JSON array, zero markdown:
[
  {"type":"info","title":"...","body":"..."},
  {"type":"quiz","question":"...","options":[{"text":"...","isCorrect":false},{"text":"...","isCorrect":true},{"text":"...","isCorrect":false},{"text":"...","isCorrect":false}],"explanation":"..."}
]

Return the JSON array now:`;

  const res = await fetch(
    `${BASE}/models/gemini-2.5-flash:generateContent?key=${API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.8, maxOutputTokens: 8192 },
      }),
    }
  );

  if (!res.ok) {
    const err = await res.json();
    throw new Error(err?.error?.message || "Adaptive rewrite failed");
  }

  const data = await res.json();
  const raw = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "[]";
  const cleaned = raw.replace(/```json\n?|```\n?/g, "").trim();
  const generated: any[] = JSON.parse(cleaned);

  // ── Attach proper id, courseId, order to generated cards ──
  const firstCard = originalCards[0];
  const courseId = firstCard?.courseId ?? "";

  const newInfoAndQuizCards: CourseCard[] = generated.map((c, i) => {
    const base = {
      id: `adaptive_${Date.now()}_${i}`,
      courseId,
      order: i + 1,
    };

    if (c.type === "info") {
      return {
        ...base,
        type: "info" as const,
        title: c.title ?? "",
        body: c.body ?? "",
        emoji: "",
      };
    }

    if (c.type === "quiz") {
      return {
        ...base,
        type: "quiz" as const,
        question: c.question ?? "",
        options: c.options ?? [],
        explanation: c.explanation ?? "",
      };
    }

    // fallback
    return {
      ...base,
      type: "info" as const,
      title: c.title ?? "",
      body: c.body ?? "",
      emoji: "",
    };
  });

  // ── Weave fixed cards (poll, podcast, video) back in at their original positions ──
  const totalNew = newInfoAndQuizCards.length + fixedCards.length;
  const result: CourseCard[] = [];
  let infoQuizIdx = 0;

  // Place fixed cards at roughly the same proportional position as original
  const fixedPositions = fixedCards.map((fc) => {
    const originalIdx = originalCards.findIndex((oc) => oc.id === fc.id);
    return Math.round((originalIdx / originalCards.length) * totalNew);
  });

  for (let i = 0; i < totalNew; i++) {
    const fixedHere = fixedCards.find((_, fi) => fixedPositions[fi] === i);
    if (fixedHere) {
      result.push({ ...fixedHere, order: i + 1 });
    } else if (infoQuizIdx < newInfoAndQuizCards.length) {
      result.push({ ...newInfoAndQuizCards[infoQuizIdx], order: i + 1 });
      infoQuizIdx++;
    }
  }

  // push any remaining info/quiz cards
  while (infoQuizIdx < newInfoAndQuizCards.length) {
    result.push({ ...newInfoAndQuizCards[infoQuizIdx], order: result.length + 1 });
    infoQuizIdx++;
  }

  const { generateAIImage } = await import("@/services/aiService");
  for (const card of result) {
    if (card.type === "info") {
      try {
        const imageData = await generateAIImage(card.title, courseTopic, () => {});
        if (imageData) (card as any).imageUrl = imageData.url;
      } catch {
        // non-fatal, card still shows without image
      }
    }
  }

  return result;
};