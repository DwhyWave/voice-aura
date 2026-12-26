/**
 * Voice Aura - single-file React TypeScript prototype.
 *
 * Honest scope of this file:
 * - Client-only prototype. No API key is embedded; every Gemini call uses
 *   the user's own API key slot entered on the Key Slots screen.
 * - Google sign-in, per-account sync, and per-user data isolation are NOT
 *   live in this file. FIREBASE_CONFIG is null; storage is localStorage.
 *   To go live, add your own Firebase project (Auth + Firestore per uid)
 *   at the marked integration points. There is no server code in this
 *   repository and no shared/owner key path: without your own key slot,
 *   generation is refused.
 * - Character covers are CSS/SVG (initial + per-voice gradient); the V
 *   logo is SVG/CSS, not an external image.
 *
 * Models: TTS gemini-2.5-flash-preview-tts, transcription gemini-3-flash-preview.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";

/* ============================================================ Constants */

const TTS_MODEL = "gemini-2.5-flash-preview-tts";
const TRANSCRIBE_MODEL = "gemini-3-flash-preview";
const APP_VERSION = "1.0.0";
const MAX_UPLOAD_BYTES = 14 * 1024 * 1024;

type Gender = "wanita" | "pria";
interface VoiceDef { name: string; character: string; gender: Gender; featured?: boolean }

/** 30 Google Gemini voices. The name spelling is sent to Gemini exactly. */
const VOICES: VoiceDef[] = [
  { name: "Leda", character: "Muda lembut", gender: "wanita", featured: true },
  { name: "Orus", character: "Tegas berwibawa", gender: "pria", featured: true },
  { name: "Zephyr", character: "Cerah", gender: "wanita" },
  { name: "Puck", character: "Semangat", gender: "pria" },
  { name: "Charon", character: "Informatif", gender: "pria" },
  { name: "Kore", character: "Tegas", gender: "wanita" },
  { name: "Fenrir", character: "Bersemangat", gender: "pria" },
  { name: "Aoede", character: "Santai ringan", gender: "wanita" },
  { name: "Callirrhoe", character: "Santai", gender: "wanita" },
  { name: "Autonoe", character: "Cerah", gender: "wanita" },
  { name: "Enceladus", character: "Lembut", gender: "pria" },
  { name: "Iapetus", character: "Jelas", gender: "pria" },
  { name: "Umbriel", character: "Santai", gender: "pria" },
  { name: "Algieba", character: "Halus", gender: "pria" },
  { name: "Despina", character: "Halus", gender: "wanita" },
  { name: "Erinome", character: "Jelas", gender: "wanita" },
  { name: "Algenib", character: "Serak berat", gender: "pria" },
  { name: "Rasalgethi", character: "Informatif", gender: "pria" },
  { name: "Laomedeia", character: "Semangat", gender: "wanita" },
  { name: "Achernar", character: "Lembut", gender: "wanita" },
  { name: "Alnilam", character: "Tegas", gender: "pria" },
  { name: "Schedar", character: "Stabil", gender: "pria" },
  { name: "Gacrux", character: "Dewasa", gender: "wanita" },
  { name: "Pulcherrima", character: "Lugas", gender: "wanita" },
  { name: "Achird", character: "Ramah", gender: "pria" },
  { name: "Zubenelgenubi", character: "Kasual", gender: "pria" },
  { name: "Vindemiatrix", character: "Lembut", gender: "wanita" },
  { name: "Sadachbia", character: "Hidup", gender: "wanita" },
  { name: "Sadaltager", character: "Berwawasan", gender: "pria" },
  { name: "Sulafat", character: "Hangat", gender: "wanita" },
];

const EMOTIONS = ["Natural", "Senang", "Hangat", "Penasaran", "Bersemangat", "Tenang",
  "Serius", "Tegang", "Misterius", "Sedih", "Lucu", "Berwibawa"];
const STYLES = ["Smile", "Narator Dokumenter", "Pembaca Berita", "Cerita Anak", "Podcast Santai",
  "Tutorial Jelas", "Iklan Semangat", "Misteri Pelan", "Formal Profesional",
  "Percakapan Santai", "Dramatis", "Lembut Menenangkan"];

interface LangDef { id: string; label: string; group: "utama" | "daerah"; directive: string }
const LANGUAGES: LangDef[] = [
  { id: "id-ID", label: "Bahasa Indonesia (id-ID)", group: "utama", directive: "Bahasa Indonesia" },
  { id: "en-US", label: "English (en-US)", group: "utama", directive: "American English" },
  ...["Jawa", "Sunda", "Madura", "Minangkabau", "Melayu", "Betawi", "Aceh", "Batak Toba",
    "Banjar", "Bugis", "Makassar", "Bali"].map((n) => ({
    id: `daerah-${n.toLowerCase().replace(/\s+/g, "-")}`,
    label: `Bahasa ${n}`, group: "daerah" as const, directive: `bahasa daerah ${n} Indonesia`,
  })),
];

interface Preset { name: string; voice: string; emotion: string; style: string; pace: number; temperature: number }
const PRESETS: Preset[] = [
  { name: "Dwhy Wave (Leda)", voice: "Leda", emotion: "Natural", style: "Smile", pace: 1, temperature: 1.25 },
  { name: "Orus Elsewhere (Orus)", voice: "Orus", emotion: "Natural", style: "Smile", pace: 1, temperature: 1.15 },
  { name: "Dokumenter", voice: "Charon", emotion: "Serius", style: "Narator Dokumenter", pace: 0.95, temperature: 1.1 },
  { name: "Ceria", voice: "Puck", emotion: "Bersemangat", style: "Iklan Semangat", pace: 1.1, temperature: 1.25 },
  { name: "Hangat", voice: "Sulafat", emotion: "Hangat", style: "Lembut Menenangkan", pace: 0.95, temperature: 1.2 },
];

const DIALOG_TEMPLATE = [
  "Leda: Halo, selamat datang di Voice Aura.",
  "Orus: Halo juga. Hari ini kita bahas apa?",
  "Leda: Kita bahas cara membuat voice over dua suara.",
  "Orus: Siap, kedengarannya seru.",
].join("\n");

/** UI languages: 16 languages, main UI label dictionary (the rest fall back to Indonesian). */
const UI_LANGUAGES = [
  { id: "id", label: "Bahasa Indonesia" }, { id: "en", label: "English" },
  { id: "ms", label: "Melayu" }, { id: "jv", label: "Jawa" }, { id: "su", label: "Sunda" },
  { id: "es", label: "Español" }, { id: "fr", label: "Français" }, { id: "de", label: "Deutsch" },
  { id: "pt", label: "Português" }, { id: "ja", label: "日本語" }, { id: "ko", label: "한국어" },
  { id: "zh", label: "中文" }, { id: "ar", label: "العربية" }, { id: "hi", label: "हिन्दी" },
  { id: "th", label: "ไทย" }, { id: "vi", label: "Tiếng Việt" },
];
type UiKey = "studio" | "history" | "projects" | "settings" | "generate" | "download" |
  "saveProject" | "voiceSettings" | "preset" | "script" | "back" | "done";
const UI_DICT: Record<string, Partial<Record<UiKey, string>>> = {
  id: { studio: "Studio", history: "Riwayat", projects: "Proyek", settings: "Atur", generate: "Generate Voice", download: "Download", saveProject: "Simpan Proyek", voiceSettings: "Pengaturan Suara", preset: "Preset Cepat", script: "Naskah", back: "Kembali", done: "Selesai" },
  en: { studio: "Studio", history: "History", projects: "Projects", settings: "Settings", generate: "Generate Voice", download: "Download", saveProject: "Save Project", voiceSettings: "Voice Settings", preset: "Quick Preset", script: "Script", back: "Back", done: "Done" },
  ms: { history: "Sejarah", projects: "Projek", settings: "Tetapan", download: "Muat Turun", saveProject: "Simpan Projek", voiceSettings: "Tetapan Suara", script: "Skrip", back: "Kembali", done: "Selesai" },
  jv: { history: "Riwayat", projects: "Proyek", settings: "Atur", script: "Naskah", back: "Bali", done: "Rampung" },
  su: { history: "Riwayat", projects: "Proyék", settings: "Atur", script: "Naskah", back: "Balik", done: "Réngsé" },
  es: { history: "Historial", projects: "Proyectos", settings: "Ajustes", generate: "Generar voz", download: "Descargar", saveProject: "Guardar proyecto", voiceSettings: "Ajustes de voz", preset: "Preset rápido", script: "Guion", back: "Atrás", done: "Listo" },
  fr: { history: "Historique", projects: "Projets", settings: "Réglages", generate: "Générer la voix", download: "Télécharger", saveProject: "Enregistrer", voiceSettings: "Réglages vocaux", preset: "Preset rapide", script: "Texte", back: "Retour", done: "Terminé" },
  de: { history: "Verlauf", projects: "Projekte", settings: "Einstellungen", generate: "Stimme erzeugen", download: "Herunterladen", saveProject: "Projekt speichern", voiceSettings: "Stimmeinstellungen", script: "Skript", back: "Zurück", done: "Fertig" },
  pt: { history: "Histórico", projects: "Projetos", settings: "Configurações", generate: "Gerar voz", download: "Baixar", saveProject: "Salvar projeto", voiceSettings: "Configurações de voz", script: "Roteiro", back: "Voltar", done: "Concluir" },
  ja: { studio: "スタジオ", history: "履歴", projects: "プロジェクト", settings: "設定", generate: "音声を生成", download: "ダウンロード", saveProject: "プロジェクト保存", voiceSettings: "音声設定", preset: "プリセット", script: "台本", back: "戻る", done: "完了" },
  ko: { studio: "스튜디오", history: "기록", projects: "프로젝트", settings: "설정", generate: "음성 생성", download: "다운로드", saveProject: "프로젝트 저장", voiceSettings: "음성 설정", preset: "빠른 프리셋", script: "대본", back: "뒤로", done: "완료" },
  zh: { studio: "工作室", history: "历史", projects: "项目", settings: "设置", generate: "生成语音", download: "下载", saveProject: "保存项目", voiceSettings: "语音设置", preset: "快速预设", script: "脚本", back: "返回", done: "完成" },
  ar: { studio: "الاستوديو", history: "السجل", projects: "المشاريع", settings: "الإعدادات", generate: "إنشاء الصوت", download: "تنزيل", saveProject: "حفظ المشروع", voiceSettings: "إعدادات الصوت", script: "النص", back: "رجوع", done: "تم" },
  hi: { studio: "स्टूडियो", history: "इतिहास", projects: "प्रोजेक्ट", settings: "सेटिंग", generate: "आवाज़ बनाएं", download: "डाउनलोड", saveProject: "प्रोजेक्ट सहेजें", voiceSettings: "आवाज़ सेटिंग", script: "स्क्रिप्ट", back: "वापस", done: "हो गया" },
  th: { studio: "สตูดิโอ", history: "ประวัติ", projects: "โปรเจกต์", settings: "ตั้งค่า", generate: "สร้างเสียง", download: "ดาวน์โหลด", saveProject: "บันทึกโปรเจกต์", voiceSettings: "ตั้งค่าเสียง", script: "บท", back: "กลับ", done: "เสร็จ" },
  vi: { studio: "Studio", history: "Lịch sử", projects: "Dự án", settings: "Cài đặt", generate: "Tạo giọng", download: "Tải xuống", saveProject: "Lưu dự án", voiceSettings: "Cài đặt giọng", script: "Kịch bản", back: "Quay lại", done: "Xong" },
};

/* ============================================================ Data types */

interface KeySlot {
  id: string; label: string; key: string;
  usedToday: number; usageDate: string; exhaustedDate: string;
}
interface VoiceSettings {
  voice: string; emotion: string; style: string; pace: number; temperature: number;
  languageId: string; presetName: string;
}
interface Segment { start: number; end: number; source: string; target: string }
interface HistoryItem {
  id: string; kind: "generate" | "dubbing" | "multi"; title: string; script: string;
  voice: string; settings: VoiceSettings; createdAt: number; durationSec: number;
  sizeBytes: number; format: string; audioDataUrl?: string; segments?: Segment[];
  direction?: string; timingMode?: boolean; speakers?: [string, string];
}
interface Project {
  id: string; name: string; script: string; settings: VoiceSettings;
  mode: "text" | "mp3"; multi: boolean; speakers: [string, string];
  speakerVoices: [string, string]; segments?: Segment[]; updatedAt: number;
}
interface Profile { name: string; photoDataUrl?: string }

