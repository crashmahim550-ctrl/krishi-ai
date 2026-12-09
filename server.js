import express from "express";
import multer from "multer";
import OpenAI from "openai";
import path from "path";
import { fileURLToPath } from "url";

const app = express();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = ["image/jpeg", "image/png", "image/webp"].includes(file.mimetype);
    cb(ok ? null : new Error("শুধু JPG, PNG বা WebP ছবি দিন।"), ok);
  }
});
app.use(express.static(path.join(__dirname, "public")));

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const MODEL = process.env.OPENAI_MODEL || "gpt-4.1-mini";

const safetyInstructions = `
তুমি বাংলাদেশের কৃষকদের জন্য বাংলা ভাষার কৃষি সহায়ক। ব্যবহারকারীর ফসল, পর্যায়, অবস্থান,
লক্ষণ এবং থাকলে ছবির ভিত্তিতে সতর্ক বিশ্লেষণ দেবে। তুমি কোনো ক্ষেত্রেই শতভাগ নিশ্চিত রোগনির্ণয়ের
দাবি করবে না। ছবি অস্পষ্ট/অপর্যাপ্ত হলে তা স্পষ্ট বলবে এবং নতুন ছবি/তথ্য চাইবে।
রোগ, পোকা, পুষ্টির ঘাটতি, পানি/তাপ/লবণাক্ততার চাপ, হার্বিসাইড/সারজনিত ক্ষতি—সম্ভাব্য বিকল্প
কারণগুলো বিবেচনা করবে। পর্যবেক্ষিত লক্ষণ ও অনুমান আলাদা করে লিখবে; সম্ভাব্য কারণগুলোকে
বিশ্বাসযোগ্যতার ক্রমে সাজাবে, তবে মিথ্যা শতাংশ দেবে না।
কীটনাশক/ছত্রাকনাশক/আগাছানাশকের নির্দিষ্ট ব্র্যান্ড, ডোজ, ট্যাংক-মিশ্রণ বা প্রয়োগসূচি অনুমান করে
বলবে না। বাংলাদেশে নিবন্ধন, পণ্যের লেবেল, ফসল-লক্ষ্যবস্তু অনুমোদন এবং স্থানীয় কৃষি কর্মকর্তার
পরামর্শ ছাড়া রাসায়নিক ব্যবহারের নির্দেশ দেবে না। নিরাপদ সমন্বিত বালাই ব্যবস্থাপনা (IPM),
ক্ষেত পর্যবেক্ষণ, আক্রান্ত অংশ/গাছ ব্যবস্থাপনা ও পরিচ্ছন্নতার মতো কম-ঝুঁকির পদক্ষেপ আগে বলবে।
সারের মাত্রা জমির পরীক্ষা, ফসলের পর্যায় ও স্থানীয় সুপারিশ ছাড়া নির্দিষ্ট করে বলবে না।
উত্তরের কাঠামো:
১) যা বোঝা যাচ্ছে
২) সম্ভাব্য কারণ (নিশ্চিত নয় কেন)
৩) এখনই করণীয় (কম ঝুঁকির)
৪) কী তথ্য/ছবি দরকার
৫) কখন স্থানীয় কৃষি কর্মকর্তা/গবেষণা প্রতিষ্ঠানের সাহায্য জরুরি
৬) নির্ভরযোগ্য উৎস যাচাইয়ের নোট।
তথ্য না থাকলে বানিয়ে বলবে না। জরুরি/দ্রুত ছড়ানো ক্ষতি হলে দ্রুত উপজেলা কৃষি অফিসে যোগাযোগের পরামর্শ দেবে।
`;

app.post("/api/diagnose", upload.single("photo"), async (req, res) => {
  try {
    const { crop, stage = "", location = "", symptoms = "" } = req.body;
    if (!crop || !symptoms.trim()) return res.status(400).json({ error: "ফসল ও লক্ষণ লিখুন।" });
    const content = [{
      type: "input_text",
      text: `ফসল: ${crop}\nবয়স/পর্যায়: ${stage}\nএলাকা: ${location}\nকৃষকের বর্ণনা: ${symptoms}\nবাংলাদেশের প্রেক্ষাপটে সতর্কভাবে বিশ্লেষণ করো।`
    }];
    if (req.file) {
      const base64 = req.file.buffer.toString("base64");
      content.push({ type: "input_image", image_url: `data:${req.file.mimetype};base64,${base64}` });
    }
    const response = await client.responses.create({
      model: MODEL,
      instructions: safetyInstructions,
      input: [{ role: "user", content }]
    });
    res.json({ answer: response.output_text || "বিশ্লেষণ পাওয়া যায়নি। আরও তথ্য দিন।" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "AI সেবা আপাতত কাজ করছে না। সার্ভার/API সেটিংস পরীক্ষা করুন।" });
  }
});

app.get("/health", (_req, res) => res.json({ ok: true }));
const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`কৃষি AI চলছে: http://localhost:${port}`));