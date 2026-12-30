import {
  DEFAULT_EN_WPM,
  DEFAULT_MIN_BEAT_SEC,
  DEFAULT_ZH_CPS,
  detectStalePhases,
  estimateBilingualSpeechSec,
  estimateSpeechSec,
} from "./hashes.mjs";
import { validateLockedSource } from "./lock.mjs";
import { scanReviewRules } from "./review.mjs";
import { validateSchema } from "./schema.mjs";
import {
  TemplateError,
  compileTemplate,
  loadTemplate,
  runTemplateRenderSection,
  runTemplateValidate,
} from "./template-loader.mjs";

const EPS = 1e-6;

// 18 invisible Unicode chars (00AD, 034F, 061C, 180E, 200B-200F, 202A-202E, 2060-2062, FEFF)
// plus Unicode Tag block E0000-E007F.
const INVISIBLE_RE = /[\u00AD\u034F\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2062\uFEFF\u{E0000}-\u{E007F}]/gu;
const PLACEHOLDER_RE = /\b(?:TODO|TBD)\b|\btodo\s*[:：]|_{3,}|(?<![亟等有尚留])待补(?![水货票贴税缴偿给休赛救])/u;
const HAN_RE = /\p{Script=Han}/u;
const LATIN_MULTI_WORD_RE = /[A-Za-z]+(?:\s+[A-Za-z]+)+/;
const TYPOGRAPHY_CUE_RE = /(?:写着?|印着?|标着?|刻着?|显示(?:文字|字样)?|打上?(?:字幕|字卡|标题|角标|花字)|字幕|字卡|花字|角标|字样|标题|\breads\b|\blabeled\b|\btitled\b|\bcaption(?:ed)?\b|\bsubtitle(?:d)?\b|\bon[-\s]?screen\s+text\b)/i;

const BANNED_ACK_GENERIC = new Set([
  "*",
  "all",
  "any",
  "everything",
  "ignore",
  "skip",
  "pass",
  "ok",
  "okay",
  "none",
  "n/a",
  "na",
  "no",
  "yes",
  "全部",
  "所有",
  "全局",
  "略过",
  "忽略",
  "跳过",
  "通过",
  "无",
  "好",
  "行",
  "过",
]);

function formatCodePoints(matches) {
  const unique = [...new Set(matches)];
  return unique
    .map((ch) => `U+${ch.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}`)
    .join(", ");
}

export function scanInvisibleChars(root) {
  const findings = [];
  const walk = (val, pathStr, seen) => {
    if (typeof val === "string") {
      const hits = val.match(INVISIBLE_RE);
      if (hits && hits.length > 0) {
        findings.push({
          rule_id: "INVISIBLE",
          target: pathStr,
          message: `Invisible Unicode character(s) ${formatCodePoints(hits)} found in string value; remove manually (never silently stripped).`,
        });
      }
      return;
    }
    if (val === null || typeof val !== "object") return;
    if (seen.has(val)) return;
    seen.add(val);

    if (Array.isArray(val)) {
      for (let i = 0; i < val.length; i++) {
        walk(val[i], `${pathStr}[${i}]`, seen);
      }
      return;
    }
    for (const key of Object.getOwnPropertyNames(val)) {
      const keyHits = key.match(INVISIBLE_RE);
      if (keyHits && keyHits.length > 0) {
        findings.push({
          rule_id: "INVISIBLE",
          target: pathStr === "root" ? key : `${pathStr}.${key}`,
          message: `Invisible Unicode character(s) ${formatCodePoints(keyHits)} found in object key; remove manually.`,
        });
      }
      const nextPath = pathStr === "root" ? key : `${pathStr}.${key}`;
      walk(val[key], nextPath, seen);
    }
  };
  walk(root, "root", new Set());
  return findings;
}

export function scanPlaceholders(root) {
  const findings = [];
  const walk = (val, pathStr, seen) => {
    if (typeof val === "string") {
      const m = PLACEHOLDER_RE.exec(val);
      if (m) {
        findings.push({
          rule_id: "PLACEHOLDER",
          target: pathStr,
          message: `Unresolved placeholder "${m[0]}" found; replace with concrete content before delivery.`,
        });
      }
      return;
    }
    if (val === null || typeof val !== "object") return;
    if (seen.has(val)) return;
    seen.add(val);

    if (Array.isArray(val)) {
      for (let i = 0; i < val.length; i++) {
        walk(val[i], `${pathStr}[${i}]`, seen);
      }
      return;
    }
    for (const key of Object.getOwnPropertyNames(val)) {
      const nextPath = pathStr === "root" ? key : `${pathStr}.${key}`;
      walk(val[key], nextPath, seen);
    }
  };
  walk(root, "root", new Set());
  return findings;
}

function isValidSafeZoneObj(sz) {
  if (!sz || typeof sz !== "object" || Array.isArray(sz)) return false;
  for (const side of ["top", "right", "bottom", "left"]) {
    if (typeof sz[side] !== "number" || !Number.isFinite(sz[side]) || sz[side] < 0 || sz[side] >= 1) {
      return false;
    }
  }
  return true;
}

