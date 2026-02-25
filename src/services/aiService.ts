// src/services/aiService.ts
// Enhanced with AI image generation for ALL info cards during course creation

import { Client, Storage, ID } from "appwrite";

const client = new Client()
  .setEndpoint(import.meta.env.VITE_APPWRITE_ENDPOINT)
  .setProject(import.meta.env.VITE_APPWRITE_PROJECT_ID);

const storage = new Storage(client);
const BUCKET_ID = import.meta.env.VITE_APPWRITE_AUDIO_BUCKET_ID;

const API_KEY = import.meta.env.VITE_GEMINI_API_KEY;
const BASE = "https://generativelanguage.googleapis.com/v1beta";

// ─── Helper: Gemini API call ─────────────────────────────────
// Returns the full response; token counts live in .usageMetadata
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

// Extract total token count from a Gemini response
const extractTokens = (data: any): number =>
  (data?.usageMetadata?.promptTokenCount ?? 0) +
  (data?.usageMetadata?.candidatesTokenCount ?? 0);

// ─── PCM → WAV ArrayBuffer ────────────────────────────────────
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

// ─── Merge WAV buffers → single Blob ─────────────────────────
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

// ─── Generate TTS for one line ────────────────────────────────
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

// ─── Generate podcast script ──────────────────────────────────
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
      temperature: 0.75,  // thoda kam karo stability ke liye
      maxOutputTokens: 2048,  // kam tokens = cleaner output
    },
  });
  
  const raw = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  
  // Robust cleaning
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
// ─── Generate + upload podcast audio ──────────────────────────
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

// ─── Generate AI Image for INFO card ─────────────────────────
// Uses gemini-2.5-flash-preview-image-generation (inline base64 response)
const generateAIImage = async (
  cardTitle: string,
  topic: string,
  onProgress: (msg: string) => void
): Promise<{ fileId: string; url: string } | null> => {
  try {
    onProgress(`🎨 Generating image for "${cardTitle}"...`);

    const prompt = `Minimalist dark background illustration for a microlearning card about "${cardTitle}" in context of "${topic}". Abstract, modern, professional, no text, dark mood with neon green and purple accents, suitable for mobile education app. High quality, visually striking.`;

    const res = await fetch(
      `${BASE}/models/gemini-2.5-flash-image:generateContent?key=${API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
        }),
      }
    );

    if (!res.ok) {
      console.warn("Image generation API failed for:", cardTitle);
      return null;
    }

    const data = await res.json();
    // Find the IMAGE part in the response
    const parts = data.candidates?.[0]?.content?.parts ?? [];
    const imagePart = parts.find((p: any) => p.inlineData?.mimeType?.startsWith("image/"));
    const b64 = imagePart?.inlineData?.data;

    if (!b64) {
      console.warn("No image data returned for:", cardTitle);
      return null;
    }

    onProgress(`🎨 Uploading image for "${cardTitle}"...`);
    const mimeType = imagePart.inlineData.mimeType ?? "image/png";
    const binaryString = atob(b64);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: mimeType });
    const ext = mimeType.split("/")[1] ?? "png";
    const imageFile = new File([blob], `card-image-${Date.now()}.${ext}`, { type: mimeType });

    const fileId = ID.unique();
    await storage.createFile(BUCKET_ID, fileId, imageFile);

    const url = storage.getFileView(BUCKET_ID, fileId).toString();
    return { fileId, url };
  } catch (e) {
    console.warn("AI image generation failed:", e);
    return null;
  }
};

// ─── 1. GENERATE COURSE CARDS ─────────────────────────────────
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

// ─── 2. FULL COURSE PIPELINE with AI IMAGES on ALL INFO cards ─
export const generateFullCourse = async (
  prompt: Record<string, unknown>,
  onProgress: (step: string, pct: number) => void
): Promise<{ cards: Record<string, unknown>[]; totalTokens: number }> => {
  let totalTokens = 0;

  // Step 1 — Generate all cards
  onProgress("✨ AI is writing your cards...", 15);
  const { cards, tokens: cardTokens } = await generateCourse(prompt);
  totalTokens += cardTokens;
  onProgress("📝 Cards ready!", 30);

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
      // Image generation tokens are harder to track from Gemini image API;
      // apply a flat estimate per image (Gemini image ≈ 500 tokens)
      totalTokens += 500;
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
  return { cards, totalTokens };
};

// ─── 3. GENERATE CARD IMAGE (Manual - kept for backwards compatibility) ───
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