<p align="center">
  <img src="assets/voice-aura-icon.png" width="128" alt="Voice Aura icon">
</p>

<h1 align="center">Voice Aura</h1>

<p align="center">
  Voice-over and dubbing studio powered by Google Gemini —
  30 voices, your own API key slots, projects and history.
</p>

Voice Aura is a voice-over/dubbing app by Dwhy Wave. This repository
contains the single-file React TypeScript prototype
([`src/VoiceAura.tsx`](src/VoiceAura.tsx)) that the Android app is built
from: a clean iOS-style interface, one focus per screen, light and dark
themes, and honest status everywhere — nothing in the UI pretends to be
connected when it is not.

## Features

- **30 Gemini voices** — Leda and Orus featured, with character covers,
  emotion, speaking style, pace, and temperature controls.
- **Your own API key slots** — add as many Gemini API key slots as you
  like; generation rotates to the next slot when one hits its daily
  quota (HTTP 429). No key is embedded in the app or this repository,
  and without your own slot, generation is refused.
- **Multi-voice dialogue** — write `Name: line` scripts and Voice Aura
  detects the speakers and assigns voices automatically.
- **Dubbing** — upload audio or video (max 14 MB), get per-segment
  transcription and translation, then re-voice it following the
  original timing.
- **Languages** — Indonesian, English, and Indonesian regional
  languages for speech; 16 UI languages.
- **Projects and history** — saved scripts, settings, generated audio,
  WAV and real MP3 export.
- **Presets** — ready-made voice/emotion/style combinations.

## Architecture

- **Client-only prototype** — one React TypeScript file, no server code
  in this repository. State (key slots, projects, history, settings)
  is stored in `localStorage`.
- **Gemini calls go direct from the client** with the user's own key:
  TTS `gemini-2.5-flash-preview-tts`, transcription
  `gemini-3-flash-preview`.
- **Firebase is the optional sync layer** — `FIREBASE_CONFIG` ships as
  `null`. Fill in your own Firebase project to enable Google sign-in
  and per-user Firestore sync (`users/{uid}/...`, isolated per uid with
  the rules documented in the source). Key slots are never shared
  between users.
- **Android app** — the production app wraps this interface; sign-in
  and account data stay on the device/account, and no owner or shared
  API key ships inside it.

## Run it

```bash
npm create vite@latest voice-aura -- --template react-ts
cd voice-aura
cp /path/to/this/repo/src/VoiceAura.tsx src/App.tsx
npm install
npm run dev
```

Then open the app, go to **Settings → Key Slots**, and paste your own
Gemini API key (create one at
[Google AI Studio](https://aistudio.google.com/apikey)). Generation
uses your key's quota; Google sign-in does not grant Gemini quota.

Optional Firebase sync: `npm i firebase`, create a Firebase project
with Google Authentication and Cloud Firestore, and fill
`FIREBASE_CONFIG` in `src/VoiceAura.tsx` from your Firebase Console.
Never put a Gemini API key in that config.

## Honest status

- This repository is the **prototype source**. Google sign-in,
  per-account sync, and per-user isolation are **not live** in this
  file until you add your own Firebase project — the UI says so
  instead of showing a fake sign-in.
- There is **no server, no shared key, and no owner backdoor** in this
  code: every Gemini call requires the user's own key slot.
- Character covers are CSS/SVG in this file; the Android build uses
  PNG character assets.
- Quota and rate limits follow your own Gemini API key/project.

## Privacy

See [docs/privacy-policy.md](docs/privacy-policy.md). In short: scripts
and audio are sent to Google Gemini only when you press Generate,
Transcribe, or a voice preview, using your own key. Your key is never
shared with other users.

## License

[MIT](LICENSE) © 2026 Dwhy Wave. Voice Aura is not affiliated with
Google; Gemini is a trademark of Google LLC.
