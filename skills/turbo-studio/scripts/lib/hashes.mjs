import { createHash } from "node:crypto";

export const DEFAULT_ZH_CPS = 4.5;
export const DEFAULT_EN_WPM = 140;
export const DEFAULT_MIN_BEAT_SEC = 2;

const ZH_STAGE_CUE_PATTERNS = [
  /^(?:停顿|略停|微停|短停|长停|停|顿|气口|换气|吸气|呼气|叹气|叹一口气|深吸一口气|静默|沉默|留白|空拍|停顿一下)(?:\s*\d+(?:\.\d+)?\s*(?:秒钟|秒|s|拍)?)?$/i,
  /^(?:轻笑|笑|笑声|苦笑|冷笑|微笑|低笑|咳嗽|轻咳|清嗓|哽咽|抽泣|低语|耳语|微喘|画外音|旁白|独白|语气加重|加重语气|重音|重读|放慢|慢读|放慢语速|加快|快读|加快语速|渐弱|渐强|压低|压低声音|压低嗓音|放轻|放轻声音|提高音量|停顿片刻|略作停顿|语气柔和|语气坚定|语气平静|平静|柔和|坚定|略带笑意|轻声|小声|大声)$/,
  /^(?:音乐起|音乐停|音乐止|音乐渐入|音乐渐出|音乐渐强|音乐渐弱|音乐转折|配乐起|配乐停|BGM起|BGM停|BGM渐入|BGM渐出|音效起|音效停|音效|环境音|画面切|切镜|淡入|淡出|转场|黑屏)$/i,
  /^(?:音效|BGM|配乐|音乐|语气|节奏|停顿|语速|声音|画外|情绪)\s*[:：]\s*.+$/i,
];

const EN_STAGE_CUE_PATTERNS = [
  /^(?:pause|short pause|long pause|brief pause|beat|silence|breath|breathe|deep breath|inhale|exhale|sigh|sighs)(?:\s+\d+(?:\.\d+)?\s*(?:s|sec|secs|seconds?))?$/i,
  /^(?:chuckle|chuckles|laugh|laughs|soft laugh|light laugh|whisper|whispers|whispering|murmur|murmurs|cough|coughs|clears throat|emphasis|emphasized|slowly|slower|faster|softly|quietly|firmly|gently|warmly|dryly|deadpan|off-screen|offscreen|v\.o\.|vo|o\.s\.|os|voiceover)$/i,
  /^(?:music in|music out|music starts|music stops|music swells|music fades|music cue|music up|music down|bgm in|bgm out|sfx|sound effect|ambience|room tone|fade in|fade out|cut)$/i,
  /^(?:sfx|music|bgm|tone|pace|pause|delivery|vo|audio)\s*:\s*.+$/i,
];

