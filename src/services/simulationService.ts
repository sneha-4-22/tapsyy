import type { CardContentSummary } from "@/components/Assessment";
import { saveSimulationScenario, getSimulationScenario } from "@/services/courseService";


export interface SimulationScenario {
  title: string;
  context: string;
  scenario: string;      
  openingQuestion: string; 
  totalQuestions: number; 
}

export interface SimulationResponse {
  questionIndex: number;
  questionText: string;
  questionType: "opening" | "followup";
  learnerResponse: string;
  timestamp: string;
}

const buildContentSummary = (courseCards: CardContentSummary[]): string =>
  courseCards
    .slice(0, 8)
    .map((card, idx) => {
      if (card.type === "info" && card.title)
        return `[Card ${idx + 1}] "${card.title}": ${card.body ?? ""}`;
      if (card.type === "quiz" && card.question) {
        const correct = card.options?.find((o: any) => o.isCorrect)?.text ?? "";
        return `[Card ${idx + 1} - Concept] Q: "${card.question}" → A: "${correct}"`;
      }
      if (card.type === "video" && card.title)
        return `[Card ${idx + 1} - Video] "${card.title}": ${card.body ?? ""}`;
      return null;
    })
    .filter(Boolean)
    .join("\n\n");

const API_KEY = import.meta.env.VITE_GEMINI_API_KEY;
const BASE = "https://generativelanguage.googleapis.com/v1beta";

const callGemini = async (prompt: string, maxTokens = 800): Promise<string> => {
  const res = await fetch(
    `${BASE}/models/gemini-2.5-flash:generateContent?key=${API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: maxTokens,
        },
      }),
    }
  );
  if (!res.ok) throw new Error(`Gemini API error: ${res.status}`);
  const data = await res.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? "";
};


export const generateSimulation = async (
  topic: string,
  courseCards: CardContentSummary[],
  courseId?: string
): Promise<{ scenario: SimulationScenario }> => {

  // Check if already stored
  if (courseId) {
    const stored = await getSimulationScenario(courseId);
    if (stored) return { scenario: stored as SimulationScenario };
  }

  const contentSummary = buildContentSummary(courseCards);

  const prompt = `You are designing a real-world simulation scenario for a microlearning course on: "${topic}"

Course content:
${contentSummary}

Create ONE rich, ambiguous professional scenario that:
- Has NO single correct answer — it tests judgment, values, and applied thinking
- Is directly rooted in "${topic}" and the course content above
- Feels like a genuine, high-stakes situation a professional would face
- Is detailed enough to spark real reflection (100–160 words)

Also decide how many follow-up questions this scenario deserves (3 to 6) based on how layered and complex it is. A nuanced ethical dilemma warrants more; a focused operational challenge fewer.

Return ONLY valid JSON, no markdown, no explanation:
{
  "title": "Short evocative title (4–7 words)",
  "context": "1–2 sentence background",
  "scenario": "Full scenario in second person You are... (100–160 words)",
  "openingQuestion": "First open-ended question — no right answer, 1 sentence",
  "totalQuestions": 4
}

CRITICAL: Return ONLY the raw JSON object. No markdown. No backticks. No explanation. Start your response with { and end with }`;

  try {
    const raw = await callGemini(prompt, 2000);
    console.log("GEMINI RAW RESPONSE:", raw); // debug
    const cleaned = raw
      .replace(/```json\n?/gi, "")
      .replace(/```\n?/g, "")
      .replace(/[\x00-\x1F\x7F]/g, " ") // eslint-disable-line no-control-regex
      .trim();
    // Extract JSON object if there's extra text around it
    const parsed = JSON.parse(cleaned);

    const scenario: SimulationScenario = {
        title: parsed.title ?? `${topic} — Real-World Scenario`,
        context: parsed.context ?? `A complex ${topic} situation requires your judgment.`,
        scenario: parsed.scenario ?? `You are a professional navigating a critical ${topic} challenge. The situation involves competing priorities, limited information, and real consequences. Your team is looking to you for direction.`,
        openingQuestion: parsed.openingQuestion ?? `How would you approach this situation, and what factors matter most to you?`,
        totalQuestions: Math.min(4, Math.max(3, Number(parsed.totalQuestions) || 4)),
    };

    if (courseId) await saveSimulationScenario(courseId, scenario);
    return { scenario };

  } catch (err) {
    console.warn("generateSimulation failed, using fallback:", err);
    return {
      scenario: {
        title: `${topic} — Judgment Call`,
        context: `A real-world ${topic} situation demands your professional judgment.`,
        scenario: `You are a professional working in ${topic}. A critical situation has emerged that requires a difficult decision. There are competing priorities, limited information, and real stakes. Your team is looking to you for direction — but there is no obvious right answer. Every path forward involves trade-offs, and your choice will reveal your values, reasoning, and understanding of ${topic} in practice. Think carefully about what matters most before you respond.`,
        openingQuestion: `How would you approach this situation, and what factors matter most to you in deciding what to do?`,
        totalQuestions: 4,
      },
    };
  }
};

// ─── Generate follow-up question ──────────────────────────────────────────────

const FOLLOW_UP_ANGLES = [
  "Probe their reasoning — ask WHY they made that choice and what core assumption drives it",
  "Introduce a new constraint or complication to their plan — test how they adapt",
  "Ask them to consider the perspective of someone directly affected by their decision",
  "Push on a potential blind spot or trade-off they may not have acknowledged",
  "Ask what they would do differently if one key factor changed",
];

export const generateFollowUp = async (
  topic: string,
  scenario: string,
  conversationHistory: SimulationResponse[],
  questionIndex: number
): Promise<string> => {
  const historyText = conversationHistory
    .map((ex, i) => `Q${i + 1}: ${ex.questionText}\nLearner: ${ex.learnerResponse}`)
    .join("\n\n");

  const lastResponse = conversationHistory[conversationHistory.length - 1]?.learnerResponse ?? "";
  const angle = FOLLOW_UP_ANGLES[Math.min(questionIndex - 1, FOLLOW_UP_ANGLES.length - 1)];

  const prompt = `You are facilitating a professional simulation debrief on "${topic}".

Scenario: ${scenario}

Conversation so far:
${historyText}

The learner just said: "${lastResponse}"

Your role (angle: ${angle}):
- Is MAX 20 words — short, punchy, complete
Write ONE sharp follow-up question that:
- Responds directly to what the learner just wrote — reference their specific words
- Probes deeper without judging right or wrong
- Feels like a thoughtful interviewer, not a quiz master
- Has no correct answer
- MUST be a complete sentence ending with a question mark
Return ONLY the question text. Nothing else. No ellipsis. No trailing words.`;

  try {
    return await callGemini(prompt, 1000);
  } catch {
    const fallbacks = [
      "What assumption is your approach built on, and how certain are you it holds?",
      "How would someone who disagreed with you frame this situation?",
      "If this decision went badly, what would you say went wrong?",
      "What would need to be true for you to change your approach entirely?",
      "Who else is affected by this, and how does that change your thinking?",
    ];
    return fallbacks[Math.min(questionIndex - 1, fallbacks.length - 1)];
  }
};