function resolveSafeZones(specSafeZones, tplSafeZones, hardErrors) {
  let specOk = false;
  let tplOk = false;

  if (specSafeZones !== null && specSafeZones !== undefined && isValidSafeZoneObj(specSafeZones)) {
    if (specSafeZones.left + specSafeZones.right >= 1) {
      hardErrors.push({
        rule_id: "SAFE_ZONE",
        target: "safe_zones",
        message: `safe_zones left (${specSafeZones.left}) + right (${specSafeZones.right}) must be < 1`,
      });
    } else if (specSafeZones.top + specSafeZones.bottom >= 1) {
      hardErrors.push({
        rule_id: "SAFE_ZONE",
        target: "safe_zones",
        message: `safe_zones top (${specSafeZones.top}) + bottom (${specSafeZones.bottom}) must be < 1`,
      });
    } else {
      specOk = true;
    }
  }

  if (tplSafeZones !== null && tplSafeZones !== undefined && isValidSafeZoneObj(tplSafeZones)) {
    if (tplSafeZones.left + tplSafeZones.right < 1 && tplSafeZones.top + tplSafeZones.bottom < 1) {
      tplOk = true;
    }
  }

  if (!specOk && !tplOk) return null;
  if (specOk && !tplOk) return { ...specSafeZones };
  if (!specOk && tplOk) return { ...tplSafeZones };

  const merged = {
    top: Math.max(specSafeZones.top, tplSafeZones.top),
    right: Math.max(specSafeZones.right, tplSafeZones.right),
    bottom: Math.max(specSafeZones.bottom, tplSafeZones.bottom),
    left: Math.max(specSafeZones.left, tplSafeZones.left),
  };
  if (merged.left + merged.right >= 1 || merged.top + merged.bottom >= 1) {
    hardErrors.push({
      rule_id: "SAFE_ZONE",
      target: "safe_zones",
      message: "Combined project and template safe_zones leave no valid inner region (left+right >= 1 or top+bottom >= 1)",
    });
    return null;
  }
  return merged;
}