/* Integration point: replace this localStorage load/save with Firebase Auth + Firestore per uid.
   The data shapes above are already per-account; key slots must never be shared between users. */
function load<T>(key: string, fallback: T): T {
  try { const raw = localStorage.getItem(`voice-aura:${key}`); return raw ? JSON.parse(raw) as T : fallback; }
  catch { return fallback; }
}
function save(key: string, value: unknown) {
  try { localStorage.setItem(`voice-aura:${key}`, JSON.stringify(value)); } catch { /* full: ignore */ }
}
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const today = () => new Date().toISOString().slice(0, 10);
const fmtTime = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const fmtMB = (b: number) => `${(b / 1024 / 1024).toFixed(2)} MB`;
const maskKey = (k: string) => (k.length > 4 ? `••••${k.slice(-4)}` : "••••");
const langOf = (id: string) => LANGUAGES.find((l) => l.id === id) ?? LANGUAGES[0];
const estimateSec = (text: string, pace: number) =>
  Math.max(1, Math.round(text.trim().split(/\s+/).filter(Boolean).length / (2.6 * pace)));

/* ============================================================ Audio utils */

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64); const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function bytesToBase64(bytes: Uint8Array): string {
  let s = ""; const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk)
    s += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(s);
}
/** 16-bit mono PCM from Gemini -> WAV Blob. */
function pcmToWav(pcm: Uint8Array, sampleRate = 24000): Blob {
  const header = new ArrayBuffer(44); const v = new DataView(header);
  const wstr = (o: number, t: string) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
  wstr(0, "RIFF"); v.setUint32(4, 36 + pcm.length, true); wstr(8, "WAVEfmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); wstr(36, "data");
  v.setUint32(40, pcm.length, true);
  return new Blob([header, pcm.buffer as ArrayBuffer], { type: "audio/wav" });
}
function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej;
    r.readAsDataURL(blob);
  });
}
async function audioDuration(url: string): Promise<number> {
  return new Promise((res) => {
    const a = new Audio(); a.preload = "metadata";
    a.onloadedmetadata = () => res(Number.isFinite(a.duration) ? a.duration : 0);
    a.onerror = () => res(0); a.src = url;
  });
}
function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob); const a = document.createElement("a");
  a.href = url; a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(url), 4000);
}
function srtTime(s: number) {
  const ms = Math.round((s % 1) * 1000);
  return `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(Math.floor(s) % 60).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}
function buildSrt(segments: Segment[], field: "source" | "target") {
  return segments.map((sg, i) =>
    `${i + 1}\n${srtTime(sg.start)} --> ${srtTime(sg.end)}\n${sg[field]}\n`).join("\n");
}
/**
 * Real WAV/PCM -> MP3 via dynamically loaded lamejs.
 * If the CDN is unreachable, throw an honest error (never rename a WAV).
 */
async function pcmToMp3(pcm: Uint8Array, sampleRate = 24000): Promise<Blob> {
  // @ts-ignore - optional external module, not bundled in this single file
  const lame = await import(/* @vite-ignore */ "https://esm.sh/@breezystack/lamejs@1.2.7");
  const Mp3Encoder = lame.Mp3Encoder ?? lame.default?.Mp3Encoder;
  if (!Mp3Encoder) throw new Error("Encoder MP3 tidak tersedia di browser ini.");
  const samples = new Int16Array(pcm.buffer, pcm.byteOffset, Math.floor(pcm.length / 2));
  const enc = new Mp3Encoder(1, sampleRate, 128); const parts: Uint8Array[] = [];
  for (let i = 0; i < samples.length; i += 1152) {
    const buf = enc.encodeBuffer(samples.subarray(i, i + 1152));
    if (buf.length) parts.push(new Uint8Array(buf));
  }
  const end = enc.flush(); if (end.length) parts.push(new Uint8Array(end));
  return new Blob(parts as BlobPart[], { type: "audio/mpeg" });
}

/* ============================================================ Gemini client
   Every call uses the USER's own key slot. Rotation: start from the active
   slot; a slot that hits 429 is marked exhausted for the day, then the next slot is tried. */

class QuotaError extends Error {}

async function geminiCall(
  slots: KeySlot[], activeSlotId: string, model: string, body: unknown,
  onSlotUpdate: (slots: KeySlot[]) => void,
): Promise<any> {
  const filled = slots.filter((s) => s.key.trim());
  if (!filled.length)
    throw new Error("Slot API key belum diisi. Buka Atur > Slot Key, lalu tempel API key Gemini kamu.");
  const start = Math.max(0, filled.findIndex((s) => s.id === activeSlotId));
  const ordered = [...filled.slice(start), ...filled.slice(0, start)]
    .filter((s) => s.exhaustedDate !== today());
  if (!ordered.length)
    throw new Error("Semua slot kena batas kuota hari ini (429). Tambah slot key baru atau tunggu besok.");
  let lastError = "";
  for (const slot of ordered) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(slot.key.trim())}`,
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
    );
    if (res.status === 429) {
      onSlotUpdate(slots.map((s) => s.id === slot.id ? { ...s, exhaustedDate: today() } : s));
      lastError = `Slot "${slot.label}" kena batas kuota (429), pindah ke slot berikutnya.`;
      continue;
    }
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(`Gemini menolak permintaan (${res.status}). ${detail.slice(0, 180)}`);
    }
    onSlotUpdate(slots.map((s) => s.id === slot.id
      ? { ...s, usedToday: s.usageDate === today() ? s.usedToday + 1 : 1, usageDate: today() } : s));
    return res.json();
  }
  throw new QuotaError(lastError || "Semua slot habis kuotanya hari ini.");
}

function directive(settings: VoiceSettings, script: string): string {
  const lang = langOf(settings.languageId);
  return [
    `Bacakan teks berikut dalam ${lang.directive}.`,
    `Emosi: ${settings.emotion}. Gaya suara: ${settings.style}.`,
    `Kecepatan bicara ${settings.pace.toFixed(2)}x dari normal, tempo alami, jangan terburu-buru.`,
    `Jangan membaca instruksi ini, langsung baca teksnya saja:`,
    script,
  ].join("\n");
}

async function generateSpeech(
  slots: KeySlot[], activeSlotId: string, settings: VoiceSettings, script: string,
  multi: { speakers: [string, string]; voices: [string, string] } | null,
  onSlotUpdate: (s: KeySlot[]) => void,
): Promise<{ pcm: Uint8Array; sampleRate: number }> {
  const speechConfig = multi
    ? { multiSpeakerVoiceConfig: { speakerVoiceConfigs: multi.speakers.map((speaker, i) => ({
        speaker, voiceConfig: { prebuiltVoiceConfig: { voiceName: multi.voices[i] } },
      })) } }
    : { voiceConfig: { prebuiltVoiceConfig: { voiceName: settings.voice } } };
  const json = await geminiCall(slots, activeSlotId, TTS_MODEL, {
    contents: [{ parts: [{ text: directive(settings, script) }] }],
    generationConfig: {
      responseModalities: ["AUDIO"], temperature: settings.temperature, speechConfig,
    },
  }, onSlotUpdate);
  const part = json?.candidates?.[0]?.content?.parts?.find((p: any) => p.inlineData?.data);
  if (!part) throw new Error("Gemini tidak mengembalikan audio. Coba lagi atau ganti suara.");
  const rate = /rate=(\d+)/.exec(part.inlineData.mimeType ?? "")?.[1];
  return { pcm: base64ToBytes(part.inlineData.data), sampleRate: rate ? Number(rate) : 24000 };
}

/** Per-segment transcription + translation. Video files are sent as-is
    for transcription (Gemini accepts video), max 14 MB. */
async function transcribeTranslate(
  slots: KeySlot[], activeSlotId: string, file: File,
  source: LangDef, target: LangDef, onSlotUpdate: (s: KeySlot[]) => void,
): Promise<Segment[]> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const prompt = [
    `Transkripsikan audio ini dalam ${source.directive}, lalu terjemahkan tiap segmen ke ${target.directive}.`,
    `Balas HANYA JSON array tanpa markdown: [{"start":0.0,"end":2.5,"source":"...","target":"..."}]`,
    `start/end dalam detik mengikuti ucapan asli. Terjemahan target dibuat padat agar durasinya mirip segmen asli.`,
  ].join("\n");
  const json = await geminiCall(slots, activeSlotId, TRANSCRIBE_MODEL, {
    contents: [{ parts: [
      { text: prompt },
      { inlineData: { mimeType: file.type || "audio/mpeg", data: bytesToBase64(bytes) } },
    ] }],
    generationConfig: { temperature: 0.2 },
  }, onSlotUpdate);
  const text = json?.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? "").join("") ?? "";
  const match = /\[[\s\S]*\]/.exec(text);
  if (!match) throw new Error("Transkrip tidak terbaca. Coba file lain atau ulangi.");
  const parsed = JSON.parse(match[0]) as Segment[];
  return parsed.filter((s) => s.target?.trim())
    .map((s) => ({ start: Number(s.start) || 0, end: Number(s.end) || 0, source: s.source ?? "", target: s.target }));
}

/* ============================================================ Small components */

/** Voice Aura V logo drawn as SVG (not an external image). */
export function LogoV({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-label="Voice Aura">
      <defs>
        <linearGradient id="va-v" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#38bdf8" /><stop offset="1" stopColor="#2563eb" />
        </linearGradient>
      </defs>
      <path d="M6 8 L20 40 L27 24 L20 8 Z" fill="url(#va-v)" />
      <path d="M20 8 L27 24 L34 8 L40 8 L27 40 L20 40 Z" fill="#1d4ed8" opacity="0.85" />
      {[30, 36, 42].map((x, i) => (
        <rect key={x} x={x} y={14 + i * 3} width="3" height={20 - i * 6} rx="1.5" fill="#2dd4bf" />
      ))}
    </svg>
  );
}

/** Voice/result cover: initial + fixed gradient per name. */
function VoiceCover({ name, size = 52 }: { name: string; size?: number }) {
  const hue = [...name].reduce((a, c) => a + c.charCodeAt(0) * 37, 0) % 360;
  return (
    <div className="va-cover" style={{
      width: size, height: size, fontSize: size * 0.42,
      background: `linear-gradient(150deg, hsl(${hue} 85% 72%), hsl(${(hue + 50) % 360} 80% 52%))`,
    }}>{name.slice(0, 1)}</div>
  );
}

function Equalizer({ playing, small = false }: { playing: boolean; small?: boolean }) {
  return (
    <span className={`va-eq ${small ? "va-eq-sm" : ""} ${playing ? "on" : ""}`} aria-hidden>
      {[0, 1, 2, 3].map((i) => <i key={i} style={{ animationDelay: `${i * 0.13}s` }} />)}
    </span>
  );
}

interface PlayerState {
  itemId: string; title: string; subtitle: string; coverName: string;
  playing: boolean; current: number; duration: number; rate: number;
}

/** Latest-result player (Studio) - one source of truth with the floating island. */
function LastPlayer({ player, onToggle, onSeek, onRate, onDownload }: {
  player: PlayerState | null; onToggle: () => void; onSeek: (t: number) => void;
  onRate: () => void; onDownload: () => void;
}) {
  if (!player) return (
    <section className="va-card va-player-empty">
      <VoiceCover name="Voice Aura" />
      <div><strong>Belum ada hasil</strong><p>Generate suara pertamamu, hasilnya tampil di sini.</p></div>
    </section>
  );
  const pct = player.duration ? (player.current / player.duration) * 100 : 0;
  return (
    <section className="va-card">
      <div className="va-row va-between">
        <span className="va-muted">{player.playing ? "Sedang diputar" : "Hasil terakhir"}</span>
        <span className="va-row">
          <button className="va-chip" onClick={onRate}>{player.rate.toFixed(2).replace(/0$/, "")}x ›</button>
          <button className="va-iconbtn" onClick={onDownload} aria-label="Download">⬇</button>
        </span>
      </div>
      <div className="va-row" style={{ marginTop: 8 }}>
        <VoiceCover name={player.coverName} />
        <div style={{ minWidth: 0 }}>
          <strong>{player.title}</strong>
          <p className="va-ellipsis va-muted">{player.subtitle}</p>
        </div>
        <Equalizer playing={player.playing} />
      </div>
      <div className="va-row" style={{ marginTop: 10 }}>
        <button className="va-play" onClick={onToggle} aria-label={player.playing ? "Jeda" : "Putar"}>
          {player.playing ? "❚❚" : "▶"}
        </button>
        <span className="va-time">{fmtTime(player.current)}</span>
        <input className="va-scrub" type="range" min={0} max={player.duration || 0} step={0.1}
          value={player.current} onChange={(e) => onSeek(Number(e.target.value))}
          style={{ background: `linear-gradient(90deg,#0a84ff ${pct}%,var(--va-track) ${pct}%)` }} />
        <span className="va-time">{fmtTime(player.duration)}</span>
      </div>
    </section>
  );
}

