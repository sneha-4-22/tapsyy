
import { Client, Storage, ID } from "appwrite";

const client = new Client()
  .setEndpoint(import.meta.env.VITE_APPWRITE_ENDPOINT)
  .setProject(import.meta.env.VITE_APPWRITE_PROJECT_ID);

const storage = new Storage(client);
const BUCKET_ID = import.meta.env.VITE_APPWRITE_AUDIO_BUCKET_ID;

const API_KEY = import.meta.env.VITE_GEMINI_API_KEY;
const BASE = "https://generativelanguage.googleapis.com/v1beta";

const gemini = async (model: string, body: object) => {
  const res = await fetch(`${BASE}/models/${model}:generateContent?key=${API_KEY}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err?.error?.message || `${model} call failed`);
  }
  return res.json();
};

const extractTokens = (data: any): number =>
  (data?.usageMetadata?.promptTokenCount ?? 0) +
  (data?.usageMetadata?.candidatesTokenCount ?? 0);

const pcm16ToWavBuffer = (pcmBase64: string): ArrayBuffer => {
  const pcmBytes = Uint8Array.from(atob(pcmBase64), (c) => c.charCodeAt(0));
  const sampleRate = 24000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = pcmBytes.length;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const write = (o: number, s: string) =>
    [...s].forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)));

  write(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  write(36, "data");
  view.setUint32(40, dataSize, true);
  new Uint8Array(buffer, 44).set(pcmBytes);
  return buffer;
};

const mergeWavBuffers = (buffers: ArrayBuffer[]): Blob => {
  const headerSize = 44;
  const totalPcm = buffers.reduce((s, b) => s + b.byteLength - headerSize, 0);
  const merged = new ArrayBuffer(headerSize + totalPcm);
  const out = new Uint8Array(merged);

  out.set(new Uint8Array(buffers[0], 0, headerSize), 0);

  const dv = new DataView(merged);
  dv.setUint32(4, 36 + totalPcm, true);
  dv.setUint32(40, totalPcm, true);

  let offset = headerSize;
  for (const buf of buffers) {
    const pcm = new Uint8Array(buf, headerSize);
    out.set(pcm, offset);
    offset += pcm.length;
  }

  return new Blob([merged], { type: "audio/wav" });
};

const generateTTS = async (
  text: string,
  voice: "Puck" | "Charon"
): Promise<ArrayBuffer | null> => {
  try {
    const res = await fetch(
      `${BASE}/models/gemini-2.5-flash-preview-tts:generateContent?key=${API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text }] }],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } },
            },
          },
        }),
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const b64 = data.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    return b64 ? pcm16ToWavBuffer(b64) : null;
  } catch {
    return null;
  }
};

const generatePodcastScript = async (
  topic: string
): Promise<{ lines: { speaker: "host" | "guest"; text: string }[]; tokens: number }> => {
  const data = await gemini("gemini-2.5-flash", {
    contents: [{
      parts: [{
        text: `Create a casual, engaging 90-second podcast conversation about: "${topic}"

STRICT RULES:
- 2 speakers: Host and Guest
- Exactly 10 exchanges (5 host, 5 guest alternating), start with host
- Each 1-2 sentences MAX — keep it punchy . Natural sentences. No apostrophes. No quotes inside text.
- No contractions (use "do not" not "don't", "it is" not "it's")
- No special characters inside text values

Return ONLY raw JSON array, zero markdown:
[{"speaker":"host","text":"..."},{"speaker":"guest","text":"..."}]`,
      }],
    }],
    generationConfig: { 
      temperature: 0.75,  
      maxOutputTokens: 2048,  
    },
  });
  
  const raw = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  
  const cleaned = raw
    .replace(/```json\n?|```\n?/g, "")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, " ") // control chars remove
    .trim();
  
  // Safe parse with fallback
  let lines;
  try {
    lines = JSON.parse(cleaned);
  } catch {
    // Agar JSON broken hai toh regex se extract karo
    const matches = [...cleaned.matchAll(/\{"speaker":"(host|guest)","text":"([^"]+)"\}/g)];
    if (matches.length === 0) throw new Error("Could not parse podcast script");
    lines = matches.map(m => ({ speaker: m[1] as "host" | "guest", text: m[2] }));
  }
  
  return { lines, tokens: extractTokens(data) };
};
const generateAndSavePodcastAudio = async (
  topic: string,
  fileId: string,
  onProgress: (msg: string) => void
): Promise<{ fileId: string; tokens: number } | null> => {
  try {
    onProgress("🎙️ Writing podcast script...");
    const { lines: script, tokens: scriptTokens } = await generatePodcastScript(topic);

    const buffers: ArrayBuffer[] = [];
    for (let i = 0; i < script.length; i++) {
      onProgress(`🎙️ Generating voice ${i + 1}/${script.length}...`);
      const voice = script[i].speaker === "host" ? "Puck" : "Charon";
      const buf = await generateTTS(script[i].text, voice);
      if (buf) buffers.push(buf);
    }

    if (!buffers.length) return null;

    onProgress("🎙️ Saving podcast audio...");
    const merged = mergeWavBuffers(buffers);
    const file = new File([merged], `${fileId}.wav`, { type: "audio/wav" });

    await storage.createFile(BUCKET_ID, fileId, file);
    return { fileId, tokens: scriptTokens };
  } catch (e) {
    console.warn("Podcast audio generation failed:", e);
    return null;
  }
};