const BRACKET_SEGMENT_RE = /\[([^\[\]]+)\]|\(([^()（）]+)[)）]|（([^()（）]+)[)）]|【([^【】]+)】|〔([^〔〕]+)〕/g;
const SRT_INLINE_TAG_RE = /<\/?(?:i|b|u|font)(?:\s+[^>]*)?>|\{\\[a-zA-Z0-9]+[^}]*\}/gi;
const FULLWIDTH_ALNUM_RE = /[\uFF10-\uFF19\uFF21-\uFF3A\uFF41-\uFF5A]/g;
const HAN_RE = /\p{Script=Han}/gu;
const DOTTED_ABBR_RE = /\b(?:[A-Za-z]\.){2,}[A-Za-z]?(?![A-Za-z0-9])/g;
const NUMBER_TOKEN_RE = /\d+(?:,\d{3})*(?:\.\d+)?[A-Za-z%]*/g;
const LATIN_WORD_RE = /[A-Za-z]+(?:['’-][A-Za-z0-9]+)*/g;

function isAtomicStageCue(s) {
  for (const re of ZH_STAGE_CUE_PATTERNS) {
    if (re.test(s)) return true;
  }
  for (const re of EN_STAGE_CUE_PATTERNS) {
    if (re.test(s)) return true;
  }
  return false;
}

export function isWhitelistedStageCue(inner) {
  const s = String(inner ?? "").trim();
  if (!s) return false;
  if (isAtomicStageCue(s)) return true;
  if (!/[:：]/.test(s) && /[,，、；;/+|]/.test(s)) {
    const parts = s.split(/\s*[,，、；;/+|]\s*/).map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2 && parts.every(isAtomicStageCue)) {
      return true;
    }
  }
  return false;
}

export function stripStageCues(text) {
  if (typeof text !== "string" || text.length === 0) return "";
  return text
    .replace(SRT_INLINE_TAG_RE, "")
    .replace(BRACKET_SEGMENT_RE, (full, g1, g2, g3, g4, g5) => {
      const inner = g1 ?? g2 ?? g3 ?? g4 ?? g5 ?? "";
      return isWhitelistedStageCue(inner) ? "" : full;
    });
}

export function normalizeLockedText(text) {
  return stripStageCues(text).trim()
    .replace(/\s+/gu, (space, i, str) =>
      /[A-Za-z0-9]/.test(str[i - 1]) && /[A-Za-z0-9]/.test(str[i + space.length]) ? " " : "");
}

function normalizeFullwidthAlnum(text) {
  return text.replace(FULLWIDTH_ALNUM_RE, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
}

export function estimateSpeechSec(text, rates = {}) {
  const zhCps = Number.isFinite(rates.zh_cps) && rates.zh_cps > 0 ? rates.zh_cps : DEFAULT_ZH_CPS;
  const enWpm = Number.isFinite(rates.en_wpm) && rates.en_wpm > 0 ? rates.en_wpm : DEFAULT_EN_WPM;
  const clean = normalizeFullwidthAlnum(stripStageCues(text ?? ""));
  if (!clean) return 0;

  const wordSec = 60 / enWpm;
  const hanMatches = clean.match(HAN_RE);
  const hanCount = hanMatches ? hanMatches.length : 0;

  let abbrCount = 0;
  const withoutAbbr = clean.replace(DOTTED_ABBR_RE, () => {
    abbrCount += 1;
    return " ";
  });

  let numericSec = 0;
  const withoutNums = withoutAbbr.replace(NUMBER_TOKEN_RE, (tok) => {
    const noComma = tok.replace(/,/g, "");
    const numMatch = /^\d+(?:\.\d+)?/.exec(noComma);
    const numCore = numMatch ? numMatch[0] : "";
    const suffix = noComma.slice(numCore.length);
    if (numCore.length <= 2 && !numCore.includes(".")) {
      numericSec += wordSec;
    } else {
      numericSec += Math.max(wordSec, numCore.length / zhCps);
    }
    if (suffix.length >= 2) {
      numericSec += wordSec * 0.5;
    }
    return " ";
  });

  const latinMatches = withoutNums.match(LATIN_WORD_RE);
  const latinCount = latinMatches ? latinMatches.length : 0;
  return hanCount / zhCps + (abbrCount + latinCount) * wordSec + numericSec;
}

export function estimateBilingualSpeechSec(text, translation, rates = {}) {
  const mainSec = estimateSpeechSec(text ?? "", rates);
  const transSec = typeof translation === "string" && translation.trim() !== ""
    ? estimateSpeechSec(translation, rates)
    : 0;
  return Math.max(mainSec, transSec);
}

export function canonicalStringify(value) {
  if (value === null) return "null";
  const t = typeof value;
  if (t === "boolean") return value ? "true" : "false";
  if (t === "number") {
    if (!Number.isFinite(value)) return "null";
    return Object.is(value, -0) ? "0" : JSON.stringify(value);
  }
  if (t === "string") return JSON.stringify(value);
  if (Array.isArray(value)) {
    const parts = value.map((item) => (item === undefined ? "null" : canonicalStringify(item)));
    return `[${parts.join(",")}]`;
  }
  if (t === "object") {
    const keys = Object.keys(value).sort();
    const parts = [];
    for (const key of keys) {
      const v = value[key];
      if (v === undefined) continue;
      parts.push(`${JSON.stringify(key)}:${canonicalStringify(v)}`);
    }
    return `{${parts.join(",")}}`;
  }
  return "null";
}

export function sha256Hex(input) {
  return createHash("sha256").update(String(input), "utf8").digest("hex");
}

function normalizeCapabilitiesForHash(cap) {
  if (!cap || typeof cap !== "object" || Array.isArray(cap)) return null;
  const clean = {};
  for (const key of Object.keys(cap)) {
    const v = cap[key];
    if (v !== null && v !== undefined) clean[key] = v;
  }
  return Object.keys(clean).length > 0 ? clean : null;
}

function buildConceptSlice(spec) {
  const normCap = normalizeCapabilitiesForHash(spec?.capabilities);
  return {
    schema_version: spec?.schema_version ?? null,
    title: spec?.title ?? null,
    entry_mode: spec?.entry_mode ?? null,
    mode: spec?.mode ?? null,
    language: spec?.language ?? null,
    tone_anchor: spec?.tone_anchor ?? null,
    target_duration_sec: spec?.target_duration_sec ?? null,
    aspect_ratio: spec?.aspect_ratio ?? null,
    rejected_stock_solution: spec?.rejected_stock_solution ?? null,
    hero_moment: spec?.hero_moment ?? null,
    visual_spine: spec?.visual_spine ?? null,
    hook_variants: spec?.hook_variants ?? null,
    active_template: spec?.active_template ?? null,
    template_data: spec?.template_data ?? null,
    safe_zones: spec?.safe_zones ?? null,
    ...(normCap ? { capabilities: normCap } : {}),
  };
}

export function computePhaseHashes(spec) {
  const concept = sha256Hex(canonicalStringify(buildConceptSlice(spec)));
  const assets = sha256Hex(canonicalStringify({
    concept,
    asset_bible: spec?.asset_bible ?? null,
  }));
  const shots = sha256Hex(canonicalStringify({
    assets,
    shots: spec?.shots ?? null,
  }));
  return { concept, assets, shots };
}

export function computePhaseHash(spec, phase) {
  const all = computePhaseHashes(spec);
  if (phase !== "concept" && phase !== "assets" && phase !== "shots") {
    throw new Error(`Unknown phase: ${String(phase)}`);
  }
  return all[phase];
}

export function detectStalePhases(spec) {
  const expected = computePhaseHashes(spec);
  const stored = spec?.phase_hashes && typeof spec.phase_hashes === "object"
    ? spec.phase_hashes
    : {};
  const phases = ["concept", "assets", "shots"];
  const stalePhases = [];
  const phaseStatus = { concept: "unstamped", assets: "unstamped", shots: "unstamped" };

  for (const phase of phases) {
    const actual = stored[phase];
    if (actual === null || actual === undefined) {
      phaseStatus[phase] = "unstamped";
    } else if (typeof actual === "string" && actual.toLowerCase() === expected[phase]) {
      phaseStatus[phase] = "fresh";
    } else {
      phaseStatus[phase] = "stale";
      stalePhases.push(phase);
    }
  }
  return { stalePhases, phaseStatus, expected };
}

export function stampPhases(spec, phases = ["concept", "assets", "shots"]) {
  const next = structuredClone(spec);
  const expected = computePhaseHashes(next);
  if (!next.phase_hashes || typeof next.phase_hashes !== "object") {
    next.phase_hashes = { concept: null, assets: null, shots: null, retired_ids: [] };
  }
  for (const phase of phases) {
    if (phase !== "concept" && phase !== "assets" && phase !== "shots") {
      throw new Error(`Unknown phase: ${String(phase)}`);
    }
    next.phase_hashes[phase] = expected[phase];
  }
  if (!Array.isArray(next.phase_hashes.retired_ids)) {
    next.phase_hashes.retired_ids = [];
  }
  return next;
}

export function lockHash(lockedSource) {
  const rows = Array.isArray(lockedSource?.rows) ? lockedSource.rows : [];
  const canonicalRows = rows.map((row) => ({
    row_id: typeof row?.row_id === "string" ? row.row_id : "",
    ...(typeof row?.translation === "string" && row.translation.trim() ? { translation: row.translation } : {}),
    text: typeof row?.text === "string" ? row.text : "",
    start_sec: typeof row?.start_sec === "number" && Number.isFinite(row.start_sec) ? row.start_sec : null,
    end_sec: typeof row?.end_sec === "number" && Number.isFinite(row.end_sec) ? row.end_sec : null,
    duration_sec: typeof row?.duration_sec === "number" && Number.isFinite(row.duration_sec) ? row.duration_sec : null,
  }));
  return sha256Hex(canonicalStringify({ rows: canonicalRows }));
}

// Legacy releases omitted translation. Never silently replace this baseline.
export function lockStatus(source) {
  const stored = typeof source?.baseline_hash === "string" ? source.baseline_hash.toLowerCase() : "";
  if (lockHash(source) === stored) return "current";
  if (source?.rows?.some(row => typeof row?.translation === "string" && row.translation.trim())) {
    const rows = source.rows.map(row => ({ ...row, translation: null }));
    if (lockHash({ rows }) === stored) return "legacy";
  }
  return "mismatch";
}

export function refreshLock(spec, reason, timestamp = new Date().toISOString()) {
  if (!spec || spec.entry_mode !== "from_script" || !spec.locked_source || typeof spec.locked_source !== "object") {
    throw new Error("--refresh-lock requires a from_script spec with a locked_source object");
  }
  const cleanReason = typeof reason === "string" ? reason.trim() : "";
  if (!cleanReason) {
    throw new Error("--refresh-lock requires a non-empty --reason");
  }
  const next = structuredClone(spec);
  next.locked_source.baseline_hash = lockHash(next.locked_source);
  if (!Array.isArray(next.decision_log)) {
    next.decision_log = [];
  }
  next.decision_log.push({
    timestamp,
    phase: "lock",
    decision: "refresh-lock",
    reason: cleanReason,
  });
  return next;
}