/* ============================================================ CSS
   iOS-style grouped background, rounded cards, one blue accent. Glass only
   on the tab bar, action bar, and floating island. Light theme by default, layered grey dark theme. */
const CSS = `
.va-root{--va-bg:#f2f2f7;--va-card:#fff;--va-text:#111;--va-muted:#8a8a93;--va-line:rgba(60,60,67,.12);
--va-blue:#0a84ff;--va-green:#30d158;--va-track:rgba(120,120,128,.25);--va-glass:rgba(255,255,255,.72);
font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",Roboto,sans-serif;color:var(--va-text);
background:var(--va-bg);height:100dvh;display:flex;flex-direction:column;overflow:hidden}
.va-root.dark{--va-bg:#1c1c22;--va-card:#2a2a33;--va-text:#f5f5f7;--va-muted:#a1a1ab;
--va-line:rgba(255,255,255,.1);--va-track:rgba(255,255,255,.22);--va-glass:rgba(42,42,51,.72)}
.va-root *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
.va-root button{font:inherit;color:inherit;background:none;border:0;cursor:pointer}
.va-main{flex:1;min-height:0;display:flex;flex-direction:column;padding:8px 16px 10px;gap:10px}
.va-main.scroll{overflow-y:auto}
.va-title{font-size:30px;font-weight:800;letter-spacing:-.5px;margin:2px 0}
.va-card{background:var(--va-card);border-radius:20px;padding:14px;box-shadow:0 1px 3px rgba(0,0,0,.05)}
.va-row{display:flex;align-items:center;gap:10px}.va-between{justify-content:space-between}
.va-muted{color:var(--va-muted);font-size:13px;margin:2px 0}
.va-ellipsis{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.va-cover{border-radius:14px;display:grid;place-items:center;color:#fff;font-weight:800;flex:none}
.va-chip{background:var(--va-track);border-radius:999px;padding:5px 10px;font-size:13px;font-weight:600}
.va-iconbtn{font-size:18px;color:var(--va-blue);padding:6px}
.va-play{width:46px;height:46px;border-radius:50%;background:var(--va-blue);color:#fff;font-size:17px;flex:none;
display:grid;place-items:center;box-shadow:0 4px 14px rgba(10,132,255,.35)}
.va-time{font-size:12px;color:var(--va-muted);font-variant-numeric:tabular-nums}
.va-scrub{flex:1;appearance:none;height:5px;border-radius:99px;outline:none}
.va-scrub::-webkit-slider-thumb{appearance:none;width:15px;height:15px;border-radius:50%;background:#fff;
box-shadow:0 1px 4px rgba(0,0,0,.3)}
.va-eq{display:inline-flex;gap:2.5px;align-items:flex-end;height:16px;margin-left:auto}
.va-eq i{width:3px;height:5px;border-radius:2px;background:linear-gradient(#2dd4bf,#30d158)}
.va-eq.on i{animation:va-eq .7s ease-in-out infinite alternate}
.va-eq-sm{height:12px;margin:0}
@keyframes va-eq{from{height:4px}to{height:15px}}
.va-header{position:relative;display:grid;place-items:center;padding:10px 16px 2px}
.va-island{background:#000;color:#fff;border-radius:999px;height:38px;padding:0 16px;display:flex;
align-items:center;gap:8px;font-weight:700;font-size:14px;transition:all .35s cubic-bezier(.3,1.2,.4,1);
box-shadow:0 6px 20px rgba(0,0,0,.25);max-width:92vw}
.va-island .va-progress{width:74px;height:4px;border-radius:99px;background:rgba(255,255,255,.25);overflow:hidden}
.va-island .va-progress i{display:block;height:100%;background:var(--va-green);border-radius:99px;transition:width .3s}
.va-avatar{position:absolute;right:16px;top:8px;width:38px;height:38px;border-radius:50%;overflow:hidden;
background:linear-gradient(150deg,#38bdf8,#2563eb);color:#fff;font-weight:800;display:grid;place-items:center}
.va-avatar img{width:100%;height:100%;object-fit:cover}
.va-popupwrap{position:fixed;inset:0;z-index:60;background:rgba(0,0,0,.18);backdrop-filter:blur(6px)}
.va-popup{margin:12px auto 0;width:min(430px,calc(100vw - 24px));background:#000;color:#fff;
border-radius:34px;padding:20px;box-shadow:0 24px 60px rgba(0,0,0,.45);animation:va-pop .35s cubic-bezier(.3,1.25,.4,1)}
@keyframes va-pop{from{transform:scale(.72) translateY(-16px);opacity:.4}to{transform:none;opacity:1}}
.va-popup .va-scrub{background:rgba(255,255,255,.3)}
.va-popup-controls{display:flex;align-items:center;justify-content:center;gap:34px;margin-top:14px;font-size:24px}
.va-popup-controls .big{width:62px;height:62px;border-radius:50%;background:#fff;color:#000;display:grid;place-items:center;font-size:22px}
.va-seg{display:flex;background:var(--va-track);border-radius:999px;padding:3px}
.va-seg button{flex:1;padding:7px 14px;border-radius:999px;font-weight:600;font-size:14px;color:var(--va-muted)}
.va-seg button.on{background:var(--va-blue);color:#fff;box-shadow:0 2px 8px rgba(10,132,255,.35)}
.va-seg.plain button.on{background:var(--va-card);color:var(--va-text)}
.va-script{flex:1;min-height:0;display:flex;flex-direction:column;text-align:left;width:100%}
.va-script p{margin:8px 0;font-size:16px;line-height:1.45;display:-webkit-box;-webkit-line-clamp:5;
-webkit-box-orient:vertical;overflow:hidden}
.va-two{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.va-bigbtn{background:var(--va-card);border-radius:18px;padding:12px;text-align:left;box-shadow:0 1px 3px rgba(0,0,0,.05)}
.va-bigbtn .t{display:flex;align-items:center;gap:8px;font-weight:700;font-size:15px}
.va-bigbtn .s{color:var(--va-muted);font-size:12.5px;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.va-actionbar{display:grid;grid-template-columns:1.25fr 1fr 1.1fr;gap:8px;padding:8px;border-radius:24px;
background:var(--va-glass);backdrop-filter:blur(18px) saturate(1.5);box-shadow:0 8px 28px rgba(0,0,0,.12)}
.va-actionbar button{padding:11px 6px;border-radius:16px;font-weight:700;font-size:13.5px;color:var(--va-blue);
display:flex;align-items:center;justify-content:center;gap:6px;white-space:nowrap}
.va-actionbar button.primary{background:var(--va-blue);color:#fff}
.va-actionbar button:disabled{opacity:.45}
.va-tabbar{margin:0 14px calc(10px + env(safe-area-inset-bottom));display:grid;grid-template-columns:repeat(4,1fr);
padding:7px;border-radius:999px;background:var(--va-glass);backdrop-filter:blur(20px) saturate(1.6);
box-shadow:0 10px 30px rgba(0,0,0,.14)}
.va-tabbar button{display:flex;flex-direction:column;align-items:center;gap:2px;padding:7px 0;border-radius:999px;
font-size:11.5px;font-weight:600;color:var(--va-muted)}
.va-tabbar button.on{color:var(--va-blue);background:rgba(10,132,255,.13)}
.va-tabbar .ic{font-size:19px;line-height:1}
.va-list{background:var(--va-card);border-radius:20px;overflow:hidden}
.va-item{display:flex;align-items:center;gap:12px;width:100%;text-align:left;padding:13px 14px;
border-bottom:1px solid var(--va-line);font-size:15px}
.va-item:last-child{border-bottom:0}.va-item .grow{flex:1;min-width:0}
.va-item .chev{color:var(--va-muted)}
.va-squircle{width:32px;height:32px;border-radius:9px;display:grid;place-items:center;color:#fff;font-size:16px;flex:none}
.va-input{width:100%;padding:12px 14px;border-radius:14px;border:1px solid var(--va-line);
background:var(--va-bg);color:var(--va-text);font:inherit}
.va-primary{width:100%;padding:14px;border-radius:16px;background:var(--va-blue);color:#fff;font-weight:700}
.va-ghost{width:100%;padding:13px;border-radius:16px;background:var(--va-card);font-weight:700;color:var(--va-blue)}
.va-danger{color:#ff453a}.va-badge{font-size:11px;font-weight:700;padding:3px 8px;border-radius:99px;
background:rgba(48,209,88,.16);color:#1d9e4b}.va-badge.warn{background:rgba(255,69,58,.14);color:#e0332b}
.va-toggle{width:52px;height:32px;border-radius:99px;background:var(--va-track);position:relative;flex:none;transition:.25s}
.va-toggle i{position:absolute;top:3px;left:3px;width:26px;height:26px;border-radius:50%;background:#fff;
box-shadow:0 2px 6px rgba(0,0,0,.25);transition:.25s}
.va-toggle.on{background:var(--va-green)}.va-toggle.on i{left:23px}
.va-slider{width:100%;accent-color:var(--va-blue)}
.va-toast{position:fixed;left:50%;bottom:104px;transform:translateX(-50%);z-index:80;background:#111;color:#fff;
padding:11px 16px;border-radius:999px;font-size:13.5px;font-weight:600;box-shadow:0 10px 30px rgba(0,0,0,.3);
max-width:90vw;text-align:center}
.va-splash{position:fixed;inset:0;z-index:100;display:grid;place-items:center;background:var(--va-bg)}
.va-splash .tile{width:118px;height:118px;border-radius:30px;display:grid;place-items:center;
background:var(--va-glass);backdrop-filter:blur(18px);box-shadow:0 18px 44px rgba(37,99,235,.22);
animation:va-splash-in .8s cubic-bezier(.3,1.3,.4,1)}
@keyframes va-splash-in{from{transform:scale(.7);opacity:0}to{transform:none;opacity:1}}
.va-editor{position:fixed;inset:0;z-index:70;background:var(--va-bg);display:flex;flex-direction:column;
padding:16px;gap:12px;animation:va-up .3s ease}
@keyframes va-up{from{transform:translateY(4%);opacity:.5}to{transform:none;opacity:1}}
.va-editor textarea{flex:1;resize:none;border:0;outline:none;background:var(--va-card);border-radius:20px;
padding:16px;font:inherit;font-size:17px;line-height:1.55;color:var(--va-text)}
.va-segments{flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:8px}
.va-segcard{background:var(--va-card);border-radius:16px;padding:11px 13px}
.va-segcard textarea{width:100%;border:0;outline:none;resize:none;background:none;font:inherit;color:var(--va-text)}
@media (min-width:820px){.va-main{max-width:760px;width:100%;margin:0 auto}.va-tabbar{max-width:560px;margin-left:auto;margin-right:auto;width:calc(100% - 28px)}}
`;

/* ============================================================ Firebase (optional)
   Google sign-in + per-account sync use Firebase.
   To enable in your own build:
   1. Create a Firebase project, enable Authentication > Google and Cloud Firestore.
   2. Fill FIREBASE_CONFIG below from the Firebase Console (the Firebase web
      apiKey is a client identifier and is safe with Firestore Rules; never
      put a Gemini API key here).
   3. npm i firebase, then enable initFirebase() (dynamic import below).
   4. Per-user Firestore layout (isolated per uid):
        users/{uid}                      -> profile { name, email, photoURL }
        users/{uid}/private/keySlots     -> { slots: [...], activeSlotId, quotaPerSlot }
        users/{uid}/projects/{projectId} -> Project
        users/{uid}/history/{historyId}  -> HistoryItem (large audio in Firebase Storage)
        users/{uid}/settings/app         -> { theme, uiLanguage, voiceSettings, draft }
   5. Required Firestore Rules: match /users/{uid}/{document=**} {
        allow read, write: if request.auth != null && request.auth.uid == uid; }
   6. On sign-in: onAuthStateChanged -> load the uid documents -> replace local
      state; every state change is written back to Firestore.
   While FIREBASE_CONFIG is empty the prototype runs locally (localStorage)
   and no fake Google sign-in button is shown. */