export const generateAIImage = async (
  cardTitle: string,
  topic: string,
  onProgress: (msg: string) => void
): Promise<{ fileId: string; url: string } | null> => {
  try {
    onProgress(`🎨 Fetching image for "${cardTitle}"...`);

    // Keywords: card title + topic
    const query = `${cardTitle} ${topic}`.slice(0, 100);

    const res = await fetch(
      `https://api.unsplash.com/search/photos?query=${encodeURIComponent(query)}&per_page=3&orientation=landscape`,
      {
        headers: {
          Authorization: `Client-ID ${import.meta.env.VITE_UNSPLASH_ACCESS_KEY}`,
        },
      }
    );

    if (!res.ok) {
      console.warn("Unsplash fetch failed for:", cardTitle);
      return null;
    }

    const data = await res.json();
    const photos = data.results;

    if (!photos || photos.length === 0) {
      const fallbackRes = await fetch(
        `https://api.unsplash.com/search/photos?query=${encodeURIComponent(topic)}&per_page=3&orientation=landscape`,
        { headers: { Authorization: `Client-ID ${import.meta.env.VITE_UNSPLASH_ACCESS_KEY}` } }
      );
      const fallbackData = await fallbackRes.json();
      const fallbackPhotos = fallbackData.results;
      if (!fallbackPhotos || fallbackPhotos.length === 0) return null;
      const fallbackPhoto = fallbackPhotos[Math.floor(Math.random() * fallbackPhotos.length)];
      return { fileId: "", url: fallbackPhoto.urls.small };
    }

    const photo = photos[Math.floor(Math.random() * photos.length)];
   const url = photo.urls.small;

    return { fileId: "", url };
  } catch (e) {
    console.warn("Unsplash image fetch failed:", e);
    return null;
  }
};

export const generateCourseBlueprint = async (
  prompt: Record<string, unknown>
): Promise<{ modules: any[]; tokens: number }> => {
  const { skill, audience, goal, challenges, context, cardCount } = prompt;

  const text = `You are an expert instructional designer. Design a MODULE STRUCTURE for this microlearning course.

COURSE DETAILS:
- Topic: ${skill}
- Audience: ${audience}
- Goal: ${goal}
- Challenges: ${challenges}
- Context: ${context}
- Total Cards: ${cardCount}

YOUR JOB:
1. Decide how many modules (2, 3, or 4) based on topic complexity
2. Distribute cards logically across modules
3. Each module must have clear learning objective
4. Flow must be: Foundations → Core Concepts → Application (→ Practice if 4 modules)
5. Decide card TYPES for each slot (info/quiz/poll/podcast)
6. Last card of each module should be a quiz (knowledge check)
7. One podcast card somewhere in the middle of the course

RULES:
- Total cards across all modules must equal exactly ${cardCount}
- Return ONLY valid JSON, zero markdown
- Each module needs 2-6 cards minimum

Return this exact JSON:
{
  "modules": [
    {
      "id": "m1",
      "title": "Module Title",
      "objective": "What learner will achieve in this module",
      "order": 1,
      "cards": [
        {"topic": "specific card topic", "type": "info"},
        {"topic": "specific card topic", "type": "quiz"}
      ]
    }
  ]
}`;

  const data = await gemini("gemini-3.1-pro-preview", {
    contents: [{ parts: [{ text }] }],
    generationConfig: { temperature: 0.7, maxOutputTokens: 4096 },
  });

  const raw = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  const cleaned = raw.replace(/```json\n?|```\n?/g, "").trim();
  const parsed = JSON.parse(cleaned);

  return { modules: parsed.modules, tokens: extractTokens(data) };
};