function normalizeForOverlayLeak(text) {
  return String(text ?? "").replace(/\s+/g, "").toLowerCase();
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function visualHasExplicitQuote(rawVis, rawOv) {
  const trimmed = String(rawOv ?? "").trim();
  if (!trimmed) return false;
  const escaped = escapeRegExp(trimmed).replace(/\s+/g, "\\s*");
  const quoteRe = new RegExp(`["'“‘「『《【]\\s*${escaped}\\s*["'”’」』》】]`, "i");
  return quoteRe.test(rawVis);
}

function matchesAsciiOverlayWithBoundary(rawVis, rawOv) {
  const tokens = String(rawOv ?? "").trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return false;
  const pattern = tokens.map(escapeRegExp).join("\\s*");
  const re = new RegExp(`(?<![A-Za-z0-9])${pattern}(?![A-Za-z0-9])`, "i");
  return re.test(rawVis);
}

function collectAssetNormStrings(spec) {
  const byId = new Map();
  if (!spec?.asset_bible || typeof spec.asset_bible !== "object") return byId;
  for (const group of ["characters", "locations", "props"]) {
    const list = Array.isArray(spec.asset_bible[group]) ? spec.asset_bible[group] : [];
    for (const item of list) {
      if (!item || typeof item !== "object" || typeof item.id !== "string") continue;
      const norms = [];
      if (typeof item.name === "string" && item.name.trim()) {
        norms.push(normalizeForOverlayLeak(item.name));
      }
      if (Array.isArray(item.invariants)) {
        for (const inv of item.invariants) {
          if (typeof inv === "string" && inv.trim()) norms.push(normalizeForOverlayLeak(inv));
        }
      }
      if (Array.isArray(item.state_timeline)) {
        for (const st of item.state_timeline) {
          if (typeof st?.state === "string" && st.state.trim()) norms.push(normalizeForOverlayLeak(st.state));
        }
      }
      byId.set(item.id, norms);
    }
  }
  return byId;
}

function isDeclaredInFrameAssetLabel(rawOv, normOv, shotAssetNorms) {
  if (!shotAssetNorms || shotAssetNorms.length === 0) return false;
  if (shotAssetNorms.some((a) => a.includes(normOv))) return true;
  const parts = String(rawOv ?? "")
    .trim()
    .split(/[\s|/｜·—–-]+/)
    .map((p) => normalizeForOverlayLeak(p))
    .filter((p) => p.length >= 2);
  if (parts.length >= 2 && parts.every((part) => shotAssetNorms.some((a) => a.includes(part)))) {
    return true;
  }
  return false;
}

function isBannedAckToken(str, allowPartialWildcard) {
  const trimmed = String(str ?? "").trim();
  const lower = trimmed.toLowerCase();
  if (allowPartialWildcard && trimmed.includes("*")) return true;
  if (BANNED_ACK_GENERIC.has(lower)) return true;
  return false;
}

function isTrivialAckReason(reason) {
  if (isBannedAckToken(reason, true)) return true;
  const substantiveChars = String(reason ?? "").replace(/[^\p{L}\p{N}]/gu, "");
  return substantiveChars.length < 4;
}

// Group only visual findings. Copy remains field-specific. Retain exact paths
// both for diagnostics and for reading legacy field-level acknowledgements.
function groupReviews(items, shots) {
  const groups = new Map();
  for (const item of items) {
    const m = /^shots\[(\d+)\](?:\.(.+))?$/.exec(item.target);
    const id = m && shots[Number(m[1])]?.shot_id;
    const field = m?.[2] ?? "";
    const visual = /^(?:keyframe_spec|staging|motion_spec\.(?:action_delta|camera_move|action_beats|entry_state|end_state))$/.test(field);
    const target = typeof id === "string" ? "shot:" + id.replaceAll("%", "%25").replaceAll("/", "%2F").replaceAll("*", "%2A")
      + (!field || visual ? "" : "/" + field) : item.target;
    const key = JSON.stringify([item.rule_id, target]);
    if (!groups.has(key)) groups.set(key, { rule_id: item.rule_id, target, hits: [] });
    groups.get(key).hits.push(item);
  }
  return groups;
}

function resolveAcks(acks, items, hardErrors, shots) {
  const groups = groupReviews(items, shots);
  const keyOf = (rule, target) => JSON.stringify([rule, target]);
  const reviewMap = new Map(groups);
  for (const group of groups.values()) {
    for (const hit of group.hits) reviewMap.set(keyOf(hit.rule_id, hit.target), group);
  }
  const matchedKeys = new Map(); // key -> reason
  const seenAckKeys = new Set();

  if (Array.isArray(acks)) {
    acks.forEach((ack, idx) => {
      if (!ack || typeof ack !== "object") return;
      const ruleId = typeof ack.rule_id === "string" ? ack.rule_id.trim() : "";
      const target = typeof ack.target === "string" ? ack.target.trim() : "";
      const reason = typeof ack.reason === "string" ? ack.reason.trim() : "";
      const ap = `acks[${idx}]`;

      if (isBannedAckToken(ruleId, true) || isBannedAckToken(target, true) || isTrivialAckReason(reason)) {
        hardErrors.push({
          rule_id: "ACK",
          target: ap,
          message: `Wildcard, generic, or non-substantive ack bypass is forbidden (rule_id="${ruleId}", target="${target}", reason="${reason}").`,
        });
        return;
      }

      if (!ruleId || !target) return;
      const key = keyOf(ruleId, target);
      if (seenAckKeys.has(key)) {
        hardErrors.push({
          rule_id: "ACK",
          target: ap,
          message: `Duplicate ack for (${ruleId}, ${target}).`,
        });
        return;
      }
      seenAckKeys.add(key);

      if (!reviewMap.has(key)) {
        hardErrors.push({
          rule_id: "ACK",
          target: ap,
          message: `Ack (${ruleId}, ${target}) does not match any active reviewRequired finding.`,
        });
        return;
      }
      matchedKeys.set(key, reason);
    });
  }

  const remainingReview = [];
  const acknowledged = [];
  for (const [key, { rule_id, target, hits }] of groups) {
    const reason = matchedKeys.get(key);
    const previous = hits.filter(h => h.target !== target && matchedKeys.has(keyOf(rule_id, h.target)));
    if (reason && previous.length) {
      hardErrors.push({ rule_id: "ACK", target: "acks", message: `Duplicate stable and positional ack for ${rule_id} at ${target}.` });
    }
    const accepted = reason || previous.length === hits.length;
    const paths = [...new Set(hits.map(h => h.target))];
    const message = hits.map(h => (target === h.target ? "" : h.target + ": ") + h.message).join(" | ");
    const finding = { rule_id, target, paths, message };
    if (accepted) {
      acknowledged.push({ ...finding, reason: reason ?? [...new Set(previous.map(h => matchedKeys.get(keyOf(rule_id, h.target))))].join(" / ") });
    } else {
      remainingReview.push(finding);
    }
  }
  return { reviewRequired: remainingReview, acknowledged };
}

export async function validateForRender(spec, { baseDir = process.cwd() } = {}) {
  const hardErrors = [];
  const rawReviewRequired = [];
  const advisories = [];

  // 1. INVISIBLE & PLACEHOLDER deep scans across entire spec (including template_data)
  hardErrors.push(...scanInvisibleChars(spec));
  hardErrors.push(...scanPlaceholders(spec));

  // 2. Closed schema check
  hardErrors.push(...validateSchema(spec));

  // 3. Explicit template loading ONLY when active_template is non-null (zero implicit guessing)
  let loadedTpl = null;
  let compiledBundle = null;
  let templateSection = null;
  if (
    spec &&
    typeof spec === "object" &&
    spec.active_template !== null &&
    spec.active_template !== undefined &&
    typeof spec.active_template === "object" &&
    typeof spec.active_template.ref === "string" &&
    spec.active_template.ref.trim() !== ""
  ) {
    const rawParams = spec.active_template.params && typeof spec.active_template.params === "object" && !Array.isArray(spec.active_template.params)
      ? spec.active_template.params
      : {};
    loadedTpl = await loadTemplate(spec.active_template.ref, { baseDir });
    try {
      compiledBundle = compileTemplate(loadedTpl, rawParams);
    } catch (err) {
      if (err instanceof TemplateError && (err.code === "INVALID_PARAM" || err.code === "MISSING_PARAM")) {
        hardErrors.push({
          rule_id: loadedTpl.meta?.id === "_example" ? "EX_PARAMS" : "TEMPLATE_PARAM",
          target: "active_template.params",
          message: err.message,
        });
        compiledBundle = null;
      } else {
        throw err;
      }
    }
  }

  const thresholds = compiledBundle?.compiled?.thresholds ?? {};
  const cap =
    spec?.capabilities && typeof spec.capabilities === "object" && !Array.isArray(spec.capabilities)
      ? spec.capabilities
      : {};
  const posNum = (v) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);
  const capMax = posNum(cap.max_shot_sec);
  const tplMax = posNum(thresholds.max_shot_sec);
  const maxShotSec = capMax !== null && tplMax !== null ? Math.min(capMax, tplMax) : (capMax ?? tplMax);

  const capWarn = posNum(cap.warn_shot_sec);
  const tplWarn = posNum(thresholds.warn_shot_sec);
  const warnShotSec = capWarn !== null && tplWarn !== null ? Math.min(capWarn, tplWarn) : (capWarn ?? tplWarn);

  const capBeat = posNum(cap.min_beat_sec);
  const tplBeat = posNum(thresholds.min_beat_sec);
  const minBeatSec =
    capBeat !== null && tplBeat !== null
      ? Math.max(capBeat, tplBeat)
      : (tplBeat ?? capBeat ?? DEFAULT_MIN_BEAT_SEC);

  const capZh = posNum(cap.zh_cps);
  const tplZh = posNum(thresholds.zh_cps);
  const zhCps = tplZh !== null && capZh !== null ? Math.min(capZh, tplZh) : (tplZh ?? capZh ?? DEFAULT_ZH_CPS);

  const capEn = posNum(cap.en_wpm);
  const tplEn = posNum(thresholds.en_wpm);
  const enWpm = tplEn !== null && capEn !== null ? Math.min(capEn, tplEn) : (tplEn ?? capEn ?? DEFAULT_EN_WPM);

  const audioMode = ["native", "post", "hybrid"].includes(cap.audio_mode) ? cap.audio_mode : null;
  const rates = { zh_cps: zhCps, en_wpm: enWpm };

  const effectiveSafeZones = resolveSafeZones(spec?.safe_zones, thresholds.safe_zones, hardErrors);

  // 4. Asset Bible uniqueness (ASSET_ID)
  const allAssetIds = new Set();
  const characterIds = new Set();
  if (spec?.asset_bible && typeof spec.asset_bible === "object") {
    for (const group of ["characters", "locations", "props"]) {
      const list = Array.isArray(spec.asset_bible[group]) ? spec.asset_bible[group] : [];
      list.forEach((item, idx) => {
        if (!item || typeof item !== "object" || typeof item.id !== "string" || !item.id.trim()) return;
        const id = item.id;
        if (allAssetIds.has(id)) {
          hardErrors.push({
            rule_id: "ASSET_ID",
            target: `asset_bible.${group}[${idx}].id`,
            message: `Duplicate asset id "${id}" across asset_bible`,
          });
        } else {
          allAssetIds.add(id);
          if (group === "characters") characterIds.add(id);
        }
      });
    }
  }

  // 5. Shot-level L1 structural, temporal, speech, DAG, and overlay rules
  const shots = Array.isArray(spec?.shots) ? spec.shots : [];
  const retiredIds = new Set(
    Array.isArray(spec?.phase_hashes?.retired_ids) ? spec.phase_hashes.retired_ids : [],
  );
  const shotIdMap = new Map(); // shot_id -> shot index

  shots.forEach((shot, i) => {
    if (!shot || typeof shot !== "object" || typeof shot.shot_id !== "string" || !shot.shot_id.trim()) return;
    const sid = shot.shot_id;
    if (shotIdMap.has(sid)) {
      hardErrors.push({
        rule_id: "SHOT_ID",
        target: `shots[${i}].shot_id`,
        message: `Duplicate shot_id "${sid}"`,
      });
    } else {
      shotIdMap.set(sid, i);
    }
    if (retiredIds.has(sid)) {
      hardErrors.push({
        rule_id: "SHOT_ID",
        target: `shots[${i}].shot_id`,
        message: `shot_id "${sid}" is retired in phase_hashes.retired_ids and may never be reused`,
      });
    }
  });

  // Build locked row lookup for per-shot VO time window precision in from_script
  const lockedRowById = new Map();
  const rowShotCount = new Map();
  if (spec?.entry_mode === "from_script" && Array.isArray(spec?.locked_source?.rows)) {
    for (const r of spec.locked_source.rows) {
      if (typeof r?.row_id === "string") lockedRowById.set(r.row_id, r);
    }
    for (const s of shots) {
      if (Array.isArray(s?.source_row_ids)) {
        for (const rid of s.source_row_ids) {
          rowShotCount.set(rid, (rowShotCount.get(rid) ?? 0) + 1);
        }
      }
    }
  }

  const assetNormsById = collectAssetNormStrings(spec);

  if (Array.isArray(spec?.hook_variants)) {
    spec.hook_variants.forEach((hv, k) => {
      const seconds = estimateBilingualSpeechSec(hv?.opening_line, hv?.translation, rates);
      const window = hv?.target_hook_sec ?? shots[0]?.duration_sec;
      if (window > 0 && seconds > window + EPS) {
        advisories.push({ rule_id: "HOOK_PACE", target: `hook_variants[${k}].opening_line`,
          message: `Opening line needs ${seconds.toFixed(2)}s for a ${window}s hook. Shorten or retime before selecting it.` });
      }
      if (
        spec.language === "bilingual" && hv &&
        typeof hv.opening_line === "string" &&
        hv.opening_line.trim() !== "" &&
        (typeof hv.translation !== "string" || hv.translation.trim() === "")
      ) {
        advisories.push({
          rule_id: "TRANSLATION_SYNC",
          target: `hook_variants[${k}].translation`,
          message: "Bilingual project hook_variants entry has a non-empty opening_line without translation.",
        });
      }
    });
  }

  let cumCursor = 0;
  let totalDuration = 0;
  let totalVoSec = 0;
  let totalDialogueSec = 0;

  for (let i = 0; i < shots.length; i++) {
    const shot = shots[i];
    if (!shot || typeof shot !== "object") continue;
    const sp = `shots[${i}]`;
    const dur = typeof shot.duration_sec === "number" && Number.isFinite(shot.duration_sec) && shot.duration_sec > 0
      ? shot.duration_sec
      : 0;
    const cumStart = cumCursor;
    const cumEnd = cumCursor + dur;
    cumCursor = cumEnd;
    totalDuration += dur;

    // TIMELINE
    const hasStart = shot.start_sec !== undefined;
    const hasEnd = shot.end_sec !== undefined;
    if (hasStart !== hasEnd) {
      hardErrors.push({
        rule_id: "TIMELINE",
        target: sp,
        message: "shot.start_sec and shot.end_sec must be provided as a pair",
      });
    } else if (hasStart && hasEnd && typeof shot.start_sec === "number" && typeof shot.end_sec === "number") {
      if (Math.abs(shot.start_sec - cumStart) > EPS || Math.abs(shot.end_sec - cumEnd) > EPS) {
        hardErrors.push({
          rule_id: "TIMELINE",
          target: sp,
          message: `Explicit shot window [${shot.start_sec}, ${shot.end_sec}] does not match cumulative timeline [${cumStart}, ${cumEnd}]`,
        });
      }
    }

    // SHOT_CAP (L1 HARD only when maxShotSec is explicitly configured via capabilities or active_template)
    const headHandle = typeof shot.head_handle_sec === "number" && Number.isFinite(shot.head_handle_sec) ? shot.head_handle_sec : 0;
    const tailHandle = typeof shot.tail_handle_sec === "number" && Number.isFinite(shot.tail_handle_sec) ? shot.tail_handle_sec : 0;
    const genTotal = dur + headHandle + tailHandle;
    if (maxShotSec !== null && dur > 0 && genTotal > maxShotSec + EPS) {
      hardErrors.push({
        rule_id: "SHOT_CAP",
        target: `${sp}.duration_sec`,
        message: `Total generation duration ${genTotal.toFixed(3)}s (duration ${dur} + handles ${headHandle}+${tailHandle}) exceeds configured max_shot_sec (${maxShotSec}s)`,
      });
    } else if (warnShotSec !== null && dur > 0 && genTotal > warnShotSec + EPS) {
      advisories.push({
        rule_id: "LONG_SHOT",
        target: `${sp}.duration_sec`,
        message: `Total generation duration ${genTotal.toFixed(3)}s exceeds warn_shot_sec (${warnShotSec}s); long single-pass takes carry higher mid-clip drift and non-refundable retake cost.`,
      });
    }

    // BEATS (L2 Review-and-Ack: action beat density against min_beat_sec)
    const beats = shot.motion_spec?.action_beats;
    const maxRecommendedBeats = dur > 0 ? Math.max(1, Math.floor((dur + EPS) / minBeatSec)) : 1;
    if (dur > 0 && Number.isInteger(beats) && beats > maxRecommendedBeats) {
      rawReviewRequired.push({
        rule_id: "BEATS",
        target: `${sp}.motion_spec.action_beats`,
        message: `action_beats (${beats}) exceeds ${maxRecommendedBeats} for ${dur}s (min_beat_sec=${minBeatSec}s); split shot, trim beats, or ack intentional high-tempo choreography.`,
      });
    }

    // ASSET_REF
    const inFrameSet = new Set();
    if (Array.isArray(shot.in_frame_assets)) {
      shot.in_frame_assets.forEach((aid, aIdx) => {
        if (typeof aid !== "string" || !aid.trim()) return;
        if (inFrameSet.has(aid)) {
          hardErrors.push({
            rule_id: "ASSET_REF",
            target: `${sp}.in_frame_assets[${aIdx}]`,
            message: `Duplicate asset reference "${aid}" in in_frame_assets`,
          });
        } else {
          inFrameSet.add(aid);
        }
        if (!allAssetIds.has(aid)) {
          hardErrors.push({
            rule_id: "ASSET_REF",
            target: `${sp}.in_frame_assets[${aIdx}]`,
            message: `Asset "${aid}" is not declared in asset_bible`,
          });
        }
      });
    }

    // SPEAKER, LIP, TRANSLATION, SPEECH for dialogue
    let shotDialogueSec = 0;
    if (Array.isArray(shot.dialogue)) {
      shot.dialogue.forEach((line, j) => {
        if (!line || typeof line !== "object") return;
        const dp = `${sp}.dialogue[${j}]`;
        if (typeof line.speaker === "string" && line.speaker.trim()) {
          if (!characterIds.has(line.speaker)) {
            hardErrors.push({
              rule_id: "SPEAKER",
              target: `${dp}.speaker`,
              message: `Speaker "${line.speaker}" is not a declared character in asset_bible.characters`,
            });
          } else if (line.is_off_frame === false && !inFrameSet.has(line.speaker)) {
            hardErrors.push({
              rule_id: "SPEAKER",
              target: `${dp}.speaker`,
              message: `On-frame speaker "${line.speaker}" (is_off_frame: false) must be listed in in_frame_assets`,
            });
          }
        }
        if (line.is_off_frame === true && line.mouth_visible === true) {
          hardErrors.push({
            rule_id: "LIP",
            target: `${dp}.mouth_visible`,
            message: "Off-frame dialogue (is_off_frame: true) cannot have mouth_visible: true",
          });
        }
        if (
          spec?.language === "bilingual" &&
          typeof line.text === "string" &&
          line.text.trim() !== "" &&
          (typeof line.translation !== "string" || line.translation.trim() === "")
        ) {
          hardErrors.push({
            rule_id: "TRANSLATION",
            target: `${dp}.translation`,
            message: 'Bilingual mode requires a non-empty translation for every dialogue line',
          });
        }
        const hasDlgStart = line.start_sec !== undefined;
        const hasDlgEnd = line.end_sec !== undefined;
        if (hasDlgStart !== hasDlgEnd) {
          hardErrors.push({
            rule_id: "TIMELINE",
            target: dp,
            message: "dialogue.start_sec and dialogue.end_sec must be provided as a pair",
          });
        } else if (hasDlgStart && hasDlgEnd && typeof line.start_sec === "number" && typeof line.end_sec === "number") {
          if (line.end_sec <= line.start_sec) {
            hardErrors.push({
              rule_id: "TIMELINE",
              target: dp,
              message: `dialogue.end_sec (${line.end_sec}) must be greater than dialogue.start_sec (${line.start_sec})`,
            });
          } else if (line.start_sec < cumStart - EPS || line.end_sec > cumEnd + EPS) {
            hardErrors.push({
              rule_id: "TIMELINE",
              target: dp,
              message: `Dialogue window [${line.start_sec}, ${line.end_sec}] falls outside shot interval [${cumStart}, ${cumEnd}]`,
            });
          }
        }
        shotDialogueSec += estimateBilingualSpeechSec(line.text ?? "", line.translation ?? "", rates);
      });
    }
    totalDialogueSec += shotDialogueSec;
    if (dur > 0 && shotDialogueSec > dur + EPS) {
      let detail = "";
      if (spec?.language === "bilingual" && Array.isArray(shot.dialogue)) {
        const pSec = shot.dialogue.reduce((acc, l) => acc + estimateSpeechSec(l?.text ?? "", rates), 0);
        const tSec = shot.dialogue.reduce((acc, l) => acc + estimateSpeechSec(l?.translation ?? "", rates), 0);
        detail = ` (primary ${pSec.toFixed(2)}s, translation ${tSec.toFixed(2)}s)`;
      }
      hardErrors.push({
        rule_id: "SPEECH",
        target: `${sp}.dialogue`,
        message: `Estimated dialogue duration (${shotDialogueSec.toFixed(2)}s${detail}) exceeds shot duration (${dur.toFixed(2)}s)`,
      });
    }

    // VO_TIME, TRANSLATION, SPEECH / PACE for voiceover
    let shotVoSec = 0;
    if (shot.voiceover && typeof shot.voiceover === "object") {
      const vo = shot.voiceover;
      const vp = `${sp}.voiceover`;
      const hasVoStart = vo.start_sec !== undefined;
      const hasVoEnd = vo.end_sec !== undefined;
      let voWindow = dur;

      if (hasVoStart !== hasVoEnd) {
        hardErrors.push({
          rule_id: "VO_TIME",
          target: vp,
          message: "voiceover.start_sec and voiceover.end_sec must be provided as a pair",
        });
      } else if (hasVoStart && hasVoEnd && typeof vo.start_sec === "number" && typeof vo.end_sec === "number") {
        if (vo.end_sec <= vo.start_sec) {
          hardErrors.push({
            rule_id: "VO_TIME",
            target: vp,
            message: `voiceover.end_sec (${vo.end_sec}) must be greater than voiceover.start_sec (${vo.start_sec})`,
          });
        } else if (vo.start_sec < cumStart - EPS || vo.end_sec > cumEnd + EPS) {
          hardErrors.push({
            rule_id: "VO_TIME",
            target: vp,
            message: `Voiceover window [${vo.start_sec}, ${vo.end_sec}] falls outside shot interval [${cumStart}, ${cumEnd}]`,
          });
        } else {
          voWindow = vo.end_sec - vo.start_sec;
        }
      } else if (
        spec?.entry_mode === "from_script" &&
        Array.isArray(shot.source_row_ids) &&
        shot.source_row_ids.length === 1 &&
        rowShotCount.get(shot.source_row_ids[0]) === 1
      ) {
        const lockedRow = lockedRowById.get(shot.source_row_ids[0]);
        if (lockedRow && typeof lockedRow.start_sec === "number" && typeof lockedRow.end_sec === "number") {
          voWindow = Math.min(dur, lockedRow.end_sec - lockedRow.start_sec);
        }
      }

      if (
        spec?.language === "bilingual" &&
        typeof vo.text === "string" &&
        vo.text.trim() !== "" &&
        (typeof vo.translation !== "string" || vo.translation.trim() === "")
      ) {
        hardErrors.push({
          rule_id: "TRANSLATION",
          target: `${vp}.translation`,
          message: "Bilingual mode requires a non-empty translation for voiceover",
        });
      }

      shotVoSec = estimateBilingualSpeechSec(vo.text ?? "", vo.translation ?? "", rates);
      totalVoSec += shotVoSec;

      const voRefRowIds = Array.isArray(vo.source_row_ids) && vo.source_row_ids.length > 0
        ? vo.source_row_ids
        : (Array.isArray(shot.source_row_ids) ? shot.source_row_ids : []);
      const allMappedRowsHaveRealTimestamps =
        spec?.entry_mode === "from_script" &&
        voRefRowIds.length > 0 &&
        voRefRowIds.every((rid) => {
          const r = lockedRowById.get(rid);
          return r && typeof r.start_sec === "number" && typeof r.end_sec === "number";
        });

      if (voWindow > 0 && shotVoSec > voWindow + EPS) {
        if (spec?.entry_mode === "from_script") {
          if (!allMappedRowsHaveRealTimestamps) {
            advisories.push({
              rule_id: "PACE",
              target: vp,
              message: `Locked voiceover estimated at ${shotVoSec.toFixed(2)}s exceeds ${voWindow.toFixed(2)}s window (non-blocking advisory; do not alter locked copy without user approval).`,
            });
          }
        } else {
          let detail = "";
          if (spec?.language === "bilingual") {
            const pSec = estimateSpeechSec(vo.text ?? "", rates);
            const tSec = estimateSpeechSec(vo.translation ?? "", rates);
            detail = ` (primary ${pSec.toFixed(2)}s, translation ${tSec.toFixed(2)}s)`;
          }
          hardErrors.push({
            rule_id: "SPEECH",
            target: vp,
            message: `Estimated voiceover duration (${shotVoSec.toFixed(2)}s${detail}) exceeds available window (${voWindow.toFixed(2)}s)`,
          });
        }
      }
    }

    if (dur > 0 && shotDialogueSec > 0 && shotVoSec > 0 && shotDialogueSec + shotVoSec > dur + EPS) {
      const locked = spec.entry_mode === "from_script";
      (locked ? advisories : hardErrors).push({
        rule_id: locked ? "PACE" : "SPEECH",
        target: sp,
        message: `Combined dialogue (${shotDialogueSec.toFixed(2)}s) and voiceover (${shotVoSec.toFixed(2)}s) exceed shot duration (${dur.toFixed(2)}s)`,
      });
    }

    // AV_LOAD & NATIVE_AUDIO_MIX non-blocking advisories (zero magic duration ceilings)
    const visibleLipSec = Array.isArray(shot.dialogue)
      ? shot.dialogue.reduce(
          (acc, l) =>
            l && l.is_off_frame === false && l.mouth_visible === true
              ? acc + estimateBilingualSpeechSec(l.text ?? "", l.translation ?? "", rates)
              : acc,
          0,
        )
      : 0;
    const camMove = typeof shot.motion_spec?.camera_move === "string" ? shot.motion_spec.camera_move.trim() : "";
    const isStaticCam =
      camMove === "" ||
      /^(?:固定|定机|三脚架固定|机位稳如|静置|静止|locked|static|tripod|stationary)/i.test(camMove);
    if (
      audioMode !== "post" &&
      dur > 0 &&
      visibleLipSec > 0 &&
      Number.isInteger(beats) &&
      !isStaticCam &&
      ((audioMode === "native" && beats >= 3) || beats >= 4 || (beats >= 3 && visibleLipSec / dur > 0.85))
    ) {
      advisories.push({
        rule_id: "AV_LOAD",
        target: sp,
        message: "Concurrent on-frame visible lip-sync, multi-beat physical choreography, and active camera movement in one shot risk instruction priority drop and lip-sync drift; verify in qa_watch or split across cuts.",
      });
    }

    const musicCue = typeof shot.music_cue === "string" ? shot.music_cue.trim() : "";
    const isSilentMusic =
      musicCue === "" ||
      /^(?:静默|静音|留白|无|无配乐|无音乐|原生环境声无配乐|配乐(?:干脆)?抽空|短暂抽空|silent|silence|none|no\s+music|mute|music\s+drops?\s+out)/i.test(
        musicCue,
      );
    if (audioMode === "native" && (shotDialogueSec > 0 || shotVoSec > 0) && !isSilentMusic) {
      advisories.push({
        rule_id: "NATIVE_AUDIO_MIX",
        target: `${sp}.music_cue`,
        message: "Native single-pass BGM on a spoken shot risks masking lip-sync clarity and creating abrupt music jumps at edit seams; consider generating clean dialogue/Foley natively and laying BGM in post.",
      });
    }

    // OVERLAY_LEAK & SAFE_ZONE
    if (Array.isArray(shot.overlays) && shot.overlays.length > 0) {
      const shotAssetNorms = [];
      for (const aid of inFrameSet) {
        const norms = assetNormsById.get(aid);
        if (norms) shotAssetNorms.push(...norms);
      }

      const visualBundle = [
        ["keyframe_spec", shot.keyframe_spec],
        ["staging", shot.staging],
        ["motion_spec.action_delta", shot.motion_spec?.action_delta],
        ["motion_spec.camera_move", shot.motion_spec?.camera_move],
        ["motion_spec.entry_state", shot.motion_spec?.entry_state],
        ["motion_spec.end_state", shot.motion_spec?.end_state],
      ]
        .filter(([, v]) => typeof v === "string" && v.trim() !== "")
        .map(([k, v]) => [k, v, normalizeForOverlayLeak(v)]);

      shot.overlays.forEach((ov, oIdx) => {
        if (!ov || typeof ov !== "object") return;
        const op = `${sp}.overlays[${oIdx}]`;

        if (
          spec?.language === "bilingual" &&
          typeof ov.text === "string" &&
          (HAN_RE.test(ov.text) || LATIN_MULTI_WORD_RE.test(ov.text)) &&
          (typeof ov.translation !== "string" || ov.translation.trim() === "")
        ) {
          advisories.push({
            rule_id: "TRANSLATION_SYNC",
            target: `${op}.translation`,
            message: "Bilingual project overlay has translatable copy without translation.",
          });
        }

        // OVERLAY_LEAK
        const candidates = [
          ["text", ov.text],
          ["translation", ov.translation],
        ];
        for (const [field, rawText] of candidates) {
          if (typeof rawText !== "string") continue;
          const normOv = normalizeForOverlayLeak(rawText);
          if (!normOv) continue;
          const hasHan = HAN_RE.test(normOv);
          const isAssetLabel = isDeclaredInFrameAssetLabel(rawText, normOv, shotAssetNorms);

          for (const [visField, rawVis, normVis] of visualBundle) {
            const quotedInVis = visualHasExplicitQuote(rawVis, rawText);
            const hasTypoCue = TYPOGRAPHY_CUE_RE.test(rawVis);

            if (normOv.length < 2) {
              if (!hasHan) continue;
              if (!quotedInVis && !(normVis.includes(normOv) && hasTypoCue)) continue;
            } else if (!hasHan) {
              if (!matchesAsciiOverlayWithBoundary(rawVis, rawText)) continue;
            } else {
              if (!normVis.includes(normOv)) continue;
            }

            if (isAssetLabel && !quotedInVis && !hasTypoCue) {
              continue;
            }

            hardErrors.push({
              rule_id: "OVERLAY_LEAK",
              target: `${op}.${field}`,
              message: `Overlay text "${rawText}" leaked into pure visual field ${sp}.${visField}; keep on-screen graphics in overlays[] only.`,
            });
          }
        }

        // SAFE_ZONE coordinate enforcement when active
        if (effectiveSafeZones !== null) {
          const hasX = typeof ov.x === "number" && Number.isFinite(ov.x);
          const hasY = typeof ov.y === "number" && Number.isFinite(ov.y);
          if (!hasX || !hasY) {
            hardErrors.push({
              rule_id: "SAFE_ZONE",
              target: op,
              message: "Active safe_zones requires explicit numeric x and y coordinates (0..1) on every overlay",
            });
          } else {
            const minX = effectiveSafeZones.left;
            const maxX = 1 - effectiveSafeZones.right;
            const minY = effectiveSafeZones.top;
            const maxY = 1 - effectiveSafeZones.bottom;
            if (ov.x < minX - 1e-9 || ov.x > maxX + 1e-9 || ov.y < minY - 1e-9 || ov.y > maxY + 1e-9) {
              hardErrors.push({
                rule_id: "SAFE_ZONE",
                target: op,
                message: `Overlay anchor (${ov.x}, ${ov.y}) falls outside effective safe zone x:[${minX.toFixed(3)}, ${maxX.toFixed(3)}], y:[${minY.toFixed(3)}, ${maxY.toFixed(3)}]`,
              });
            }
          }
        }
      });
    }
  }

  // TOTAL duration check
  if (
    typeof spec?.target_duration_sec === "number" &&
    Number.isFinite(spec.target_duration_sec) &&
    spec.target_duration_sec > 0 &&
    shots.length > 0 &&
    Math.abs(totalDuration - spec.target_duration_sec) > EPS
  ) {
    hardErrors.push({
      rule_id: "TOTAL",
      target: "target_duration_sec",
      message: `Sum of shot durations (${totalDuration.toFixed(3)}s) does not equal target_duration_sec (${spec.target_duration_sec.toFixed(3)}s)`,
    });
  }

  // PARENT existence & DAG cycle detection
  const parentEdge = new Map();
  shots.forEach((shot, i) => {
    if (!shot || typeof shot !== "object" || shot.parent === null || shot.parent === undefined) return;
    if (typeof shot.parent !== "string" || !shot.parent.trim()) return;
    if (!shotIdMap.has(shot.parent)) {
      hardErrors.push({
        rule_id: "PARENT",
        target: `shots[${i}].parent`,
        message: `Parent shot "${shot.parent}" does not exist in shots[]`,
      });
      return;
    }
    if (typeof shot.shot_id === "string" && shot.shot_id.trim()) {
      parentEdge.set(shot.shot_id, { parent: shot.parent, idx: i });
    }
  });

  // 3-color cycle detection across parent edges
  const color = new Map(); // 0/undefined = unvisited, 1 = visiting, 2 = done
  const reportedCycles = new Set();
  for (const [startId] of parentEdge.entries()) {
    if (color.get(startId) === 2) continue;
    const chain = [];
    const chainPos = new Map();
    let cur = startId;
    while (cur && parentEdge.has(cur)) {
      if (color.get(cur) === 2) break;
      if (chainPos.has(cur)) {
        const cycleSlice = chain.slice(chainPos.get(cur)).concat(cur);
        const canonicalCycle = [...cycleSlice.slice(0, -1)].sort().join("->");
        if (!reportedCycles.has(canonicalCycle)) {
          reportedCycles.add(canonicalCycle);
          const triggerIdx = parentEdge.get(cur).idx;
          hardErrors.push({
            rule_id: "PARENT",
            target: `shots[${triggerIdx}].parent`,
            message: `Keyframe parent cycle detected: ${cycleSlice.join(" -> ")}`,
          });
        }
        break;
      }
      color.set(cur, 1);
      chainPos.set(cur, chain.length);
      chain.push(cur);
      cur = parentEdge.get(cur).parent;
    }
    for (const node of chain) {
      color.set(node, 2);
    }
  }

  // 6. from_script verbatim lock verification
  const lockRes = validateLockedSource(spec);
  hardErrors.push(...lockRes.hardErrors);
  advisories.push(...lockRes.advisories);

  // 7. Core L2 review-and-ack scan
  const reviewRes = scanReviewRules(spec);
  rawReviewRequired.push(...reviewRes.reviewRequired);
  advisories.push(...(reviewRes.advisories ?? []));

  // 8. Active template required_fields + validate + optional renderSection
  if (loadedTpl && compiledBundle) {
    const reqFields = Array.isArray(compiledBundle.compiled.required_fields)
      ? compiledBundle.compiled.required_fields
      : [];
    const td = spec?.template_data && typeof spec.template_data === "object" && !Array.isArray(spec.template_data)
      ? spec.template_data
      : null;

    for (const field of reqFields) {
      const exists = td !== null && Object.prototype.hasOwnProperty.call(td, field);
      const val = exists ? td[field] : undefined;
      const missing = !exists || val === undefined || val === null || (typeof val === "string" && val.trim() === "");
      if (missing) {
        hardErrors.push({
          rule_id: "TEMPLATE_FIELD",
          target: `template_data.${field}`,
          message: `Active template "${loadedTpl.meta.id}" requires non-null template_data.${field}`,
        });
      }
    }

    const tplVal = runTemplateValidate(loadedTpl, spec, compiledBundle.compiled);
    const tplOverlayTargets = new Set(
      tplVal.hardErrors.filter((e) => e.rule_id === "EX_OVERLAY").map((e) => e.target),
    );
    if (tplOverlayTargets.size > 0) {
      for (let idx = hardErrors.length - 1; idx >= 0; idx--) {
        if (hardErrors[idx].rule_id === "SAFE_ZONE" && tplOverlayTargets.has(hardErrors[idx].target)) {
          hardErrors.splice(idx, 1);
        }
      }
    }
    hardErrors.push(...tplVal.hardErrors);
    rawReviewRequired.push(...tplVal.reviewRequired);
    advisories.push(...tplVal.advisories);

    templateSection = runTemplateRenderSection(loadedTpl, spec, compiledBundle.compiled);
  }

  // 9. Resolve acks against combined L2 reviewRequired
  const { reviewRequired, acknowledged } = resolveAcks(spec?.acks, rawReviewRequired, hardErrors, shots);

  // 10. Phase stale status
  const { stalePhases, phaseStatus } = detectStalePhases(spec);

  const ok = hardErrors.length === 0 && reviewRequired.length === 0;
  const round2 = (n) => Math.round(n * 100) / 100;

  const report = {
    ok,
    status: ok ? "pass" : "blocked",
    hardErrors,
    reviewRequired,
    acknowledged,
    advisories,
    counts: {
      hardErrors: hardErrors.length,
      reviewRequired: reviewRequired.length,
      acknowledged: acknowledged.length,
      advisories: advisories.length,
    },
    stalePhases,
    phaseStatus,
    metrics: {
      target_duration_sec: typeof spec?.target_duration_sec === "number" ? spec.target_duration_sec : 0,
      total_duration_sec: Math.round(totalDuration * 1000) / 1000,
      shot_count: shots.length,
      max_shot_sec: maxShotSec,
      warn_shot_sec: warnShotSec,
      min_beat_sec: minBeatSec,
      audio_mode: audioMode,
      zh_cps: zhCps,
      en_wpm: enWpm,
      total_vo_sec: round2(totalVoSec),
      total_dialogue_sec: round2(totalDialogueSec),
      total_spoken_sec: round2(totalVoSec + totalDialogueSec),
      duration_cv: reviewRes.metrics.duration_cv,
      safe_zones: effectiveSafeZones,
    },
    template: loadedTpl && compiledBundle
      ? {
          ref: loadedTpl.ref,
          meta: compiledBundle.meta,
          params: compiledBundle.params,
          compiled: compiledBundle.compiled,
        }
      : null,
  };

  return { report, templateSection };
}

export async function validateSpec(spec, options = {}) {
  const { report } = await validateForRender(spec, options);
  return report;
}