const FIREBASE_CONFIG: Record<string, string> | null = null; // fill from your Firebase Console

async function initFirebase() {
  if (!FIREBASE_CONFIG) return null;
  // @ts-ignore - firebase package installed by the host app (npm i firebase)
  const { initializeApp } = await import("firebase/app");
  // @ts-ignore
  const { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged } = await import("firebase/auth");
  // @ts-ignore
  const { getFirestore, doc, getDoc, setDoc, collection, getDocs } = await import("firebase/firestore");
  const app = initializeApp(FIREBASE_CONFIG);
  return {
    auth: getAuth(app), db: getFirestore(app), GoogleAuthProvider, signInWithPopup,
    onAuthStateChanged, doc, getDoc, setDoc, collection, getDocs,
  };
}

/* ============================================================ App */

type Tab = "studio" | "history" | "projects" | "settings";
type View = "main" | "voiceSettings" | "voices" | "emotions" | "styles" | "languages" |
  "presets" | "slotKey" | "profile" | "profileSettings" | "uiLanguage" | "theme" |
  "about" | "privacy" | "help" | "quality" | "notifications" | "slotGuide" | "slotBackup";

const DEFAULT_SETTINGS: VoiceSettings = {
  voice: "Leda", emotion: "Natural", style: "Smile", pace: 1, temperature: 1.25,
  languageId: "id-ID", presetName: "Dwhy Wave (Leda)",
};

