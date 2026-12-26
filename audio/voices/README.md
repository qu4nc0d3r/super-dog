# Reference Voices (`audio/voices/`) — Public Repo Hygiene Policy

This repository is **public**. Every file committed under `audio/voices/` is publicly downloadable forever in Git history.

## Strict Rules

1. **CC0 / Public Domain Only:** Only commit voice reference clips licensed under **CC0 1.0** or explicitly placed in the **Public Domain** with documented provenance.
2. **No Private or Unconsented Recordings:** Never commit your own private voice recordings, friends' or family members' voices, copyrighted narration, or third-party speech samples without explicit public-domain/CC0 release.
3. **Prefer Built-In Preset Voices First:**
   - Vietnamese (`lang: "vi"`, `VieNeu-TTS v3 Turbo`): built-in preset voices such as `"Hải Đăng"` require **no files** in this directory.
   - English (`lang: "en"`, `Kokoro-82M`): built-in voice embeddings such as `"af_heart"` require **no files** in this directory.
4. **Clip Format (Only If Voice Cloning Is Needed):**
   - Clean mono WAV, 3–8 seconds of continuous speech without background music, kept small to avoid bloating Git history.
   - Note that `.gitignore` ignores `*.wav` globally by default to prevent accidental commits. Only force-add an approved CC0 clip intentionally (`git add -f audio/voices/<name>.wav`) and list its source URL + CC0 license below.

## Private Narrator Voice (GitHub Secrets, Never Committed)

A cloned narrator voice may be used without committing its sample, only with the speaker's explicit consent.

- The sample is a clean Ogg Opus clip of 3–8 seconds. Its base64 text is stored in the repository secret `VOICE_REF_DONGHUA_B64` (GitHub limit: 48 KB).
- An episode opts in through `meta.json`; `voice` is then only the label shown on the site and release:

  ```json
  "tts": { "enabled": true, "voice": "Giọng kênh Donghua", "speed": 1.0, "refAudio": "audio/voices/private/donghua.ogg" }
  ```

- CI restores the file just before rendering. `audio/voices/private/` is in `.gitignore`. If the secret is missing, the render fails instead of falling back to a preset voice.
- A `voice_override` on a manual run replaces the cloned voice with that preset.
- To stop using the voice, delete the secret and set `refAudio` back to `null`.

## Approved CC0 Clips

*(None yet — episodes currently use built-in preset voices.)*
