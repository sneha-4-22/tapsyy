<p align="center">
  <img src="https://img.shields.io/badge/tapsy-microlearning-C6FF00?style=for-the-badge&labelColor=0D0F14&color=C6FF00" />
  <img src="https://img.shields.io/badge/built%20with-Appwrite-A78BFA?style=for-the-badge&labelColor=0D0F14" />
  <img src="https://img.shields.io/badge/AI-Google%20Gemini-4285F4?style=for-the-badge&labelColor=0D0F14" />
</p>

<h1 align="center">
  <br/>
  🟢 tapsy
  <br/>
</h1>

<h3 align="center">
  AI-powered microlearning — create a full course in minutes, not days.
</h3>


<br/>

---

## 🤔 What is Tapsy?

**Tapsy** is an AI-native microlearning platform that lets anyone create, publish and track bite-sized interactive courses — in minutes, not days.

Creators chat with an AI to design their course. Learners swipe through interactive cards and get a **personalised experience** based on their prior knowledge. No accounts needed for learners — just a link.


<br/>

---

## 🎯 The Problem

| Problem | How most tools handle it |
|---|---|
| Course creation takes hours | Manual writing, design, video editing |
| Every learner gets the same content | No personalisation at all |
| No visibility into engagement | Only a final completion rate |
| Learners need to sign up | High drop-off before even starting |

**Tapsy solves all four — in one AI-native platform.**

<br/>

---

## ✨ Features

### 🤖 AI Course Builder
- Chat with Gemini to build a full course in under 2 minutes
- Upload a PDF or text file — AI uses it as course content
- Gemini auto-generates **module structure**, **card content**, **cover images** (via Unsplash), and a **2-voice AI podcast** episode
- Token metering system tracks AI usage per user with tier limits

### 🃏 5 Interactive Card Types
| Type | Description |
|---|---|
| **Info** | Text + Unsplash cover image |
| **Quiz** | MCQ with explanation — learner must answer to proceed |
| **Poll** | Live vote — results update in real time |
| **Video** | YouTube embed — 10s minimum watch before Next unlocks |
| **Podcast** | 2-voice AI audio (host + guest) — 30s minimum listen |

### ⚡ Adaptive Learning Engine
- Pre-assessment gauges what the learner already knows (5 MCQs)
- Gemini rewrites card content **per individual learner** based on their knowledge gaps
- Known concepts → deeper, more advanced content
- Unknown concepts → original card preserved

### 📊 Per-Card Analytics
- **Reach %** — how many learners actually got to this card
- **Avg time-on-card** — tracked per session
- **Quiz answer distribution** — A/B/C/D breakdown
- **Poll vote breakdown** — live percentages
- **Individual learner view** — filter by email, see pre/post score delta

### 🎮 Full Learner Journey — 10 Phases
```
Email Gate → Resume Prompt → Pre-Assessment → Personalising
→ Card Learning → Module Transition → Simulation
→ Post-Assessment → Certificate → Report
```

### 🏆 Certificate + Learning Report
- Auto-generated certificate if post-score ≥ 70%
- Learning curve report with pre vs post bar chart and score delta

<br/>

---

## 🏗️ Architecture

```
React SPA (Vite + TypeScript)
    │
    ├── Appwrite Cloud
    │     ├── Auth (Email + Anonymous Sessions)
    │     ├── Database (courses, cards, modules, learner_sessions)
    │     ├── Storage (WAV podcast audio, card images)
    │     └── Sites (deployment)
    │
    ├── Google Gemini APIs
    │     ├── gemini-2.5-flash          → chat, cards, simulation, scripts
    │     ├── gemini-3.1-pro-preview    → course blueprint & module structure
    │     ├── gemini-3-flash-preview    → adaptive card rewriting per learner
    │     └── gemini-2.5-flash-preview-tts → podcast audio (Puck + Charon voices)
    │
    └── External
          ├── Unsplash API              → card cover images
          └── PDF.js (CDN)              → PDF text extraction on upload
```

### Podcast Audio Pipeline
```
Gemini Script → TTS (Puck voice) + TTS (Charon voice)
             → PCM16 buffers
             → WAV conversion
             → Merge into single WAV
             → Upload to Appwrite Storage
             → Streamed back to learner
```

### Token Metering (3 Appwrite Collections)
```
app_tiers        → token limits per tier (free / pro / unlimited)
user_app_access  → which tier each user is on
token_usage      → tokens used this month, auto-resets monthly
```