export const generateModuleCards = async (
  module: any,
  courseContext: Record<string, unknown>,
  prevModuleTitle: string | null,
  nextModuleTitle: string | null
): Promise<{ cards: Record<string, unknown>[]; tokens: number }> => {
  const { skill, audience, goal } = courseContext;
  const cardCount = module.cards.length;

  const text = `You are an expert microlearning content writer.

Generate exactly ${cardCount} cards for this module:

MODULE: "${module.title}"
OBJECTIVE: "${module.objective}"
COURSE TOPIC: ${skill}
AUDIENCE: ${audience}
GOAL: ${goal}
${prevModuleTitle ? `PREVIOUS MODULE: "${prevModuleTitle}" (cards should build on this)` : "THIS IS THE FIRST MODULE — start with a strong hook"}
${nextModuleTitle ? `NEXT MODULE: "${nextModuleTitle}" (last card should bridge to this)` : "THIS IS THE LAST MODULE — end with actionable takeaway"}

CARDS TO GENERATE (follow this plan exactly):
${module.cards.map((c: any, i: number) => `Card ${i + 1}: type="${c.type}", topic="${c.topic}"`).join("\n")}

STRICT RULES:
- Return ONLY a valid JSON array. Zero markdown.
- Body text MAX 40 words. Short. Punchy. One idea per card.
- No fluff, no "In this module..." intros
- Write like a pro microlearning designer — direct, snappy, memorable
- QUIZ: exactly 4 options, only 1 correct
- POLL: casual, opinion-based questions
- PODCAST: just title field needed
- Do NOT include emoji field in INFO cards

SCHEMAS:
INFO:    {"type":"info","title":"...","body":"..."}
QUIZ:    {"type":"quiz","question":"...","options":[{"text":"...","isCorrect":false},{"text":"...","isCorrect":true},{"text":"...","isCorrect":false},{"text":"...","isCorrect":false}],"explanation":"..."}
POLL:    {"type":"poll","question":"...","options":[{"text":"...","votes":0},{"text":"...","votes":0},{"text":"...","votes":0}]}
PODCAST: {"type":"podcast","title":"Deep Dive: [specific aspect]"}

Return ONLY the JSON array with exactly ${cardCount} cards.`;

  const data = await gemini("gemini-2.5-flash", {
    contents: [{ parts: [{ text }] }],
    generationConfig: { temperature: 0.8, maxOutputTokens: 8192 },
  });

  const raw = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  const cleaned = raw.replace(/```json\n?|```\n?/g, "").trim();
  const cards = JSON.parse(cleaned);

  return {
    cards: cards.map((card: Record<string, unknown>, idx: number) => ({
      ...card,
      id: `card_${Date.now()}_${module.id}_${idx}`,
      moduleId: module.id,
      order: idx + 1,
    })),
    tokens: extractTokens(data),
  };
};

export const generateCourse = async (
  prompt: Record<string, unknown>
): Promise<{ cards: Record<string, unknown>[]; tokens: number }> => {
  const { skill, audience, goal, challenges, context, cardCount } = prompt;

  const text = `
You are an expert microlearning course designer. Create exactly ${cardCount} learning cards.

COURSE DETAILS:
- Skill: ${skill}
- Audience: ${audience}
- Goal: ${goal}
- Challenges learners face: ${challenges}
- Context: ${context}

STRICT RULES:
- Return ONLY a valid JSON array. Zero markdown. Zero explanation.
- Card 1: Engaging hook INFO card
- Cards 2 to ${Math.floor(Number(cardCount) / 2) - 1}: Mix of INFO + QUIZ + POLL cards
- Card at position ${Math.floor(Number(cardCount) / 2)}: PODCAST card
- Cards ${Math.floor(Number(cardCount) / 2) + 1} to ${Number(cardCount) - 2}: Mix of INFO + QUIZ + POLL cards
- Second to last card: A practical tips INFO card
- QUIZ cards must have exactly 4 options, only 1 correct

CONTENT STYLE — THIS IS CRITICAL:
- Body text MAX 40 words. Short. Punchy. One idea per card.
- No fluff, no "In this card we will learn..." intros
- Write like a Micro learning content direct, snappy, memorable
- Use line breaks to create visual breathing room (max 2 short paragraphs)
- Quiz explanations: max 20 words, straight to the point
- Poll questions: casual, opinion-based, conversational

IMPORTANT: Do NOT include emoji field in INFO cards. Images will be added automatically.

CARD SCHEMAS — use exactly these:

INFO:    {"type":"info","order":1,"title":"...","body":"..."}
QUIZ:    {"type":"quiz","order":2,"question":"...","options":[{"text":"...","isCorrect":false},{"text":"...","isCorrect":true},{"text":"...","isCorrect":false},{"text":"...","isCorrect":false}],"explanation":"..."}
POLL:    {"type":"poll","order":3,"question":"...","options":[{"text":"...","votes":0},{"text":"...","votes":0},{"text":"...","votes":0}]}
PODCAST: {"type":"podcast","order":${Math.floor(Number(cardCount) / 2)},"title":"Deep Dive: [specific aspect of the skill]"}

Return ONLY the JSON array with exactly ${cardCount} cards.
`;

  const data = await gemini("gemini-2.5-flash", {
    contents: [{ parts: [{ text }] }],
    generationConfig: { temperature: 0.8, maxOutputTokens: 8192 },
  });

  const raw = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
  const cleaned = raw.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
  const cards = JSON.parse(cleaned);

  return {
    cards: cards.map((card: Record<string, unknown>, idx: number) => ({
      ...card,
      id: `card_${Date.now()}_${idx}`,
      courseId: "pending",
      order: idx + 1,
    })),
    tokens: extractTokens(data),
  };
};

