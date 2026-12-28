// Vercel Serverless Function — ElevenLabs TTS Proxy
// Secret key is read ONLY server-side via process.env.ELEVENLABS_API_KEY.
// Never expose this key in frontend HTML/JS or commit .env.local to GitHub.

const DEFAULT_VOICE_ID = process.env.ELEVENLABS_VOICE_ID || "JBFqnCBsd6RMkjVDRZzb"; // George
const MODEL_ID = process.env.ELEVENLABS_MODEL_ID || "eleven_flash_v2_5";

// Allowlisted ElevenLabs premade voice cast for portfolio sections
const VOICE_CAST = {
  george: process.env.ELEVENLABS_VOICE_ID || "JBFqnCBsd6RMkjVDRZzb", // Warm British Storyteller (Buddy & Intro)
  liam: "TX3LPaxmHKxFdv7VOQHJ",     // Crisp Natural Guide (Dynamic Notch & ZipStream)
  charlie: "IKne3meq5aSn9XLyUdCD",  // Upbeat Energetic (ClauseCut & Showcase Dial)
  daniel: "onwK4e9ZLuTAKqWW03F9",   // Deep Authoritative (AI Agents, Hackathons & Skills)
  matilda: "XrExE9yKIg1WjnnlVkGX",  // Warm Clear Narrator (Philosophy & Beam Together)
  jessica: "cgSgspJ2msm6clMCkdW9",  // Playful Expressive (Squiggle)
};

// Manual preset overrides from the navbar menu
const PRESET_VOICES = {
  1: VOICE_CAST.george,
  2: VOICE_CAST.liam,
  3: VOICE_CAST.charlie,
  4: VOICE_CAST.daniel,
};

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ error: "ELEVENLABS_API_KEY not configured" });
  }

  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ error: "Invalid JSON body" });
    }
  }

  const rawText = typeof body?.text === "string" ? body.text.trim() : "";
  if (!rawText) {
    return res.status(400).json({ error: "Missing text" });
  }
  const text = rawText.slice(0, 400);
  const preset = Number.isInteger(body?.preset) ? body.preset : 0;
  const voiceKey = typeof body?.voice === "string" ? body.voice.toLowerCase() : "";

  // Preset 0 = Auto cast (use section's cast voice); Presets 1-4 = manual override
  const voiceId =
    preset > 0 && PRESET_VOICES[preset]
      ? PRESET_VOICES[preset]
      : VOICE_CAST[voiceKey] || DEFAULT_VOICE_ID;

  try {
    const response = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: {
          "xi-api-key": apiKey,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text,
          model_id: MODEL_ID,
          voice_settings: {
            stability: 0.52,
            similarity_boost: 0.78,
            style: 0.25,
            use_speaker_boost: true,
          },
        }),
      }
    );

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      return res.status(response.status).json({
        error: "ElevenLabs request failed",
        detail: errText.slice(0, 300),
      });
    }

    const audioBuffer = Buffer.from(await response.arrayBuffer());
    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=604800");
    return res.status(200).send(audioBuffer);
  } catch (err) {
    return res.status(502).json({ error: "Upstream TTS error" });
  }
};
