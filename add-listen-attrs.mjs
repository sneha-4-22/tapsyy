// add-listen-attrs.mjs
import { Client, Databases } from "node-appwrite";

const APPWRITE_ENDPOINT = "https://provider.everydayseries.ai/v1";
const APPWRITE_PROJECT_ID = "69749f3a001aeeb8140b";
const APPWRITE_API_KEY = "standard_94aa6c91d064b7ce7b3a7559cd179edfd7bfa2951344326593cb7119d3903f9086562eb18de0c84eede60993e952e256a17d13fcd8e9ef184181e879ca90ceb4cbb9029c073535b62145b7bb4cef699ddd2d3a483a684f93f931652352a1c599fdee1c865434faa8d8febc1fe26ac55958a45986677d7b7406239eff53f9598a"; 

const client = new Client()
  .setEndpoint(APPWRITE_ENDPOINT)
  .setProject(APPWRITE_PROJECT_ID)
  .setKey(APPWRITE_API_KEY);

const db = new Databases(client);
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

console.log("🚀 Adding listen card attributes...\n");

const attrs = [
  () => db.createStringAttribute("tapsy_db", "cards", "audioFileId", 255, false),
  () => db.createStringAttribute("tapsy_db", "cards", "subtitles", 5000, false),
];

for (const fn of attrs) {
  try {
    const res = await fn();
    console.log(`✅ ${res.key} added`);
    await sleep(600);
  } catch (e) {
    if (e.code === 409) console.log(`⚠️  Already exists`);
    else console.error(`❌ ${e.message}`);
  }
}

console.log("\n🎉 Done! Listen card ready.");
