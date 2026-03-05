const API_KEY = "AIzaSyALQTqfTSsNnmSRuKdNFLKtOMgeWz5Fc8w";


const res = await fetch(
  `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-pro-preview:generateContent?key=${API_KEY}`,
  {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: "Say hello in 5 words" }] }],
      generationConfig: { maxOutputTokens: 20 }
    })
  }
);

const data = await res.json();

if (data.error) {
  console.log("\n❌ ERROR:", data.error.message);
  console.log("→ Status:", data.error.status);
  if (data.error.status === "RESOURCE_EXHAUSTED") {
    console.log("✅ Key is VALID but FREE tier — quota khatam");
  } else if (data.error.status === "PERMISSION_DENIED") {
    console.log("🔒 Model access nahi hai — paid plan chahiye");
  }
} else {
  console.log("\n✅ PAID KEY HAI! Model ne jawab diya:");
  console.log("→", data.candidates?.[0]?.content?.parts?.[0]?.text);
  console.log("\n🔥 Gemini 3.1 Pro access confirmed!");
}












// PS C:\Users\Sneha\Downloads\699c161ccf6945322711-source> node a.js

// ✅ 32 models available:

// → gemini-2.5-flash  (Gemini 2.5 Flash)
// → gemini-2.5-pro  (Gemini 2.5 Pro)
// → gemini-2.0-flash  (Gemini 2.0 Flash)
// → gemini-2.0-flash-001  (Gemini 2.0 Flash 001)
// → gemini-2.0-flash-exp-image-generation  (Gemini 2.0 Flash (Image Generation) Experimental)
// → gemini-2.0-flash-lite-001  (Gemini 2.0 Flash-Lite 001)
// → gemini-2.0-flash-lite  (Gemini 2.0 Flash-Lite)
// → gemini-2.5-flash-preview-tts  (Gemini 2.5 Flash Preview TTS)
// → gemini-2.5-pro-preview-tts  (Gemini 2.5 Pro Preview TTS)
// → gemma-3-1b-it  (Gemma 3 1B)
// → gemma-3-4b-it  (Gemma 3 4B)
// → gemma-3-12b-it  (Gemma 3 12B)
// → gemma-3-27b-it  (Gemma 3 27B)
// → gemma-3n-e4b-it  (Gemma 3n E4B)
// → gemma-3n-e2b-it  (Gemma 3n E2B)
// → gemini-flash-latest  (Gemini Flash Latest)
// → gemini-flash-lite-latest  (Gemini Flash-Lite Latest)  
// → gemini-pro-latest  (Gemini Pro Latest)
// → gemini-2.5-flash-lite  (Gemini 2.5 Flash-Lite)        
// → gemini-2.5-flash-image  (Nano Banana)
// → gemini-2.5-flash-lite-preview-09-2025  (Gemini 2.5 Flash-Lite Preview Sep 2025)
// → gemini-3-pro-preview  (Gemini 3 Pro Preview)
// → gemini-3-flash-preview  (Gemini 3 Flash Preview)      
// → gemini-3.1-pro-preview  (Gemini 3.1 Pro Preview)      
// → gemini-3.1-pro-preview-customtools  (Gemini 3.1 Pro Preview Custom Tools)
// → gemini-3.1-flash-lite-preview  (Gemini 3.1 Flash Lite Preview)
// → gemini-3-pro-image-preview  (Nano Banana Pro)
// → nano-banana-pro-preview  (Nano Banana Pro)
// → gemini-3.1-flash-image-preview  (Nano Banana 2)       
// → gemini-robotics-er-1.5-preview  (Gemini Robotics-ER 1.5 Preview)
// → gemini-2.5-computer-use-preview-10-2025  (Gemini 2.5 Computer Use Preview 10-2025)
// → deep-research-pro-preview-12-2025  (Deep Research Pro Preview (Dec-12-2025))
// PS C:\Users\Sneha\Downloads\699c161ccf6945322711-source>
//  node a.js

// ✅ PAID KEY HAI! Model ne jawab diya:
// → undefined

// 🔥 Gemini 3.1 Pro access confirmed!
// PS C:\Users\Sneha\Downloads\699c161ccf6945322711-source>