export const generateFullCourse = async (
  prompt: Record<string, unknown>,
  onProgress: (step: string, pct: number) => void
): Promise<{ cards: Record<string, unknown>[]; modules: any[]; totalTokens: number }> => {
  let totalTokens = 0;

  // Step 1 — Generate course blueprint (modules plan)
  onProgress("🧠 Designing your course structure...", 8);
  let blueprint: any = null;
  let allCards: Record<string, unknown>[] = [];

  try {
    const { modules: bpModules, tokens: bpTokens } = await generateCourseBlueprint(prompt);
    blueprint = bpModules;
    totalTokens += bpTokens;

    // Step 2 — Generate cards module by module
    for (let i = 0; i < blueprint.length; i++) {
      const module = blueprint[i];
      const prevTitle = i > 0 ? blueprint[i - 1].title : null;
      const nextTitle = i < blueprint.length - 1 ? blueprint[i + 1].title : null;
      const pct = 15 + ((i + 1) / blueprint.length) * 20;

      onProgress(`✨ Writing Module ${i + 1}: ${module.title}...`, pct);

      const { cards: moduleCards, tokens: moduleTokens } = await generateModuleCards(
        module, prompt, prevTitle, nextTitle
      );
      totalTokens += moduleTokens;
      allCards.push(...moduleCards);
    }
  } catch (e) {
    console.error("Blueprint generation failed — FULL ERROR:", e);
    throw new Error(`Course generation failed: ${e instanceof Error ? e.message : "Unknown error"}`);
  }

  // Re-order all cards globally
  allCards = allCards.map((card, idx) => ({ ...card, order: idx + 1 }));

  onProgress("📝 Cards ready!", 35);

  const cards = allCards;
  const topic = prompt.skill as string;

  // Step 2 — Generate AI images for ALL INFO cards
  const infoCards = cards.filter(
    (c: Record<string, unknown>) => c.type === "info"
  );

  for (let i = 0; i < infoCards.length; i++) {
    const card = infoCards[i];
    const basePct = 30 + ((i + 1) / infoCards.length) * 25;

    const imageData = await generateAIImage(
      card.title as string,
      topic,
      (msg) => onProgress(msg, basePct)
    );

    if (imageData) {
      card.imageUrl = imageData.url;
      card.imageFileId = imageData.fileId;
    
    }
  }

  onProgress("🎙️ Preparing podcast cards...", 55);

  // Step 3 — Find podcast cards and generate audio for each
  const podcastCards = cards.filter(
    (c: Record<string, unknown>) => c.type === "podcast"
  );

  if (podcastCards.length > 0) {
    for (let i = 0; i < podcastCards.length; i++) {
      const card = podcastCards[i];
      const podTopic = card.title as string;
      const tempId = card.id as string;

      const basePct = 55 + (i / podcastCards.length) * 30;

      const result = await generateAndSavePodcastAudio(
        podTopic,
        tempId,
        (msg) => onProgress(msg, basePct)
      );

      if (result) {
        card.audioFileId = result.fileId;
        totalTokens += result.tokens;
      }
    }
  }

  onProgress("💾 Saving your course...", 88);
  return { cards, modules: blueprint ?? [], totalTokens };
};

export const generateCardImage = async (
  title: string,
  topic: string
): Promise<string | null> => {
  try {
    const res = await fetch(
      `${BASE}/models/imagen-3.0-generate-001:predict?key=${API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instances: [{
            prompt: `Minimalist dark background illustration for a microlearning card about "${title}" in context of "${topic}". Abstract, modern, no text, dark mood with neon green accents, suitable for mobile education app.`,
          }],
          parameters: {
            sampleCount: 1,
            aspectRatio: "16:9",
            safetySetting: "block_only_high",
          },
        }),
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const b64 = data.predictions?.[0]?.bytesBase64Encoded;
    return b64 ? `data:image/png;base64,${b64}` : null;
  } catch (err) {
    console.warn("Image generation failed:", err);
    return null;
  }
};