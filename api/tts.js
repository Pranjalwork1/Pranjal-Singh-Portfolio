// Vercel Serverless Function — ElevenLabs TTS Proxy
// Secret key is read ONLY server-side via process.env.ELEVENLABS_API_KEY.
// Never expose this key in frontend HTML/JS or commit .env.local to GitHub.

const DEFAULT_VOICE_ID = process.env.ELEVENLABS_VOICE_ID || "JBFqnCBsd6RMkjVDRZzb"; // George (warm British guide)
const MODEL_ID = process.env.ELEVENLABS_MODEL_ID || "eleven_flash_v2_5";

// Optional preset -> curated ElevenLabs default voice IDs
const PRESET_VOICES = {
  0: process.env.ELEVENLABS_VOICE_ID || "JBFqnCBsd6RMkjVDRZzb", // British deadpan (George)
  1: "TX3LPaxmHKxFdv7VOQHJ", // Natural guide (Liam)
  2: "IKne3meq5aSn9XLyUdCD", // High energy (Charlie)
  3: "onwK4e9ZLuTAKqWW03F9", // Deep radio (Daniel)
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
  const voiceId = PRESET_VOICES[preset] || DEFAULT_VOICE_ID;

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