export default function App() {
  const [splash, setSplash] = useState(true);
  const [tab, setTab] = useState<Tab>("studio");
  const [view, setView] = useState<View>("main");
  const [mode, setMode] = useState<"text" | "mp3">("text");
  const [script, setScript] = useState(() => load("draft", ""));
  const [editorOpen, setEditorOpen] = useState(false);
  const [settings, setSettings] = useState<VoiceSettings>(() => load("settings", DEFAULT_SETTINGS));
  const [multi, setMulti] = useState(() => load("multi", false));
  const [speakers, setSpeakers] = useState<[string, string]>(() => load("speakers", ["Leda", "Orus"]));
  const [speakerVoices, setSpeakerVoices] = useState<[string, string]>(() => load("speakerVoices", ["Leda", "Orus"]));
  const [slots, setSlots] = useState<KeySlot[]>(() => load("slots", [
    { id: uid(), label: "Akun 1", key: "", usedToday: 0, usageDate: today(), exhaustedDate: "" },
  ]));
  const [activeSlotId, setActiveSlotId] = useState(() => load("activeSlotId", ""));
  const [quotaPerSlot, setQuotaPerSlot] = useState(() => load("quotaPerSlot", 10));
  const [slotsSavedAt, setSlotsSavedAt] = useState("");
  const [history, setHistory] = useState<HistoryItem[]>(() => load("history", []));
  const [projects, setProjects] = useState<Project[]>(() => load("projects", []));
  const [profile, setProfile] = useState<Profile>(() => load("profile", { name: "Voice Aura User" }));
  const [theme, setTheme] = useState<"sistem" | "terang" | "gelap">(() => load("theme", "terang"));
  const [uiLang, setUiLang] = useState(() => load("uiLang", "id"));
  const [busy, setBusy] = useState("");            // label kegiatan Dynamic Island
  const [busyPct, setBusyPct] = useState(0);
  const [toast, setToast] = useState("");
  const [islandOpen, setIslandOpen] = useState(false);
  const [player, setPlayer] = useState<PlayerState | null>(null);
  const [previewCache, setPreviewCache] = useState<Record<string, string>>(() => load("previews", {}));
  // Dubbing
  const [dubFile, setDubFile] = useState<File | null>(null);
  const [dubSegments, setDubSegments] = useState<Segment[]>([]);
  const [sourceLang, setSourceLang] = useState("en-US");
  const [targetLang, setTargetLang] = useState("id-ID");
  const [timingMode, setTimingMode] = useState(true);
  const [voiceSearch, setVoiceSearch] = useState("");
  const [voiceFilter, setVoiceFilter] = useState<"semua" | Gender>("semua");
  const [pickingSpeaker, setPickingSpeaker] = useState<0 | 1 | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const toastTimer = useRef<number>(0);

  const t = (k: UiKey) => UI_DICT[uiLang]?.[k] ?? UI_DICT.id[k] ?? k;
  const dark = theme === "gelap" ||
    (theme === "sistem" && typeof matchMedia !== "undefined" && matchMedia("(prefers-color-scheme: dark)").matches);
  const filledSlots = slots.filter((s) => s.key.trim());
  const quotaTotal = filledSlots.length * quotaPerSlot;
  const quotaUsed = filledSlots.reduce((a, s) => a + (s.usageDate === today() ? s.usedToday : 0), 0);
  const quotaLeft = Math.max(0, quotaTotal - quotaUsed);
  const todayItems = history.filter((h) => new Date(h.createdAt).toISOString().slice(0, 10) === today());
  const lastItem = history[0];

  useEffect(() => { const id = setTimeout(() => setSplash(false), 3000); return () => clearTimeout(id); }, []);
  useEffect(() => { save("draft", script); }, [script]);
  useEffect(() => { save("settings", settings); }, [settings]);
  useEffect(() => { save("multi", multi); save("speakers", speakers); save("speakerVoices", speakerVoices); },
    [multi, speakers, speakerVoices]);
  useEffect(() => { save("history", history.slice(0, 60)); }, [history]);
  useEffect(() => { save("projects", projects); }, [projects]);
  useEffect(() => { save("profile", profile); }, [profile]);
  useEffect(() => { save("theme", theme); save("uiLang", uiLang); save("quotaPerSlot", quotaPerSlot); },
    [theme, uiLang, quotaPerSlot]);
  useEffect(() => { // autosave slot + indikator Tersimpan
    save("slots", slots); save("activeSlotId", activeSlotId);
    setSlotsSavedAt(new Date().toLocaleTimeString("id-ID"));
  }, [slots, activeSlotId]);
  useEffect(() => { // hasil terakhir jadi player awal
    if (!player && lastItem?.audioDataUrl) setPlayer({
      itemId: lastItem.id, title: lastItem.voice, subtitle: lastItem.script,
      coverName: lastItem.voice, playing: false, current: 0,
      duration: lastItem.durationSec, rate: 1,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastItem?.id]);

  function showToast(msg: string) {
    setToast(msg); clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 3400);
  }

  /* ---------- playback single source of truth (island/popup/player/history in sync) */
  function playItem(item: HistoryItem) {
    if (!item.audioDataUrl) { showToast("Audio hasil ini tidak tersimpan di perangkat."); return; }
    const audio = audioRef.current ?? new Audio();
    audioRef.current = audio;
    if (player?.itemId === item.id && audio.src) { togglePlay(); return; }
    audio.src = item.audioDataUrl; audio.playbackRate = player?.rate ?? 1;
    setPlayer({ itemId: item.id, title: item.voice, subtitle: item.script, coverName: item.voice,
      playing: true, current: 0, duration: item.durationSec, rate: audio.playbackRate });
    wireAudio(audio); audio.play().catch(() => showToast("Audio gagal diputar."));
  }
  function wireAudio(audio: HTMLAudioElement) {
    audio.ontimeupdate = () => setPlayer((p) => p && { ...p, current: audio.currentTime, duration: audio.duration || p.duration });
    audio.onplay = () => setPlayer((p) => p && { ...p, playing: true });
    audio.onpause = () => setPlayer((p) => p && { ...p, playing: false });
    audio.onended = () => setPlayer((p) => p && { ...p, playing: false, current: 0 });
  }
  function togglePlay() {
    const audio = audioRef.current;
    if (!audio || !player) { if (lastItem) playItem(lastItem); return; }
    if (audio.paused) audio.play().catch(() => {}); else audio.pause();
  }
  function seek(to: number) {
    const audio = audioRef.current; if (!audio) return;
    audio.currentTime = Math.max(0, Math.min(to, audio.duration || to));
    setPlayer((p) => p && { ...p, current: audio.currentTime });
  }
  function cycleRate() {
    const rates = [0.75, 1, 1.25, 1.5, 2];
    const next = rates[(rates.indexOf(player?.rate ?? 1) + 1) % rates.length];
    if (audioRef.current) audioRef.current.playbackRate = next;
    setPlayer((p) => p && { ...p, rate: next });
  }

  /* ---------- auto-detect dialogue -> Multi Voice */
  function onScriptChange(value: string) {
    setScript(value);
    if (multi) return;
    const lines = value.split("\n").map((l) => l.trim()).filter(Boolean);
    const names = lines.map((l) => /^([^:]{1,30}):/.exec(l)?.[1]?.trim()).filter(Boolean) as string[];
    const known = names.filter((n) => speakers.includes(n) || VOICES.some((v) => v.name === n));
    if (lines.length >= 2 && known.length >= 2 && new Set(known).size >= 2) {
      const [a, b] = [...new Set(known)];
      setSpeakers([a, b]);
      setSpeakerVoices([
        VOICES.find((v) => v.name === a)?.name ?? speakerVoices[0],
        VOICES.find((v) => v.name === b)?.name ?? speakerVoices[1],
      ]);
      setMulti(true);
      showToast(`Format dialog ${a} + ${b} terdeteksi — mode Multi Suara aktif`);
    }
  }

  function validateDialog(): string | null {
    const lines = script.split("\n").map((l) => l.trim()).filter(Boolean);
    for (let i = 0; i < lines.length; i++) {
      const name = /^([^:]{1,30}):/.exec(lines[i])?.[1]?.trim();
      if (!name || !speakers.includes(name))
        return `Baris ${i + 1} belum diawali nama pembicara (${speakers[0]}: atau ${speakers[1]}:).`;
    }
    return null;
  }

  async function finishResult(item: Omit<HistoryItem, "id" | "createdAt">, blob: Blob) {
    const dataUrl = blob.size < 2_500_000 ? await blobToDataUrl(blob) : undefined;
    const full: HistoryItem = { ...item, id: uid(), createdAt: Date.now(), audioDataUrl: dataUrl };
    setHistory((h) => [full, ...h]);
    showToast(`Selesai · ${fmtMB(blob.size)} · ${fmtTime(item.durationSec)}`);
    if (dataUrl) setTimeout(() => playItem(full), 50);
    return full;
  }

  async function onGenerate() {
    if (!script.trim()) { showToast("Naskah masih kosong."); return; }
    if (multi) { const err = validateDialog(); if (err) { showToast(err); return; } }
    setBusy("Generate"); setBusyPct(18);
    try {
      const { pcm, sampleRate } = await generateSpeech(
        slots, activeSlotId, settings, script,
        multi ? { speakers, voices: speakerVoices } : null, setSlots);
      setBusyPct(82);
      const wav = pcmToWav(pcm, sampleRate);
      const durationSec = pcm.length / 2 / sampleRate;
      await finishResult({
        kind: multi ? "multi" : "generate", title: multi ? speakers.join(" + ") : settings.voice,
        script, voice: multi ? speakers.join(" + ") : settings.voice, settings,
        durationSec, sizeBytes: wav.size, format: "WAV",
        speakers: multi ? speakers : undefined,
      }, wav);
    } catch (e) { showToast(e instanceof Error ? e.message : "Generate gagal."); }
    finally { setBusy(""); setBusyPct(0); }
  }

  async function previewVoice(voice: string) {
    const cacheKey = `${voice}|${settings.languageId}`;
    const cached = previewCache[cacheKey];
    if (cached) {
      const audio = audioRef.current ?? new Audio(); audioRef.current = audio;
      audio.src = cached;
      setPlayer({ itemId: `preview-${voice}`, title: voice, subtitle: "Contoh suara",
        coverName: voice, playing: true, current: 0, duration: 0, rate: 1 });
      wireAudio(audio); audio.play().catch(() => {});
      return;
    }
    setBusy("Contoh suara"); setBusyPct(30);
    try {
      const sample = settings.languageId === "en-US"
        ? `Hi, I am ${voice}. This is my voice.` : `Halo, saya ${voice}. Ini contoh suara saya.`;
      const { pcm, sampleRate } = await generateSpeech(slots, activeSlotId,
        { ...settings, voice, emotion: "Natural", style: "Smile", pace: 1 }, sample, null, setSlots);
      const dataUrl = await blobToDataUrl(pcmToWav(pcm, sampleRate));
      const next = { ...previewCache, [cacheKey]: dataUrl };
      setPreviewCache(next); save("previews", next);
      showToast("Contoh suara dibuat (memakai 1 generate), berikutnya dari cache.");
      const audio = audioRef.current ?? new Audio(); audioRef.current = audio;
      audio.src = dataUrl;
      setPlayer({ itemId: `preview-${voice}`, title: voice, subtitle: "Contoh suara",
        coverName: voice, playing: true, current: 0, duration: 0, rate: 1 });
      wireAudio(audio); audio.play().catch(() => {});
    } catch (e) { showToast(e instanceof Error ? e.message : "Contoh suara gagal."); }
    finally { setBusy(""); setBusyPct(0); }
  }

  /* ---------- dubbing */
  async function onDubFile(file: File) {
    if (file.size > MAX_UPLOAD_BYTES) { showToast("File lebih dari 14 MB. Kompres atau potong dulu."); return; }
    setDubFile(file); setDubSegments([]);
    setBusy("Transkrip"); setBusyPct(25);
    try {
      const segs = await transcribeTranslate(slots, activeSlotId, file,
        langOf(sourceLang), langOf(targetLang), setSlots);
      setDubSegments(segs);
      showToast(`${segs.length} segmen siap. Periksa teksnya, lalu Generate MP3.`);
    } catch (e) { showToast(e instanceof Error ? e.message : "Transkrip gagal."); }
    finally { setBusy(""); setBusyPct(0); }
  }

  const segStatus = (sg: Segment) => {
    const target = Math.max(0.1, sg.end - sg.start);
    const est = estimateSec(sg.target, settings.pace);
    if (est > target * 1.15) return { label: "Kepanjangan", cls: "warn", est, target };
    if (est < target * 0.7) return { label: "Kependekan", cls: "", est, target };
    return { label: "Pas", cls: "", est, target };
  };

  async function onDubGenerate() {
    if (!dubSegments.length) { showToast("Upload audio/video dulu, tunggu segmennya muncul."); return; }
    setBusy("Dubbing"); setBusyPct(20);
    try {
      const dubSettings = { ...settings, languageId: targetLang };
      const fullText = dubSegments.map((s) => s.target).join("\n");
      const { pcm, sampleRate } = await generateSpeech(
        slots, activeSlotId, dubSettings, fullText, null, setSlots);
      setBusyPct(70);
      // Original timing: audio is placed to follow the source duration as closely as possible.
      // Gentle tempo correction (max +/-8%) via playbackRate on export when needed;
      // the prototype stores the result as-is and reports original vs result duration.
      const wav = pcmToWav(pcm, sampleRate);
      let blob: Blob = wav; let format = "WAV";
      try { blob = await pcmToMp3(pcm, sampleRate); format = "MP3"; }
      catch { showToast("Encoder MP3 tidak terjangkau, hasil disimpan sebagai WAV."); }
      const durationSec = pcm.length / 2 / sampleRate;
      await finishResult({
        kind: "dubbing", title: settings.voice, script: fullText, voice: settings.voice,
        settings: dubSettings, durationSec, sizeBytes: blob.size, format,
        segments: dubSegments, direction: `${langOf(sourceLang).label} → ${langOf(targetLang).label}`,
        timingMode,
      }, blob);
    } catch (e) { showToast(e instanceof Error ? e.message : "Dubbing gagal."); }
    finally { setBusy(""); setBusyPct(0); }
  }

  function saveProject() {
    const name = prompt("Nama proyek", script.slice(0, 32) || "Proyek Voice Aura");
    if (!name) return;
    setProjects((p) => [{
      id: uid(), name, script, settings, mode, multi, speakers, speakerVoices,
      segments: dubSegments, updatedAt: Date.now(),
    }, ...p]);
    showToast("Proyek tersimpan.");
  }

  function openHistory(item: HistoryItem) {
    setSettings(item.settings); setScript(item.script);
    if (item.kind === "dubbing") { setMode("mp3"); setDubSegments(item.segments ?? []); }
    else { setMode("text"); setMulti(item.kind === "multi"); if (item.speakers) setSpeakers(item.speakers); }
    setTab("studio"); setView("main");
    showToast("Dimuat ke editor, siap generate ulang.");
  }
  function openProject(p: Project) {
    setScript(p.script); setSettings(p.settings); setMode(p.mode); setMulti(p.multi);
    setSpeakers(p.speakers); setSpeakerVoices(p.speakerVoices); setDubSegments(p.segments ?? []);
    setTab("studio"); setView("main");
  }

  /* ---------- UI pieces ---------- */
  const initials = profile.name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "VA";
  const words = script.trim() ? script.trim().split(/\s+/).length : 0;

  function Island() {
    return (
      <header className="va-header">
        <button className="va-island" onClick={() => setIslandOpen(true)} aria-label="Dynamic Island">
          {busy ? (<><span>{busy}</span>
            <span className="va-progress"><i style={{ width: `${busyPct}%` }} /></span></>)
            : player?.playing ? (<><Equalizer playing small /><span>{player.title}</span><span>❚❚</span></>)
            : player ? (<><Equalizer playing={false} small /><span>{player.title}</span><span>▶</span></>)
            : (<><LogoV size={22} /><span>Voice Aura</span></>)}
        </button>
        <button className="va-avatar" onClick={() => setView("profile")} aria-label="Profil">
          {profile.photoDataUrl ? <img src={profile.photoDataUrl} alt="" /> : initials}
        </button>
      </header>
    );
  }

  function IslandPopup() {
    if (!islandOpen) return null;
    return (
      <div className="va-popupwrap" onClick={() => setIslandOpen(false)}>
        <div className="va-popup" onClick={(e) => e.stopPropagation()}>
          {player ? (<>
            <div className="va-row">
              <VoiceCover name={player.coverName} size={56} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <strong style={{ fontSize: 19 }}>{player.title}</strong>
                <p className="va-ellipsis" style={{ color: "#a1a1ab", margin: "2px 0" }}>{player.subtitle}</p>
              </div>
              <Equalizer playing={player.playing} />
              <button onClick={() => setIslandOpen(false)} aria-label="Tutup">✕</button>
            </div>
            <div className="va-row" style={{ marginTop: 16 }}>
              <span className="va-time" style={{ color: "#a1a1ab" }}>{fmtTime(player.current)}</span>
              <input className="va-scrub" type="range" min={0} max={player.duration || 0} step={0.1}
                value={player.current} onChange={(e) => seek(Number(e.target.value))} />
              <span className="va-time" style={{ color: "#a1a1ab" }}>-{fmtTime(Math.max(0, player.duration - player.current))}</span>
            </div>
            <div className="va-popup-controls">
              <button onClick={() => seek(player.current - 10)} aria-label="Mundur 10 detik">⏪</button>
              <button className="big" onClick={togglePlay} aria-label={player.playing ? "Jeda" : "Putar"}>
                {player.playing ? "❚❚" : "▶"}
              </button>
              <button onClick={() => seek(player.current + 10)} aria-label="Maju 10 detik">⏩</button>
            </div>
          </>) : (<>
            <div className="va-row">
              <LogoV size={40} />
              <div style={{ flex: 1 }}>
                <strong style={{ fontSize: 18 }}>Voice Aura</strong>
                <p style={{ color: "#a1a1ab", margin: "2px 0" }}>
                  {busy ? `${busy}…` : `Sisa kuota hari ini ${quotaLeft}/${quotaTotal}`}
                </p>
              </div>
              <button onClick={() => setIslandOpen(false)} aria-label="Tutup">✕</button>
            </div>
            {busy
              ? <div className="va-progress" style={{ width: "100%", height: 5, marginTop: 14, background: "rgba(255,255,255,.25)", borderRadius: 99, overflow: "hidden" }}>
                  <i style={{ display: "block", height: "100%", width: `${busyPct}%`, background: "#30d158" }} />
                </div>
              : <div className="va-two" style={{ marginTop: 14 }}>
                  <button className="va-ghost" onClick={() => { setIslandOpen(false); setView("slotKey"); }}>Slot Key</button>
                  <button className="va-ghost" onClick={() => { setIslandOpen(false); setTab("settings"); }}>Pengaturan</button>
                </div>}
          </>)}
        </div>
      </div>
    );
  }

  function VoiceButtons() {
    return (
      <div className="va-two">
        <button className="va-bigbtn" onClick={() => setView("voiceSettings")}>
          <span className="t">🎚 {t("voiceSettings")} <span className="chev" style={{ marginLeft: "auto", color: "var(--va-muted)" }}>›</span></span>
          <span className="s">{multi ? `${speakers.join(" + ")} · ${settings.emotion}` :
            `${settings.voice} · ${settings.emotion} · ${settings.style}`}</span>
        </button>
        <button className="va-bigbtn" onClick={() => setView("presets")}>
          <span className="t">⭐ {t("preset")} <span style={{ marginLeft: "auto", color: "var(--va-muted)" }}>›</span></span>
          <span className="s">{settings.presetName}</span>
        </button>
      </div>
    );
  }

  function ActionBar({ primaryLabel, onPrimary }: { primaryLabel: string; onPrimary: () => void }) {
    return (
      <div className="va-actionbar">
        <button className="primary" disabled={!!busy} onClick={onPrimary}>𝄜 {busy || primaryLabel}</button>
        <button disabled={!lastItem?.audioDataUrl} onClick={() => {
          if (!lastItem?.audioDataUrl) return;
          const a = document.createElement("a"); a.href = lastItem.audioDataUrl;
          a.download = `voice-aura-${lastItem.voice}.${lastItem.format.toLowerCase()}`; a.click();
        }}>⬇ {t("download")}</button>
        <button onClick={saveProject}>▣ {t("saveProject")}</button>
      </div>
    );
  }

  function StudioText() {
    return (<>
      <button className="va-card va-script" onClick={() => setEditorOpen(true)}>
        <span className="va-row va-between">
          <strong>{t("script")} <span style={{ color: "var(--va-green)" }}>●</span>
            <span className="va-muted"> Tersimpan otomatis</span></strong>
          <span aria-hidden>⬆ 🗑</span>
        </span>
        <p>{script || "Ketuk untuk menulis naskah voice over…"}</p>
        <span className="va-row va-between" style={{ marginTop: "auto" }}>
          <span className="va-muted"><b>{script.length}</b> karakter · <b>{words}</b> kata ·
            <b> {fmtTime(estimateSec(script, settings.pace))}</b></span>
          <span style={{ color: "var(--va-blue)", fontWeight: 600 }}>✎ Ketuk untuk menulis</span>
        </span>
      </button>
      <div className="va-row">
        <div className="va-seg plain" style={{ flex: 1 }}>
          <button className={!multi ? "on" : ""} onClick={() => setMulti(false)}>Satu Suara</button>
          <button className={multi ? "on" : ""} onClick={() => setMulti(true)}>Multi Suara</button>
        </div>
        {multi && <button className="va-chip" style={{ color: "var(--va-blue)", padding: "9px 14px" }}
          onClick={() => onScriptChange(DIALOG_TEMPLATE)}>Pakai Template Dialog</button>}
      </div>
      {multi && <p className="va-muted" style={{ margin: 0 }}>
        Format dialog: awali tiap baris nama pembicara — "{speakers[0]}: …" dan "{speakers[1]}: …".
        Atur suara &amp; nama di Pengaturan Suara.</p>}
      <LastPlayer player={player} onToggle={togglePlay} onSeek={seek} onRate={cycleRate}
        onDownload={() => lastItem?.audioDataUrl && downloadBlob(
          (() => { const [h, b] = lastItem.audioDataUrl.split(","); return new Blob([base64ToBytes(b) as BlobPart], { type: h }); })(),
          `voice-aura.${lastItem.format.toLowerCase()}`)} />
      <VoiceButtons />
      <ActionBar primaryLabel={t("generate")} onPrimary={onGenerate} />
    </>);
  }

  function StudioMp3() {
    return (<>
      <div className="va-row">
        <button className="va-chip" style={{ flex: 1, padding: 10 }} onClick={() => setView("languages")}>
          {langOf(sourceLang).label.replace(/ \(.*\)/, "")}</button>
        <button className="va-iconbtn" aria-label="Tukar arah"
          onClick={() => { setSourceLang(targetLang); setTargetLang(sourceLang); }}>⇄</button>
        <button className="va-chip" style={{ flex: 1, padding: 10, background: "var(--va-blue)", color: "#fff" }}
          onClick={() => setView("languages")}>{langOf(targetLang).label.replace(/ \(.*\)/, "")}</button>
        <span className="va-row" style={{ gap: 6 }}>
          <span style={{ fontWeight: 600, fontSize: 13.5 }}>Timing</span>
          <button className={`va-toggle ${timingMode ? "on" : ""}`} aria-label="Ikuti timing asli"
            onClick={() => setTimingMode(!timingMode)}><i /></button>
        </span>
      </div>
      <section className="va-card">
        <strong>🎧 Audio atau video {langOf(sourceLang).label}</strong>
        <label className="va-ghost" style={{ display: "block", textAlign: "center", marginTop: 10,
          border: "1.5px dashed var(--va-line)", cursor: "pointer" }}>
          ⬆ Upload Audio / Video
          <input type="file" hidden accept="audio/*,video/mp4,video/webm,video/quicktime"
            onChange={(e) => e.target.files?.[0] && onDubFile(e.target.files[0])} />
        </label>
        <p className="va-muted">Audio MP3, WAV, M4A, OGG, AAC, FLAC atau video MP4, WebM, MOV ·
          <b> maks 14 MB per file</b>. Dari video, trek audionya yang ditranskrip.</p>
        {dubFile && <p className="va-muted">{dubFile.name} · {fmtMB(dubFile.size)}</p>}
      </section>
      {dubSegments.length > 0 ? (
        <div className="va-segments">
          {dubSegments.map((sg, i) => {
            const st = segStatus(sg);
            return (
              <div className="va-segcard" key={i}>
                <div className="va-row va-between">
                  <span className="va-muted">{fmtTime(sg.start)}–{fmtTime(sg.end)} ·
                    target {st.target.toFixed(1)}d · perkiraan {st.est}d</span>
                  <span className={`va-badge ${st.cls}`}>{st.label}</span>
                </div>
                <p className="va-muted">{sg.source}</p>
                <textarea rows={2} value={sg.target} onChange={(e) =>
                  setDubSegments(dubSegments.map((x, j) => j === i ? { ...x, target: e.target.value } : x))} />
                {st.label === "Kepanjangan" &&
                  <p className="va-muted">Saran: padatkan teks segmen ini agar pas timing aslinya.</p>}
              </div>
            );
          })}
          <div className="va-two">
            <button className="va-ghost" onClick={() => downloadBlob(
              new Blob([buildSrt(dubSegments, "target")], { type: "text/plain" }), "subtitle-hasil.srt")}>
              Download SRT hasil</button>
            <button className="va-ghost" onClick={() => downloadBlob(
              new Blob([buildSrt(dubSegments, "source")], { type: "text/plain" }), "subtitle-asli.srt")}>
              Download SRT asli</button>
          </div>
        </div>
      ) : (
        <LastPlayer player={player} onToggle={togglePlay} onSeek={seek} onRate={cycleRate}
          onDownload={() => showToast("Belum ada hasil dubbing untuk didownload.")} />
      )}
      <VoiceButtons />
      <ActionBar primaryLabel="Generate MP3" onPrimary={onDubGenerate} />
    </>);
  }

  function Studio() {
    return (<>
      <div className="va-row va-between">
        <h1 className="va-title">{mode === "text" ? "Voice Studio" : "Dubbing"}</h1>
        <div className="va-seg">
          <button className={mode === "text" ? "on" : ""} onClick={() => setMode("text")}>By Text</button>
          <button className={mode === "mp3" ? "on" : ""} onClick={() => setMode("mp3")}>By MP3</button>
        </div>
      </div>
      {mode === "text" ? <StudioText /> : <StudioMp3 />}
    </>);
  }

  function SubPage({ title, children }: { title: string; children: React.ReactNode }) {
    return (<>
      <button onClick={() => setView("main")} style={{ color: "var(--va-blue)", fontWeight: 600, alignSelf: "flex-start" }}>
        ‹ {t("back")}</button>
      <h1 className="va-title">{title}</h1>
      <div style={{ overflowY: "auto", display: "flex", flexDirection: "column", gap: 12, minHeight: 0, paddingBottom: 8 }}>
        {children}
      </div>
    </>);
  }
  const squircle = (bg: string, icon: string) =>
    <span className="va-squircle" style={{ background: bg }}>{icon}</span>;

  function VoiceSettingsPage() {
    return (
      <SubPage title={t("voiceSettings")}>
        <div className="va-seg plain">
          <button className={!multi ? "on" : ""} onClick={() => setMulti(false)}>Satu Suara</button>
          <button className={multi ? "on" : ""} onClick={() => setMulti(true)}>Multi Suara</button>
        </div>
        {multi ? ([0, 1] as const).map((i) => (
          <section className="va-card" key={i}>
            <strong>Pembicara {i + 1}</strong>
            <input className="va-input" style={{ margin: "10px 0" }} value={speakers[i]}
              onChange={(e) => setSpeakers(i === 0 ? [e.target.value, speakers[1]] : [speakers[0], e.target.value])} />
            <button className="va-item" style={{ padding: 0 }} onClick={() => { setPickingSpeaker(i); setView("voices"); }}>
              <VoiceCover name={speakerVoices[i]} size={42} />
              <span className="grow"><b>{speakerVoices[i]}</b></span><span className="chev">›</span>
            </button>
          </section>
        )) : (
          <div className="va-two">
            {VOICES.filter((v) => v.featured).map((v) => (
              <button key={v.name} className="va-bigbtn"
                style={{ outline: settings.voice === v.name ? "2px solid var(--va-blue)" : "none" }}
                onClick={() => setSettings({ ...settings, voice: v.name,
                  temperature: v.name === "Leda" ? 1.25 : 1.15 })}>
                <span className="t"><VoiceCover name={v.name} size={36} /> {v.name}</span>
                <span className="s">{v.character}</span>
              </button>
            ))}
          </div>
        )}
        <div className="va-list">
          {([
            ["Semua 30 Suara", settings.voice, "voices", "#0a84ff", "🎙"],
            ["Preset", settings.presetName, "presets", "#ff9f0a", "⭐"],
            ["Emosi", settings.emotion, "emotions", "#ff6482", "☺"],
            ["Voice Style", settings.style, "styles", "#bf5af2", "🎭"],
            ["Bahasa Suara", langOf(settings.languageId).label, "languages", "#30d158", "🌐"],
          ] as [string, string, View, string, string][]).map(([label, value, target, bg, icon]) => (
            <button className="va-item" key={target} onClick={() => { setPickingSpeaker(null); setView(target); }}>
              {squircle(bg, icon)}<span className="grow">{label}</span>
              <span className="va-muted">{value}</span><span className="chev">›</span>
            </button>
          ))}
        </div>
        <section className="va-card">
          <div className="va-row va-between"><strong>Speaking Pace</strong>
            <span className="va-chip">{settings.pace.toFixed(2).replace(".", ",")}×</span></div>
          <input className="va-slider" type="range" min={0.5} max={1.5} step={0.05} value={settings.pace}
            onChange={(e) => setSettings({ ...settings, pace: Number(e.target.value) })} />
          <div className="va-row" style={{ flexWrap: "wrap" }}>
            {[0.75, 0.9, 1, 1.1, 1.25, 1.4].map((p) => (
              <button key={p} className="va-chip" onClick={() => setSettings({ ...settings, pace: p })}>
                {p.toFixed(2).replace(".", ",")}×</button>
            ))}
          </div>
          <div className="va-row va-between" style={{ marginTop: 14 }}><strong>Temperature</strong>
            <span className="va-chip">{settings.temperature.toFixed(2)}</span></div>
          <input className="va-slider" type="range" min={0.5} max={1.5} step={0.05} value={settings.temperature}
            onChange={(e) => setSettings({ ...settings, temperature: Number(e.target.value) })} />
        </section>
      </SubPage>
    );
  }

  function VoicesPage() {
    const list = VOICES.filter((v) =>
      (voiceFilter === "semua" || v.gender === voiceFilter) &&
      v.name.toLowerCase().includes(voiceSearch.toLowerCase()));
    return (
      <SubPage title="Semua 30 Suara">
        <input className="va-input" placeholder="Cari suara…" value={voiceSearch}
          onChange={(e) => setVoiceSearch(e.target.value)} />
        <div className="va-seg plain">
          {(["semua", "wanita", "pria"] as const).map((f) => (
            <button key={f} className={voiceFilter === f ? "on" : ""} onClick={() => setVoiceFilter(f)}>
              {f === "semua" ? "Semua" : f === "wanita" ? "Wanita" : "Pria"}</button>
          ))}
        </div>
        <p className="va-muted">Ketuk ▶ untuk dengar contoh (pertama memakai 1 generate, lalu cache).
          Tombol Pilih terpisah.</p>
        <div className="va-list">
          {list.map((v) => {
            const selected = pickingSpeaker !== null
              ? speakerVoices[pickingSpeaker] === v.name : settings.voice === v.name;
            return (
              <div className="va-item" key={v.name}>
                <VoiceCover name={v.name} size={46} />
                <span className="grow"><b>{v.name}</b>{v.featured && <> <span className="va-badge">Unggulan</span></>}
                  <br /><span className="va-muted">{v.character} · {v.gender}</span></span>
                <button className="va-iconbtn" aria-label={`Dengar ${v.name}`} onClick={() => previewVoice(v.name)}>▶</button>
                <button className="va-chip" style={selected ? { background: "var(--va-blue)", color: "#fff" } : {}}
                  onClick={() => {
                    if (pickingSpeaker !== null)
                      setSpeakerVoices(pickingSpeaker === 0 ? [v.name, speakerVoices[1]] : [speakerVoices[0], v.name]);
                    else setSettings({ ...settings, voice: v.name });
                    setView("voiceSettings");
                  }}>{selected ? "Terpilih" : "Pilih"}</button>
              </div>
            );
          })}
        </div>
      </SubPage>
    );
  }

  function ChoicePage({ title, options, value, onPick }: {
    title: string; options: string[]; value: string; onPick: (v: string) => void;
  }) {
    return (
      <SubPage title={title}>
        <div className="va-list">
          {options.map((o) => (
            <button className="va-item" key={o} onClick={() => { onPick(o); setView("voiceSettings"); }}>
              <span className="grow">{o}</span>
              {o === value && <span style={{ color: "var(--va-blue)", fontWeight: 800 }}>✓</span>}
            </button>
          ))}
        </div>
      </SubPage>
    );
  }

  function SlotKeyPage() {
    const totalWords = todayItems.reduce((a, h) => a + h.script.split(/\s+/).filter(Boolean).length, 0);
    const totalChars = todayItems.reduce((a, h) => a + h.script.length, 0);
    const totalDur = todayItems.reduce((a, h) => a + h.durationSec, 0);
    return (
      <SubPage title="Slot Key">
        <section className="va-card">
          <strong>Pemakaian Hari Ini</strong>
          <div className="va-two" style={{ marginTop: 10 }}>
            <div><div style={{ fontSize: 26, fontWeight: 800 }}>{quotaLeft}/{quotaTotal}</div>
              <span className="va-muted">sisa kuota</span></div>
            <div><div style={{ fontSize: 26, fontWeight: 800 }}>{todayItems.length}×</div>
              <span className="va-muted">sudah generate</span></div>
            <div><b>{totalWords.toLocaleString("id-ID")}</b><br /><span className="va-muted">total kata</span></div>
            <div><b>{totalChars.toLocaleString("id-ID")}</b><br /><span className="va-muted">total karakter</span></div>
            <div><b>{fmtTime(totalDur)}</b><br /><span className="va-muted">durasi audio</span></div>
            <div><b>{history.length}</b><br /><span className="va-muted">hasil tersimpan</span></div>
          </div>
          <p className="va-muted">Target ±{quotaPerSlot} generate/hari/slot. Batas asli ditentukan Google;
            slot kena 429 otomatis dilewati ke slot berikutnya.</p>
        </section>
        {slots.map((slot, i) => (
          <section className="va-card" key={slot.id}>
            <div className="va-row va-between">
              <input value={slot.label} aria-label="Label slot"
                style={{ border: 0, outline: "none", font: "inherit", fontWeight: 700, background: "none", color: "inherit", width: 140 }}
                onChange={(e) => setSlots(slots.map((s) => s.id === slot.id ? { ...s, label: e.target.value } : s))} />
              {slot.exhaustedDate === today()
                ? <span className="va-badge warn">Kuota habis hari ini</span>
                : activeSlotId === slot.id || (!activeSlotId && i === 0)
                  ? <span className="va-badge">Aktif</span> : null}
            </div>
            <p className="va-muted">{slot.key ? `Key ${maskKey(slot.key)}` : "Belum diisi"} ·
              terpakai {slot.usageDate === today() ? slot.usedToday : 0} dari {quotaPerSlot}</p>
            <input className="va-input" type="password" placeholder="Tempel API key Gemini di sini"
              value={slot.key} autoComplete="off"
              onChange={(e) => setSlots(slots.map((s) => s.id === slot.id
                ? { ...s, key: e.target.value, exhaustedDate: "" } : s))} />
            <div className="va-row" style={{ marginTop: 10 }}>
              <button className="va-chip" onClick={() => setActiveSlotId(slot.id)}>Jadikan aktif</button>
              <button className="va-chip" onClick={() => setSlots(slots.map((s, j) =>
                j === i - 1 ? slots[i] : j === i ? slots[i - 1] : s))} disabled={i === 0}>↑</button>
              <button className="va-chip" onClick={() => setSlots(slots.map((s, j) =>
                j === i + 1 ? slots[i] : j === i ? slots[i + 1] : s))} disabled={i === slots.length - 1}>↓</button>
              <button className="va-chip va-danger" style={{ marginLeft: "auto" }}
                onClick={() => { if (confirm(`Hapus slot "${slot.label}"?`)) setSlots(slots.filter((s) => s.id !== slot.id)); }}>
                Hapus</button>
            </div>
          </section>
        ))}
        <button className="va-ghost" onClick={() => setSlots([...slots,
          { id: uid(), label: `Akun ${slots.length + 1}`, key: "", usedToday: 0, usageDate: today(), exhaustedDate: "" }])}>
          ＋ Tambahkan Slot Key Baru</button>
        <div className="va-list">
          <button className="va-item" onClick={() => setView("slotGuide")}>
            <span className="grow">Cara Mengisi API Key</span><span className="chev">›</span></button>
          <div className="va-item"><span className="grow">Target per Slot</span>
            <input type="number" min={1} max={1000} value={quotaPerSlot} style={{ width: 64, textAlign: "right" }}
              className="va-input" onChange={(e) => setQuotaPerSlot(Math.max(1, Number(e.target.value) || 10))} />
          </div>
          <button className="va-item" onClick={() => setView("slotBackup")}>
            <span className="grow">Backup Slot</span><span className="chev">›</span></button>
        </div>
        <button className="va-primary" onClick={() => { save("slots", slots); showToast("Slot key tersimpan."); }}>
          Simpan</button>
        <p className="va-muted" style={{ textAlign: "center" }}>Tersimpan otomatis · {slotsSavedAt}</p>
      </SubPage>
    );
  }

  function SettingsPage() {
    const rows: [string, string, View, string, string][] = [
      ["Slot Key", `Sisa ${quotaLeft}/${quotaTotal}`, "slotKey", "#ff9f0a", "🔑"],
      ["Bahasa Antarmuka", UI_LANGUAGES.find((l) => l.id === uiLang)?.label ?? "", "uiLanguage", "#0a84ff", "🌐"],
      ["Bahasa Suara", langOf(settings.languageId).label, "languages", "#30d158", "🗣"],
      ["Kualitas Audio", "24 kHz · WAV/MP3", "quality", "#bf5af2", "🎚"],
      ["Notifikasi Selesai", "Aktif", "notifications", "#ff453a", "🔔"],
      ["Tampilan", theme === "terang" ? "Terang" : theme === "gelap" ? "Gelap" : "Sistem", "theme", "#5e5ce6", "◐"],
      ["Tentang Voice Aura", `Versi ${APP_VERSION}`, "about", "#64d2ff", "ℹ"],
      ["Privasi", "", "privacy", "#8e8e93", "🔒"],
      ["Bantuan", "", "help", "#30b0c7", "?"],
    ];
    return (<>
      <h1 className="va-title">{t("settings")}</h1>
      <div style={{ overflowY: "auto", display: "flex", flexDirection: "column", gap: 12, minHeight: 0 }}>
        <button className="va-card va-row" style={{ textAlign: "left" }} onClick={() => setView("profile")}>
          <span className="va-avatar" style={{ position: "static", width: 54, height: 54, fontSize: 19 }}>
            {profile.photoDataUrl ? <img src={profile.photoDataUrl} alt="" /> : initials}</span>
          <span style={{ flex: 1 }}><b style={{ fontSize: 17 }}>{profile.name}</b><br />
            <span className="va-muted">{FIREBASE_CONFIG ? "Login Google aktif" : "Mode prototipe lokal"}</span></span>
          <span className="chev" style={{ color: "var(--va-muted)" }}>›</span>
        </button>
        <div className="va-list">
          {rows.map(([label, value, target, bg, icon]) => (
            <button className="va-item" key={target + label} onClick={() => setView(target)}>
              {squircle(bg, icon)}<span className="grow">{label}</span>
              <span className="va-muted">{value}</span><span className="chev">›</span>
            </button>
          ))}
        </div>
        {/* Kredit pembuat. TODO AI STUDIO/APK: payload kredit terenkripsi AES-256-GCM +
            tanda tangan ECDSA P-256, private key TIDAK di client; tampilkan hanya hasil
            verifikasi dengan badge Terverifikasi. Di prototipe ini teks biasa. */}
        <section className="va-card" style={{ textAlign: "center" }}>
          <LogoV size={40} />
          <p style={{ margin: "8px 0 2px", fontWeight: 700 }}>Dibuat oleh Dwhy Wave</p>
          <a href="https://www.youtube.com/@dwhywave" target="_blank" rel="noreferrer"
            style={{ color: "#ff0033", fontWeight: 700, textDecoration: "none" }}>▶ @dwhywave</a>
        </section>
      </div>
    </>);
  }

  function HistoryPage() {
    return (<>
      <h1 className="va-title">{t("history")}</h1>
      <div style={{ overflowY: "auto", minHeight: 0 }}>
        {history.length === 0 && <section className="va-card">
          <strong>Belum ada hasil</strong><p className="va-muted">Hasil generate dan dubbing tampil di sini.</p></section>}
        <div className="va-list">
          {history.map((item) => (
            <div className="va-item" key={item.id}
              style={player?.itemId === item.id ? { background: "rgba(10,132,255,.1)" } : {}}>
              <VoiceCover name={item.voice} size={48} />
              <span className="grow">
                <b>{item.voice}</b> <span className="va-badge">{item.format}</span>
                {item.kind === "dubbing" && <span className="va-muted"> {item.direction}</span>}
                <br /><span className="va-ellipsis va-muted" style={{ display: "block" }}>{item.script}</span>
                <span className="va-muted">{fmtTime(item.durationSec)} · {fmtMB(item.sizeBytes)} ·
                  {new Date(item.createdAt).toLocaleDateString("id-ID", { day: "numeric", month: "short" })}</span>
              </span>
              <button className="va-iconbtn" aria-label="Putar" onClick={() => playItem(item)}>
                {player?.itemId === item.id && player.playing ? "❚❚" : "▶"}</button>
              <button className="va-chip" onClick={() => openHistory(item)}>Edit lagi</button>
              <button className="va-iconbtn va-danger" aria-label="Hapus"
                onClick={() => setHistory(history.filter((h) => h.id !== item.id))}>🗑</button>
            </div>
          ))}
        </div>
      </div>
    </>);
  }

  function ProjectsPage() {
    return (<>
      <h1 className="va-title">{t("projects")}</h1>
      <div style={{ overflowY: "auto", minHeight: 0 }}>
        {projects.length === 0 && <section className="va-card">
          <strong>Belum ada proyek</strong>
          <p className="va-muted">Simpan proyek dari Studio, lalu buka lagi di sini.</p></section>}
        <div className="va-list">
          {projects.map((p) => (
            <div className="va-item" key={p.id}>
              <VoiceCover name={p.settings.voice} size={48} />
              <button className="grow" style={{ textAlign: "left" }} onClick={() => openProject(p)}>
                <b>{p.name}</b><br />
                <span className="va-ellipsis va-muted" style={{ display: "block" }}>{p.script}</span>
              </button>
              <button className="va-chip" onClick={() => openProject(p)}>Buka / Edit</button>
              <button className="va-iconbtn va-danger" aria-label="Hapus proyek"
                onClick={() => setProjects(projects.filter((x) => x.id !== p.id))}>🗑</button>
            </div>
          ))}
        </div>
      </div>
    </>);
  }

  function ProfilePage() {
    return (
      <SubPage title="Profil">
        <section className="va-card" style={{ textAlign: "center" }}>
          <span className="va-avatar" style={{ position: "static", width: 86, height: 86, fontSize: 30, margin: "0 auto" }}>
            {profile.photoDataUrl ? <img src={profile.photoDataUrl} alt="" /> : initials}</span>
          <h2 style={{ margin: "10px 0 2px" }}>{profile.name}</h2>
          <p className="va-muted">{FIREBASE_CONFIG
            ? "Terhubung dengan Google, data tersinkron per akun."
            : "Mode prototipe lokal. Di versi AI Studio wajib login Google dan data tersinkron per akun."}</p>
          <div className="va-two" style={{ marginTop: 12 }}>
            <div><b>{quotaLeft}/{quotaTotal}</b><br /><span className="va-muted">sisa kuota</span></div>
            <div><b>{todayItems.length}×</b><br /><span className="va-muted">generate hari ini</span></div>
          </div>
        </section>
        <div className="va-list">
          <button className="va-item" onClick={() => setView("profileSettings")}>
            {squircle("#8e8e93", "✎")}<span className="grow">Pengaturan Profil</span>
            <span className="va-muted">{profile.name}</span><span className="chev">›</span></button>
          <button className="va-item" onClick={() => setView("slotKey")}>
            {squircle("#ff9f0a", "🔑")}<span className="grow">Slot Key</span>
            <span className="va-muted">Sisa {quotaLeft}/{quotaTotal}</span><span className="chev">›</span></button>
          <button className="va-item" onClick={() => { setView("main"); setTab("projects"); }}>
            {squircle("#0a84ff", "▣")}<span className="grow">Proyek Saya</span><span className="chev">›</span></button>
          <button className="va-item" onClick={() => { setView("main"); setTab("history"); }}>
            {squircle("#bf5af2", "◷")}<span className="grow">Riwayat Audio</span><span className="chev">›</span></button>
        </div>
      </SubPage>
    );
  }

  function ProfileSettingsPage() {
    return (
      <SubPage title="Pengaturan Profil">
        <section className="va-card" style={{ textAlign: "center" }}>
          <span className="va-avatar" style={{ position: "static", width: 96, height: 96, fontSize: 34, margin: "0 auto" }}>
            {profile.photoDataUrl ? <img src={profile.photoDataUrl} alt="" /> : initials}</span>
          <label className="va-ghost" style={{ display: "block", marginTop: 14, cursor: "pointer" }}>
            Upload / Ganti Foto Profil
            <input type="file" hidden accept="image/*" onChange={async (e) => {
              const f = e.target.files?.[0]; if (!f) return;
              setProfile({ ...profile, photoDataUrl: await blobToDataUrl(f) });
              showToast("Foto profil tersimpan.");
            }} />
          </label>
          {profile.photoDataUrl && (
            <button className="va-ghost va-danger" style={{ marginTop: 8 }}
              onClick={() => setProfile({ ...profile, photoDataUrl: undefined })}>
              Hapus Foto (kembali ke inisial)</button>
          )}
        </section>
        <section className="va-card">
          <strong>Nama tampilan</strong>
          <input className="va-input" style={{ marginTop: 10 }} value={profile.name}
            onChange={(e) => setProfile({ ...profile, name: e.target.value })} />
          <p className="va-muted">Tersimpan otomatis, avatar inisial mengikuti.
            Di versi AI Studio nama/foto/email terisi dari login Google.</p>
        </section>
      </SubPage>
    );
  }

  function AboutPage() {
    const specs: [string, string][] = [
      ["Versi", APP_VERSION], ["Suara", "30 suara Gemini, Leda & Orus unggulan"],
      ["Emosi / Style", "12 emosi · 12 voice style"],
      ["Speaking pace", "0,50×–1,50×"], ["Bahasa", "Indonesia, English, 12 bahasa daerah"],
      ["Dubbing", "Dua arah, ikuti timing asli, audio/video maks 14 MB"],
      ["Slot API key", "Tanpa batas, rotasi 429, ±10 generate/hari/slot"],
      ["Model suara", TTS_MODEL], ["Model transkripsi", TRANSCRIBE_MODEL],
      ["Format", "WAV · MP3 · SRT"],
      ["Platform", "Web AI Studio, lalu APK Android tanpa Play Store"],
    ];
    return (
      <SubPage title="Tentang Voice Aura">
        <section className="va-card" style={{ textAlign: "center" }}>
          <LogoV size={64} />
          <h2 style={{ margin: "8px 0 2px" }}>Voice Aura</h2>
          <p className="va-muted">Voice over dan dubbing profesional berbasis Google Gemini.</p>
          <p className="va-muted">Versi {APP_VERSION}</p>
        </section>
        <div className="va-list">
          {specs.map(([k, v]) => (
            <div className="va-item" key={k}><span className="grow">{k}</span>
              <span className="va-muted" style={{ textAlign: "right" }}>{v}</span></div>
          ))}
        </div>
        <section className="va-card">
          <strong>Yang Baru di Versi {APP_VERSION}</strong>
          <ul style={{ margin: "8px 0 0", paddingLeft: 18, lineHeight: 1.7 }}>
            <li>Studio By Text / By MP3 satu layar, tab Riwayat dan Proyek.</li>
            <li>Multi Suara dialog dua pembicara dengan template dan auto-detect.</li>
            <li>Dubbing dua arah dari audio/video mengikuti timing asli.</li>
            <li>30 suara, 12 emosi, 12 style, bahasa daerah Indonesia.</li>
            <li>Slot API key tanpa batas, rotasi 429, autosave dan backup.</li>
            <li>Dynamic Island popup musik sinkron, Bahasa Antarmuka 16 bahasa.</li>
          </ul>
        </section>
        <section className="va-card" style={{ textAlign: "center" }}>
          <p style={{ margin: "0 0 2px", fontWeight: 700 }}>Dibuat oleh Dwhy Wave</p>
          <a href="https://www.youtube.com/@dwhywave" target="_blank" rel="noreferrer"
            style={{ color: "#ff0033", fontWeight: 700, textDecoration: "none" }}>▶ @dwhywave</a>
        </section>
      </SubPage>
    );
  }

  function SimplePage({ title, lines }: { title: string; lines: string[] }) {
    return (
      <SubPage title={title}>
        <section className="va-card">
          {lines.map((l, i) => <p key={i} style={{ lineHeight: 1.6, margin: i ? "10px 0 0" : 0 }}>{l}</p>)}
        </section>
      </SubPage>
    );
  }

  function renderView() {
    switch (view) {
      case "voiceSettings": return <VoiceSettingsPage />;
      case "voices": return <VoicesPage />;
      case "emotions": return <ChoicePage title="Emosi" options={EMOTIONS} value={settings.emotion}
        onPick={(v) => setSettings({ ...settings, emotion: v })} />;
      case "styles": return <ChoicePage title="Voice Style" options={STYLES} value={settings.style}
        onPick={(v) => setSettings({ ...settings, style: v })} />;
      case "presets": return (
        <SubPage title="Preset Cepat"><div className="va-list">
          {PRESETS.map((p) => (
            <button className="va-item" key={p.name} onClick={() => {
              setSettings({ ...settings, voice: p.voice, emotion: p.emotion, style: p.style,
                pace: p.pace, temperature: p.temperature, presetName: p.name });
              setView("main");
            }}>
              <VoiceCover name={p.voice} size={42} />
              <span className="grow"><b>{p.name}</b><br />
                <span className="va-muted">{p.voice} · {p.emotion} · {p.style}</span></span>
              {settings.presetName === p.name && <span style={{ color: "var(--va-blue)", fontWeight: 800 }}>✓</span>}
            </button>
          ))}
        </div></SubPage>
      );
      case "languages": return (
        <SubPage title="Bahasa Suara">
          <p className="va-muted" style={{ margin: 0 }}>Naskah sebaiknya ditulis dalam bahasa yang dipilih;
            kualitas logat daerah mengikuti kemampuan model.</p>
          <div className="va-list">
            {LANGUAGES.map((l) => (
              <button className="va-item" key={l.id} onClick={() => {
                if (mode === "mp3") setTargetLang(l.id);
                setSettings({ ...settings, languageId: l.id }); setView("main");
              }}>
                <span className="grow">{l.label}
                  {l.group === "daerah" && <span className="va-muted"> · daerah</span>}</span>
                {settings.languageId === l.id && <span style={{ color: "var(--va-blue)", fontWeight: 800 }}>✓</span>}
              </button>
            ))}
          </div>
        </SubPage>
      );
      case "slotKey": return <SlotKeyPage />;
      case "slotGuide": return (
        <SubPage title="Cara Mengisi API Key">
          <section className="va-card">
            <ol style={{ lineHeight: 1.8, margin: 0, paddingLeft: 20 }}>
              <li>Buka Google AI Studio, masuk dengan akun Google kamu.</li>
              <li>Buat API key baru, lalu salin key-nya.</li>
              <li>Tempel ke slot di Voice Aura, key tersimpan otomatis.</li>
            </ol>
            <p className="va-muted">Login Google tidak otomatis memberi kuota Gemini;
              kuota melekat pada API key kamu sendiri.</p>
            <a className="va-primary" style={{ display: "block", textAlign: "center", textDecoration: "none" }}
              href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
              Buat API Key di Google AI Studio</a>
          </section>
        </SubPage>
      );
      case "slotBackup": return (
        <SubPage title="Backup Slot">
          <section className="va-card">
            <p style={{ lineHeight: 1.6, marginTop: 0 }}>File backup berisi API key utuh.
              Simpan di tempat rahasia, jangan dibagikan ke siapa pun.</p>
            <button className="va-primary" onClick={() => downloadBlob(
              new Blob([JSON.stringify({ slots, quotaPerSlot }, null, 2)], { type: "application/json" }),
              "voice-aura-backup-slot.json")}>Ekspor Backup Slot</button>
            <label className="va-ghost" style={{ display: "block", textAlign: "center", marginTop: 10, cursor: "pointer" }}>
              Impor Backup Slot
              <input type="file" hidden accept="application/json" onChange={async (e) => {
                const f = e.target.files?.[0]; if (!f) return;
                try {
                  const data = JSON.parse(await f.text());
                  if (Array.isArray(data.slots)) { setSlots(data.slots); showToast("Backup slot terimpor."); }
                } catch { showToast("File backup tidak terbaca."); }
              }} />
            </label>
          </section>
        </SubPage>
      );
      case "profile": return <ProfilePage />;
      case "profileSettings": return <ProfileSettingsPage />;
      case "uiLanguage": return (
        <SubPage title="Bahasa Antarmuka"><div className="va-list">
          {UI_LANGUAGES.map((l) => (
            <button className="va-item" key={l.id} onClick={() => { setUiLang(l.id); setView("main"); setTab("settings"); }}>
              <span className="grow">{l.label}</span>
              {uiLang === l.id && <span style={{ color: "var(--va-blue)", fontWeight: 800 }}>✓</span>}
            </button>
          ))}
        </div></SubPage>
      );
      case "theme": return (
        <SubPage title="Tampilan"><div className="va-list">
          {([["sistem", "Sistem"], ["terang", "Terang"], ["gelap", "Gelap"]] as const).map(([id, label]) => (
            <button className="va-item" key={id} onClick={() => setTheme(id)}>
              <span className="grow">{label}</span>
              {theme === id && <span style={{ color: "var(--va-blue)", fontWeight: 800 }}>✓</span>}
            </button>
          ))}
        </div></SubPage>
      );
      case "about": return <AboutPage />;
      case "privacy": return <SimplePage title="Privasi" lines={[
        "API key kamu tersimpan di perangkat ini (prototipe) dan di versi AI Studio tersinkron terisolasi per akun Google lewat Firebase. Key tidak ditampilkan utuh, tidak masuk log, dan tidak dibagikan ke pengguna lain.",
        "Generate memakai kuota API key kamu sendiri. Naskah dan audio dikirim ke Google Gemini hanya saat kamu menekan Generate, Transkrip, atau contoh suara.",
      ]} />;
      case "help": return <SimplePage title="Bantuan" lines={[
        "1. Isi slot API key di Atur > Slot Key.",
        "2. Tulis naskah di Studio By Text, atau upload audio/video di By MP3 untuk dubbing.",
        "3. Atur suara, emosi, style, pace di Pengaturan Suara, lalu Generate.",
        "Hasil tersimpan di Riwayat, proyek di tab Proyek. Dialog dua suara: pilih Multi Suara dan pakai template.",
      ]} />;
      case "quality": return <SimplePage title="Kualitas Audio" lines={[
        "Hasil generate WAV 24 kHz mono. Hasil dubbing MP3 128 kbps bila encoder tersedia, selain itu WAV. Subtitle SRT tersedia dari segmen dubbing.",
      ]} />;
      case "notifications": return <SimplePage title="Notifikasi Selesai" lines={[
        "Saat generate selesai, Dynamic Island menampilkan centang dan toast berisi ukuran MB serta durasi hasil.",
      ]} />;
      default:
        if (tab === "studio") return <Studio />;
        if (tab === "history") return <HistoryPage />;
        if (tab === "projects") return <ProjectsPage />;
        return <SettingsPage />;
    }
  }

  return (
    <div className={`va-root ${dark ? "dark" : ""}`}>
      <style>{CSS}</style>
      {splash && (
        <div className="va-splash" onClick={() => setSplash(false)}>
          <div style={{ textAlign: "center" }}>
            <div className="tile"><LogoV size={76} /></div>
            <div style={{ marginTop: 18 }}><Equalizer playing /></div>
            <h1 style={{ margin: "10px 0 2px", fontSize: 30 }}>Voice Aura</h1>
            <p className="va-muted">Versi {APP_VERSION}</p>
          </div>
        </div>
      )}
      <Island />
      <main className={`va-main ${tab === "studio" && view === "main" ? "" : ""}`}>
        {renderView()}
      </main>
      <nav className="va-tabbar">
        {([
          ["studio", t("studio"), "𝄜"], ["history", t("history"), "◷"],
          ["projects", t("projects"), "▣"], ["settings", t("settings"), "⚙"],
        ] as [Tab, string, string][]).map(([id, label, icon]) => (
          <button key={id} className={tab === id && view === "main" ? "on" : ""}
            onClick={() => { setTab(id); setView("main"); }}>
            <span className="ic">{icon}</span>{label}
          </button>
        ))}
      </nav>
      <IslandPopup />
      {toast && <div className="va-toast">{toast}</div>}
      {editorOpen && (
        <div className="va-editor">
          <div className="va-row va-between">
            <strong style={{ fontSize: 19 }}>{t("script")}</strong>
            <button className="va-chip" onClick={() => setEditorOpen(false)}>{t("done")}</button>
          </div>
          <textarea autoFocus value={script} onChange={(e) => onScriptChange(e.target.value)}
            placeholder="Tulis naskah voice over di sini…" />
          <div className="va-row va-between">
            <span className="va-muted">{script.length} karakter · {words} kata ·
              estimasi {fmtTime(estimateSec(script, settings.pace))} ·
              ±{script.length > 4000 ? Math.ceil(script.length / 4000) : 1} request</span>
          </div>
          <div className="va-two">
            <label className="va-ghost" style={{ textAlign: "center", cursor: "pointer" }}>
              Impor TXT
              <input type="file" hidden accept=".txt,text/plain" onChange={async (e) => {
                const f = e.target.files?.[0]; if (f) onScriptChange(await f.text());
              }} />
            </label>
            <button className="va-primary" disabled={!!busy}
              onClick={() => { setEditorOpen(false); onGenerate(); }}>{t("generate")}</button>
          </div>
        </div>
      )}
    </div>
  );
}