<br/>

---

## 🛠️ Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18, TypeScript 5, Vite 5 |
| **Styling** | Tailwind CSS 3, Framer Motion 11 |
| **Routing** | React Router v6 |
| **Backend / BaaS** | Appwrite Cloud v1.5 |
| **Deployment** | Appwrite Sites |
| **AI — Generation** | Google Gemini 2.5 Flash |
| **AI — Blueprint** | Google Gemini 3.1 Pro Preview |
| **AI — Adaptive** | Google Gemini 3 Flash Preview |
| **AI — Audio** | Google Gemini 2.5 Flash TTS |
| **Images** | Unsplash API |
| **PDF Parsing** | PDF.js v3.11 (CDN) |

<br/>

---

###  Appwrite

 collections in your Appwrite database:

| Collection | Key Fields |
|---|---|
| `courses` | userId, title, topic, audience, shareId, cardCount, adaptiveMode, assessmentQuestions |
| `cards` | courseId, type, order, moduleId, title, body, question, options, videoUrl, audioFileId, imageUrl |
| `modules` | courseId, title, objective, order |
| `learner_sessions` | compositeKey, courseId, learnerEmail, cardActivity, preAssessmentScore, postAssessmentScore, simulationResponses |

For token metering (separate database):

| Collection | Key Fields |
|---|---|
| `app_tiers` | appSlug, tier, tokensLimit |
| `user_app_access` | userId, appSlug, tier, active |
| `token_usage` | userId, appSlug, tier, tokensUsed, tokensLimit, resetAt |

## 📁 Project Structure

```
src/
├── pages/
│   ├── Landing.tsx          # Landing page
│   ├── Auth.tsx             # Login / signup
│   ├── Dashboard.tsx        # Creator dashboard + stats
│   ├── CourseCreator.tsx    # AI chat builder
│   ├── CourseEditor.tsx     # Card editor + analytics
│   ├── LearnerView.tsx      # Full 10-phase learner journey
│   ├── Analytics.tsx        # Course-level analytics
│   └── Settings.tsx
│
├── services/
│   ├── aiService.ts         # Gemini API calls (all 4 models)
│   ├── adaptiveService.ts   # Adaptive card rewriting
│   ├── courseService.ts     # Appwrite DB operations
│   ├── tokenService.ts      # Token metering system
│   └── simulationService.ts # Gemini roleplay simulation
│
└── components/
    ├── Assessment.tsx       # Pre/post MCQ component
    ├── Simulation.tsx       # AI roleplay component
    ├── PodcastCard.tsx      # Audio player component
    ├── CertificateView.tsx  # Certificate generator
    └── EditCardModal.tsx    # Card edit modal
```

<br/>

---

## 🔑 Key Technical Decisions

**Why Appwrite?**
Appwrite gave us Auth, Database, Storage and Deployment (Sites) in one place — no separate backend needed. The anonymous session feature was perfect for learners who don't need accounts.

**Why 4 Gemini models?**
Each task needed different power vs. speed tradeoffs:
- Blueprint needs deep reasoning → `gemini-3.1-pro-preview`
- Card content needs speed + volume → `gemini-2.5-flash`
- Adaptive rewrite is per-learner, latency-sensitive → `gemini-3-flash-preview`
- TTS needs a dedicated audio model → `gemini-2.5-flash-preview-tts`

**Why Unsplash instead of AI image generation?**
Faster, free, and contextually relevant. Searching by card title + topic gives better results than generating abstract illustrations for educational content.

**Composite key for sessions:**
Using `email_courseId` as a composite key prevents session duplication on return visits and enables clean upsert logic without race conditions.

<br/>

---

## 🐛 Challenges & Solutions

**Module ID mismatch after generation**
Gemini returns temp IDs (`m1`, `m2`). Built a post-save ID remapping step that maps blueprint IDs to Appwrite-generated IDs before saving cards.

**Adaptive rewrite losing Appwrite metadata**
Merged AI output with original cards using a `cardId`-keyed map — spreading original fields first so `id`, `courseId`, `moduleId` are always preserved.

**Poll votes not persisting**
Appwrite stores options as a JSON string. Fixed with parse → update index → re-stringify → `updateDocument`, with error rollback.

**Learner sessions duplicating**
Switched to `compositeKey = email_courseId` with `Query.equal()` upsert — update if exists, create only if new.

<br/>



---

