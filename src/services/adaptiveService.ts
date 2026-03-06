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

  // ── Step 1: Learner profile banao ─────────────────────────────────────────
  const correctConcepts: string[] = [];
  const wrongConcepts: string[] = [];

  const assessmentBreakdown = preQuestions
    .map((q, i) => {
      const isCorrect = preAnswers[i] === q.correctIndex;
      const learnerAnswer = q.options[preAnswers[i]] ?? "No answer";
      const correctAnswer = q.options[q.correctIndex];

      if (isCorrect) correctConcepts.push(q.conceptTag);
      else wrongConcepts.push(q.conceptTag);

      return `Q${i + 1}: "${q.question}"
  Learner chose: "${learnerAnswer}" → ${isCorrect ? "CORRECT ✓" : `WRONG ✗ (correct: "${correctAnswer}")`}
  Concept tag: ${q.conceptTag}`;
    })
    .join("\n\n");

  const levelLabel =
    preScore >= 70 ? "ADVANCED" : preScore >= 40 ? "INTERMEDIATE" : "BEGINNER";

  // ── Step 2: Full course string banao (with cardId so AI can reference) ────
  const courseString = originalCards
    .map((c, idx) => {
      const moduleId = (c as any).moduleId ?? "no-module";
      if (c.type === "info")
        return `[${idx}] cardId="${c.id}" moduleId="${moduleId}" type=INFO\n  title: "${c.title}"\n  body: "${c.body}"`;
      if (c.type === "quiz")
        return `[${idx}] cardId="${c.id}" moduleId="${moduleId}" type=QUIZ\n  question: "${c.question}"\n  options: ${c.options.map((o, oi) => `${String.fromCharCode(65 + oi)}) "${o.text}"${o.isCorrect ? " ✓" : ""}`).join(", ")}\n  explanation: "${c.explanation}"`;
      if (c.type === "poll")
        return `[${idx}] cardId="${c.id}" moduleId="${moduleId}" type=POLL → SKIP (return as-is)`;
      if (c.type === "podcast")
        return `[${idx}] cardId="${c.id}" moduleId="${moduleId}" type=PODCAST → SKIP (return as-is)`;
      if (c.type === "video")
        return `[${idx}] cardId="${c.id}" moduleId="${moduleId}" type=VIDEO → SKIP (return as-is)`;
      return "";
    })
    .filter(Boolean)
    .join("\n\n");

  // ── Step 3: Prompt ────────────────────────────────────────────────────────
  const prompt = `You are a world-class personalised microlearning editor.

COURSE TOPIC: "${courseTopic}"

━━━ LEARNER PROFILE ━━━
Overall score: ${preScore}% — ${levelLabel}
Concepts they KNOW: ${correctConcepts.length > 0 ? correctConcepts.join(", ") : "none"}
Concepts they DON'T KNOW: ${wrongConcepts.length > 0 ? wrongConcepts.join(", ") : "none"}

━━━ DETAILED ASSESSMENT BREAKDOWN ━━━
${assessmentBreakdown}

━━━ FULL COURSE CARDS ━━━
${courseString}

━━━ YOUR MISSION ━━━
You have been given a copy of this course. Edit it for THIS specific learner.

RULES:
1. POLL, PODCAST, VIDEO cards → always return as-is with skip=true
2. For each INFO and QUIZ card — decide:
   - Does this card cover a concept the learner ALREADY KNOWS?
     → Rewrite it with DEEPER / ADVANCED content on that concept
     → Go beyond what they know — next level insights, real-world complexity, expert nuance
   - Does this card cover a concept the learner DOES NOT KNOW?
     → Return as-is with skip=true (original card is already the best explanation)
   - Card covers a concept NOT directly tested?
     → Use learner's overall level (${levelLabel}) to decide tone and depth

3. ADVANCED learner (score 70%+):
   - Known concepts: push further — nuances, edge cases, advanced applications
   - Quiz: situational and analytical, not factual recall

4. INTERMEDIATE learner (score 40-69%):
   - Known concepts: practical angle, real-world connection
   - Quiz: mix of application and understanding

5. BEGINNER learner (score <40%):
   - Known concepts: add one more layer, keep encouraging
   - Quiz: straightforward, confidence-building

CONTENT STYLE:
- Info body: MAX 50 words. One punchy idea. No fluff.
- Quiz: exactly 4 options, 1 correct, explanation max 25 words
- Write like a brilliant tutor who knows exactly what this person needs

━━━ OUTPUT FORMAT ━━━
Return ONLY a valid JSON array, zero markdown, same length as input (${originalCards.length} items):

For cards to REWRITE (info/quiz where learner knows the concept):
{"cardId":"...","skip":false,"type":"info","title":"NEW title","body":"NEW body"}
{"cardId":"...","skip":false,"type":"quiz","question":"NEW question","options":[{"text":"...","isCorrect":false},{"text":"...","isCorrect":true},{"text":"...","isCorrect":false},{"text":"...","isCorrect":false}],"explanation":"NEW explanation"}

For cards to SKIP (learner doesn't know concept, or poll/podcast/video):
{"cardId":"...","skip":true}

Return exactly ${originalCards.length} items in the same order. Start with [`;

  // ── Step 4: Gemini call ───────────────────────────────────────────────────
  const res = await fetch(
    `${BASE}/models/gemini-3-flash-preview:generateContent?key=${API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.75,
          maxOutputTokens: 32000,
        },
      }),
    }
  );

  if (!res.ok) {
    const err = await res.json();
    throw new Error(err?.error?.message || "Adaptive rewrite failed");
  }

  const data = await res.json();
  const raw = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "[]";
  const cleaned = raw
    .replace(/```json\n?|```\n?/g, "")
    .trim()
    // prompt ends with "Start with [" so raw might not have opening bracket
    .replace(/^\[?/, "[")
    .replace(/\]?$/, "]");

  let aiOutput: any[] = [];
  try {
    aiOutput = JSON.parse(cleaned);
  } catch {
    // If parse fails, fall back to original cards entirely
    console.warn("Adaptive rewrite JSON parse failed — returning original cards");
    return originalCards;
  }

  // ── Step 5: Merge AI output with original cards ───────────────────────────
  // Build a map from cardId → ai result for fast lookup
  const aiMap = new Map<string, any>();
  for (const item of aiOutput) {
    if (item?.cardId) aiMap.set(item.cardId, item);
  }

  const mergedCards: CourseCard[] = originalCards.map((original) => {
    const ai = aiMap.get(original.id);

    // No AI output for this card, or AI said skip → return original as-is
    if (!ai || ai.skip === true) {
      return { ...original };
    }

    // INFO card rewrite
    if (original.type === "info" && ai.type === "info") {
      return {
        ...original,               // preserves: id, courseId, order, moduleId, imageUrl, emoji
        title: ai.title ?? original.title,
        body: ai.body ?? original.body,
        imageUrl: undefined,       // will be regenerated below
      } as CourseCard;
    }

    // QUIZ card rewrite
    if (original.type === "quiz" && ai.type === "quiz") {
      return {
        ...original,               // preserves: id, courseId, order, moduleId
        question: ai.question ?? original.question,
        options: ai.options ?? original.options,
        explanation: ai.explanation ?? original.explanation,
      } as CourseCard;
    }

    // Type mismatch or anything else → return original
    return { ...original };
  });

  // ── Step 6: Regenerate images for rewritten INFO cards ────────────────────
  const { generateAIImage } = await import("@/services/aiService");

  for (let i = 0; i < mergedCards.length; i++) {
    const merged = mergedCards[i];
    const original = originalCards[i];

    // Only regenerate if it's an info card that was actually rewritten
    if (merged.type === "info" && original.type === "info") {
      const wasRewritten =
        merged.title !== original.title || merged.body !== original.body;

      if (wasRewritten) {
        try {
          const imageData = await generateAIImage(
            merged.title,
            courseTopic,
            () => {}
          );
          if (imageData) {
            (mergedCards[i] as any).imageUrl = imageData.url;
            (mergedCards[i] as any).imageFileId = imageData.fileId;
          }
        } catch {
          // non-fatal — card shows without image
        }
      } else {
        // Card was NOT rewritten — restore original imageUrl
        (mergedCards[i] as any).imageUrl = (original as any).imageUrl ?? undefined;
        (mergedCards[i] as any).imageFileId = (original as any).imageFileId ?? undefined;
      }
    }
  }

  return mergedCards;
};