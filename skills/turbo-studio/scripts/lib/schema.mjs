export const SCHEMA_VERSION = "1.0";
export const ENTRY_MODES = ["from_scratch", "from_script"];
export const MODES = ["dramatic", "commercial_info", "hybrid"];
export const LANGUAGES = ["zh", "en", "bilingual"];
export const EDIT_PERMISSIONS = ["faithful", "visual", "pacing", "story", "rewrite"];
export const SOURCE_FORMATS = ["text", "srt", "csv", "md-table", "rows-json"];
export const SOURCE_PROVENANCES = ["source_fact", "agent_authored"];
export const AUDIO_MODES = ["native", "post", "hybrid"];
export const DECISION_PHASES = ["concept", "assets", "shots", "lock", "review", "template", "general"];

const FORBIDDEN_PROTO_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const ASPECT_RATIO_RE = /^\d+(?:\.\d+)?:\d+(?:\.\d+)?$/;
const HEX_64_RE = /^[0-9a-f]{64}$/i;

const TOP_LEVEL_KEYS = new Set([
  "schema_version",
  "title",
  "entry_mode",
  "mode",
  "language",
  "tone_anchor",
  "target_duration_sec",
  "aspect_ratio",
  "edit_permission",
  "rejected_stock_solution",
  "phase_hashes",
  "decision_log",
  "acks",
  "asset_bible",
  "shots",
  "hero_moment",
  "visual_spine",
  "locked_source",
  "hook_variants",
  "active_template",
  "template_data",
  "safe_zones",
  "capabilities",
]);

const PHASE_HASHES_KEYS = new Set(["concept", "assets", "shots", "retired_ids"]);
const DECISION_LOG_KEYS = new Set(["timestamp", "phase", "decision", "reason"]);
const ACK_KEYS = new Set(["rule_id", "target", "reason"]);
const LOCKED_SOURCE_KEYS = new Set(["format", "source_file", "baseline_hash", "duration_policy", "check_locked_copy", "rows"]);
const LOCKED_ROW_KEYS = new Set(["row_id", "text", "visual_note", "start_sec", "end_sec", "duration_sec", "translation"]);
const HOOK_VARIANT_KEYS = new Set(["id", "label", "opening_visual", "opening_line", "translation", "target_hook_sec"]);
const ACTIVE_TEMPLATE_KEYS = new Set(["ref", "params"]);
const SAFE_ZONES_KEYS = new Set(["top", "right", "bottom", "left"]);
const CAPABILITIES_KEYS = new Set(["max_shot_sec", "warn_shot_sec", "min_beat_sec", "zh_cps", "en_wpm", "audio_mode"]);
const ASSET_BIBLE_KEYS = new Set(["characters", "locations", "props"]);
const ASSET_ITEM_KEYS = new Set(["id", "name", "invariants", "state_timeline", "voice_id", "reference_authority"]);
const STATE_TIMELINE_KEYS = new Set(["at", "state"]);
const SHOT_KEYS = new Set([
  "shot_id",
  "duration_sec",
  "shot_intent",
  "in_frame_assets",
  "keyframe_spec",
  "motion_spec",
  "dialogue",
  "voiceover",
  "sfx_ambience",
  "music_cue",
  "overlays",
  "start_sec",
  "end_sec",
  "source_row_ids",
  "parent",
  "head_handle_sec",
  "tail_handle_sec",
  "staging",
  "qa_watch",
  "motif",
  "source_provenance",
]);
const MOTION_SPEC_KEYS = new Set([
  "action_delta",
  "camera_move",
  "action_beats",
  "entry_state",
  "end_state",
  "continuation_mode",
]);
const DIALOGUE_KEYS = new Set([
  "speaker",
  "text",
  "is_off_frame",
  "mouth_visible",
  "delivery_cues",
  "translation",
  "start_sec",
  "end_sec",
]);
const VOICEOVER_KEYS = new Set(["text", "start_sec", "end_sec", "source_row_ids", "translation"]);
const OVERLAY_KEYS = new Set(["text", "x", "y", "translation"]);

function isPlainObject(val) {
  if (val === null || typeof val !== "object" || Array.isArray(val)) return false;
  const proto = Object.getPrototypeOf(val);
  return proto === Object.prototype || proto === null;
}

function isNonEmptyString(val) {
  return typeof val === "string" && val.trim().length > 0;
}

function isFiniteNumber(val) {
  return typeof val === "number" && Number.isFinite(val);
}

function hasOwn(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function addError(errors, target, message) {
  errors.push({ rule_id: "SCHEMA", target, message });
}

function checkClosedKeys(errors, obj, allowedKeys, path) {
  for (const key of Object.getOwnPropertyNames(obj)) {
    if (FORBIDDEN_PROTO_KEYS.has(key)) {
      addError(errors, `${path}.${key}`, `Forbidden prototype-pollution key "${key}"`);
      continue;
    }
    if (!allowedKeys.has(key)) {
      addError(errors, `${path}.${key}`, `Unknown key "${key}" is not allowed by closed schema`);
    }
  }
}

function scanProtoKeysDeep(errors, val, path, seen = new Set()) {
  if (val === null || typeof val !== "object") return;
  if (seen.has(val)) return;
  seen.add(val);
  if (Array.isArray(val)) {
    for (let i = 0; i < val.length; i++) {
      scanProtoKeysDeep(errors, val[i], `${path}[${i}]`, seen);
    }
    return;
  }
  for (const key of Object.getOwnPropertyNames(val)) {
    if (FORBIDDEN_PROTO_KEYS.has(key)) {
      addError(errors, `${path}.${key}`, `Forbidden prototype-pollution key "${key}"`);
      continue;
    }
    scanProtoKeysDeep(errors, val[key], `${path}.${key}`, seen);
  }
}

function validateSafeZonesObj(errors, sz, path) {
  if (!isPlainObject(sz)) {
    addError(errors, path, "safe_zones must be an object or null");
    return;
  }
  checkClosedKeys(errors, sz, SAFE_ZONES_KEYS, path);
  for (const side of ["top", "right", "bottom", "left"]) {
    if (!hasOwn(sz, side) || !isFiniteNumber(sz[side]) || sz[side] < 0 || sz[side] >= 1) {
      addError(errors, `${path}.${side}`, `safe_zones.${side} must be a finite number in [0, 1)`);
    }
  }
}

function validateCapabilitiesObj(errors, cap, path) {
  if (!isPlainObject(cap)) {
    addError(errors, path, "capabilities must be an object or null");
    return;
  }
  checkClosedKeys(errors, cap, CAPABILITIES_KEYS, path);
  for (const numKey of ["max_shot_sec", "warn_shot_sec", "min_beat_sec", "zh_cps", "en_wpm"]) {
    if (hasOwn(cap, numKey) && cap[numKey] !== undefined && cap[numKey] !== null) {
      if (!isFiniteNumber(cap[numKey]) || cap[numKey] <= 0) {
        addError(errors, `${path}.${numKey}`, `capabilities.${numKey} must be a positive finite number or null`);
      }
    }
  }
  if (
    isFiniteNumber(cap.max_shot_sec) &&
    cap.max_shot_sec > 0 &&
    isFiniteNumber(cap.warn_shot_sec) &&
    cap.warn_shot_sec > 0 &&
    cap.warn_shot_sec > cap.max_shot_sec
  ) {
    addError(errors, `${path}.warn_shot_sec`, "capabilities.warn_shot_sec cannot exceed capabilities.max_shot_sec");
  }
  if (hasOwn(cap, "audio_mode") && cap.audio_mode !== undefined && cap.audio_mode !== null) {
    if (!AUDIO_MODES.includes(cap.audio_mode)) {
      addError(errors, `${path}.audio_mode`, `capabilities.audio_mode must be one of: ${AUDIO_MODES.join(", ")} (or null)`);
    }
  }
}

function validateAssetItem(errors, item, path) {
  if (!isPlainObject(item)) {
    addError(errors, path, "Asset item must be an object");
    return;
  }
  checkClosedKeys(errors, item, ASSET_ITEM_KEYS, path);

  if (!isNonEmptyString(item.id)) {
    addError(errors, `${path}.id`, "Asset id must be a non-empty string");
  }
  if (hasOwn(item, "name") && item.name !== undefined) {
    if (!isNonEmptyString(item.name)) {
      addError(errors, `${path}.name`, "Asset name, when provided, must be a non-empty string");
    }
  }
  if (!Array.isArray(item.invariants) || item.invariants.length < 1) {
    addError(errors, `${path}.invariants`, "Asset invariants must be a non-empty array of strings");
  } else {
    item.invariants.forEach((inv, idx) => {
      if (!isNonEmptyString(inv)) {
        addError(errors, `${path}.invariants[${idx}]`, "Each invariant must be a non-empty string");
      }
    });
  }

  if (!Array.isArray(item.state_timeline)) {
    addError(errors, `${path}.state_timeline`, "Asset state_timeline must be an array");
  } else {
    item.state_timeline.forEach((entry, idx) => {
      const ep = `${path}.state_timeline[${idx}]`;
      if (!isPlainObject(entry)) {
        addError(errors, ep, "state_timeline entry must be an object { at, state }");
        return;
      }
      checkClosedKeys(errors, entry, STATE_TIMELINE_KEYS, ep);
      if (!isNonEmptyString(entry.at)) {
        addError(errors, `${ep}.at`, "state_timeline.at must be a non-empty string");
      }
      if (!isNonEmptyString(entry.state)) {
        addError(errors, `${ep}.state`, "state_timeline.state must be a non-empty string");
      }
    });
  }

  if (!hasOwn(item, "voice_id") || (item.voice_id !== null && !isNonEmptyString(item.voice_id))) {
    addError(errors, `${path}.voice_id`, "Asset voice_id must be a non-empty string or null");
  }

  if (!isPlainObject(item.reference_authority)) {
    addError(errors, `${path}.reference_authority`, "Asset reference_authority must be an object mapping dimension -> single string");
  } else {
    for (const key of Object.getOwnPropertyNames(item.reference_authority)) {
      if (FORBIDDEN_PROTO_KEYS.has(key)) {
        addError(errors, `${path}.reference_authority.${key}`, `Forbidden key "${key}"`);
        continue;
      }
      const val = item.reference_authority[key];
      if (Array.isArray(val)) {
        addError(
          errors,
          `${path}.reference_authority.${key}`,
          `reference_authority.${key} must be a single primary reference string, not an array`,
        );
      } else if (!isNonEmptyString(val)) {
        addError(
          errors,
          `${path}.reference_authority.${key}`,
          `reference_authority.${key} must be a non-empty string`,
        );
      }
    }
  }
}

function validateLockedSourceObj(errors, ls, path) {
  if (!isPlainObject(ls)) {
    addError(errors, path, "locked_source must be an object");
    return;
  }
  checkClosedKeys(errors, ls, LOCKED_SOURCE_KEYS, path);

  if (!SOURCE_FORMATS.includes(ls.format)) {
    addError(errors, `${path}.format`, `locked_source.format must be one of: ${SOURCE_FORMATS.join(", ")}`);
  }
  if (hasOwn(ls, "source_file") && ls.source_file !== null && typeof ls.source_file !== "string") {
    addError(errors, `${path}.source_file`, "locked_source.source_file must be a string or null");
  }
  if (!isNonEmptyString(ls.baseline_hash) || !HEX_64_RE.test(ls.baseline_hash)) {
    addError(errors, `${path}.baseline_hash`, "locked_source.baseline_hash must be a 64-character SHA-256 hex string");
  }
  if (hasOwn(ls, "duration_policy") && !["reference", "strict"].includes(ls.duration_policy)) {
    addError(errors, `${path}.duration_policy`, "duration_policy must be reference or strict");
  }
  if (hasOwn(ls, "check_locked_copy") && typeof ls.check_locked_copy !== "boolean") {
    addError(errors, `${path}.check_locked_copy`, "locked_source.check_locked_copy must be a boolean");
  }
  if (!Array.isArray(ls.rows) || ls.rows.length < 1) {
    addError(errors, `${path}.rows`, "locked_source.rows must be a non-empty array");
  } else {
    const seenRowIds = new Set();
    ls.rows.forEach((row, idx) => {
      const rp = `${path}.rows[${idx}]`;
      if (!isPlainObject(row)) {
        addError(errors, rp, "Locked source row must be an object");
        return;
      }
      checkClosedKeys(errors, row, LOCKED_ROW_KEYS, rp);
      if (!isNonEmptyString(row.row_id)) {
        addError(errors, `${rp}.row_id`, "row_id must be a non-empty string");
      } else if (seenRowIds.has(row.row_id)) {
        addError(errors, `${rp}.row_id`, `Duplicate locked_source row_id "${row.row_id}"`);
      } else {
        seenRowIds.add(row.row_id);
      }
      if (typeof row.text !== "string") {
        addError(errors, `${rp}.text`, "row.text must be a string (may be empty for silent rows)");
      }
      if (hasOwn(row, "visual_note") && row.visual_note !== null && typeof row.visual_note !== "string") {
        addError(errors, `${rp}.visual_note`, "row.visual_note must be a string or null");
      }
      if (hasOwn(row, "translation") && row.translation !== null && typeof row.translation !== "string") {
        addError(errors, `${rp}.translation`, "row.translation must be a string or null");
      }
      const hasStart = hasOwn(row, "start_sec") && row.start_sec !== undefined;
      const hasEnd = hasOwn(row, "end_sec") && row.end_sec !== undefined;
      if (hasStart !== hasEnd) {
        addError(errors, rp, "row.start_sec and row.end_sec must be provided as a pair");
      } else if (hasStart && hasEnd) {
        if (!isFiniteNumber(row.start_sec) || row.start_sec < 0) {
          addError(errors, `${rp}.start_sec`, "row.start_sec must be a finite number >= 0");
        }
        if (!isFiniteNumber(row.end_sec) || row.end_sec <= 0) {
          addError(errors, `${rp}.end_sec`, "row.end_sec must be a finite number > 0");
        }
        if (isFiniteNumber(row.start_sec) && isFiniteNumber(row.end_sec) && row.end_sec <= row.start_sec) {
          addError(errors, rp, "row.end_sec must be strictly greater than row.start_sec");
        }
      }
      if (hasOwn(row, "duration_sec") && row.duration_sec !== undefined) {
        if (!isFiniteNumber(row.duration_sec) || row.duration_sec <= 0) {
          addError(errors, `${rp}.duration_sec`, "row.duration_sec must be a finite number > 0");
        } else if (hasStart && hasEnd && isFiniteNumber(row.start_sec) && isFiniteNumber(row.end_sec)) {
          if (Math.abs((row.end_sec - row.start_sec) - row.duration_sec) > 1e-6) {
            addError(errors, `${rp}.duration_sec`, "row.duration_sec must match end_sec - start_sec");
          }
        }
      }
    });
  }
}

function validateShotItem(errors, shot, idx) {
  const sp = `shots[${idx}]`;
  if (!isPlainObject(shot)) {
    addError(errors, sp, "Shot item must be an object");
    return;
  }
  checkClosedKeys(errors, shot, SHOT_KEYS, sp);

  if (!isNonEmptyString(shot.shot_id)) {
    addError(errors, `${sp}.shot_id`, "shot_id must be a non-empty string");
  }
  if (!isFiniteNumber(shot.duration_sec) || shot.duration_sec <= 0) {
    addError(errors, `${sp}.duration_sec`, "duration_sec must be a finite number > 0");
  }
  if (!isNonEmptyString(shot.shot_intent)) {
    addError(errors, `${sp}.shot_intent`, "shot_intent must be a non-empty string");
  }
  if (!Array.isArray(shot.in_frame_assets)) {
    addError(errors, `${sp}.in_frame_assets`, "in_frame_assets must be an array of asset ID strings");
  } else {
    shot.in_frame_assets.forEach((aid, aIdx) => {
      if (!isNonEmptyString(aid)) {
        addError(errors, `${sp}.in_frame_assets[${aIdx}]`, "Each in_frame_assets entry must be a non-empty string");
      }
    });
  }
  if (!isNonEmptyString(shot.keyframe_spec)) {
    addError(errors, `${sp}.keyframe_spec`, "keyframe_spec must be a non-empty string");
  }

  // motion_spec
  const mp = `${sp}.motion_spec`;
  if (!isPlainObject(shot.motion_spec)) {
    addError(errors, mp, "motion_spec must be an object");
  } else {
    const ms = shot.motion_spec;
    checkClosedKeys(errors, ms, MOTION_SPEC_KEYS, mp);
    for (const f of ["action_delta", "camera_move", "entry_state", "end_state", "continuation_mode"]) {
      if (!isNonEmptyString(ms[f])) {
        addError(errors, `${mp}.${f}`, `motion_spec.${f} must be a non-empty string`);
      }
    }
    if (!Number.isInteger(ms.action_beats) || ms.action_beats < 0) {
      addError(errors, `${mp}.action_beats`, "motion_spec.action_beats must be an integer >= 0");
    }
  }

  // dialogue
  if (!Array.isArray(shot.dialogue)) {
    addError(errors, `${sp}.dialogue`, "dialogue must be an array");
  } else {
    shot.dialogue.forEach((line, dIdx) => {
      const dp = `${sp}.dialogue[${dIdx}]`;
      if (!isPlainObject(line)) {
        addError(errors, dp, "Dialogue entry must be an object");
        return;
      }
      checkClosedKeys(errors, line, DIALOGUE_KEYS, dp);
      if (!isNonEmptyString(line.speaker)) {
        addError(errors, `${dp}.speaker`, "dialogue.speaker must be a non-empty string");
      }
      if (!isNonEmptyString(line.text)) {
        addError(errors, `${dp}.text`, "dialogue.text must be a non-empty string");
      }
      if (typeof line.is_off_frame !== "boolean") {
        addError(errors, `${dp}.is_off_frame`, "dialogue.is_off_frame must be a boolean");
      }
      if (typeof line.mouth_visible !== "boolean") {
        addError(errors, `${dp}.mouth_visible`, "dialogue.mouth_visible must be a boolean");
      }
      if (typeof line.delivery_cues !== "string") {
        addError(errors, `${dp}.delivery_cues`, "dialogue.delivery_cues must be a string");
      }
      if (hasOwn(line, "translation") && line.translation !== null && typeof line.translation !== "string") {
        addError(errors, `${dp}.translation`, "dialogue.translation must be a string or null");
      }
      if (hasOwn(line, "start_sec") && line.start_sec !== undefined) {
        if (!isFiniteNumber(line.start_sec) || line.start_sec < 0) {
          addError(errors, `${dp}.start_sec`, "dialogue.start_sec must be a finite number >= 0");
        }
      }
      if (hasOwn(line, "end_sec") && line.end_sec !== undefined) {
        if (!isFiniteNumber(line.end_sec) || line.end_sec <= 0) {
          addError(errors, `${dp}.end_sec`, "dialogue.end_sec must be a finite number > 0");
        }
      }
    });
  }

  // voiceover
  if (!hasOwn(shot, "voiceover")) {
    addError(errors, `${sp}.voiceover`, "voiceover is required (object or null)");
  } else if (shot.voiceover !== null) {
    const vp = `${sp}.voiceover`;
    if (!isPlainObject(shot.voiceover)) {
      addError(errors, vp, "voiceover must be an object or null");
    } else {
      const vo = shot.voiceover;
      checkClosedKeys(errors, vo, VOICEOVER_KEYS, vp);
      if (!isNonEmptyString(vo.text)) {
        addError(errors, `${vp}.text`, "voiceover.text must be a non-empty string (use voiceover: null for silent shots)");
      }
      if (hasOwn(vo, "start_sec") && vo.start_sec !== undefined) {
        if (!isFiniteNumber(vo.start_sec) || vo.start_sec < 0) {
          addError(errors, `${vp}.start_sec`, "voiceover.start_sec must be a finite number >= 0");
        }
      }
      if (hasOwn(vo, "end_sec") && vo.end_sec !== undefined) {
        if (!isFiniteNumber(vo.end_sec) || vo.end_sec <= 0) {
          addError(errors, `${vp}.end_sec`, "voiceover.end_sec must be a finite number > 0");
        }
      }
      if (hasOwn(vo, "source_row_ids") && vo.source_row_ids !== undefined) {
        if (!Array.isArray(vo.source_row_ids) || vo.source_row_ids.length < 1 || !vo.source_row_ids.every(isNonEmptyString)) {
          addError(errors, `${vp}.source_row_ids`, "voiceover.source_row_ids must be a non-empty array of strings");
        }
      }
      if (hasOwn(vo, "translation") && vo.translation !== null && typeof vo.translation !== "string") {
        addError(errors, `${vp}.translation`, "voiceover.translation must be a string or null");
      }
    }
  }

  if (typeof shot.sfx_ambience !== "string") {
    addError(errors, `${sp}.sfx_ambience`, "sfx_ambience must be a string");
  }
  if (typeof shot.music_cue !== "string") {
    addError(errors, `${sp}.music_cue`, "music_cue must be a string");
  }

  // overlays
  if (!Array.isArray(shot.overlays)) {
    addError(errors, `${sp}.overlays`, "overlays must be an array");
  } else {
    shot.overlays.forEach((ov, oIdx) => {
      const op = `${sp}.overlays[${oIdx}]`;
      if (!isPlainObject(ov)) {
        addError(errors, op, "Overlay entry must be an object");
        return;
      }
      checkClosedKeys(errors, ov, OVERLAY_KEYS, op);
      if (!isNonEmptyString(ov.text)) {
        addError(errors, `${op}.text`, "overlay.text must be a non-empty string");
      }
      if (hasOwn(ov, "x") && ov.x !== undefined) {
        if (!isFiniteNumber(ov.x) || ov.x < 0 || ov.x > 1) {
          addError(errors, `${op}.x`, "overlay.x must be a finite number in [0, 1]");
        }
      }
      if (hasOwn(ov, "y") && ov.y !== undefined) {
        if (!isFiniteNumber(ov.y) || ov.y < 0 || ov.y > 1) {
          addError(errors, `${op}.y`, "overlay.y must be a finite number in [0, 1]");
        }
      }
      if (hasOwn(ov, "translation") && ov.translation !== null && typeof ov.translation !== "string") {
        addError(errors, `${op}.translation`, "overlay.translation must be a string or null");
      }
    });
  }

  // Optional progressive fields
  if (hasOwn(shot, "start_sec") && shot.start_sec !== undefined) {
    if (!isFiniteNumber(shot.start_sec) || shot.start_sec < 0) {
      addError(errors, `${sp}.start_sec`, "shot.start_sec must be a finite number >= 0");
    }
  }
  if (hasOwn(shot, "end_sec") && shot.end_sec !== undefined) {
    if (!isFiniteNumber(shot.end_sec) || shot.end_sec <= 0) {
      addError(errors, `${sp}.end_sec`, "shot.end_sec must be a finite number > 0");
    }
  }
  if (hasOwn(shot, "source_row_ids") && shot.source_row_ids !== undefined) {
    if (!Array.isArray(shot.source_row_ids) || !shot.source_row_ids.every(isNonEmptyString)) {
      addError(errors, `${sp}.source_row_ids`, "shot.source_row_ids must be an array of non-empty strings");
    }
  }
  if (hasOwn(shot, "parent") && shot.parent !== null && !isNonEmptyString(shot.parent)) {
    addError(errors, `${sp}.parent`, "shot.parent must be a non-empty string or null");
  }
  if (hasOwn(shot, "head_handle_sec") && shot.head_handle_sec !== undefined) {
    if (!isFiniteNumber(shot.head_handle_sec) || shot.head_handle_sec < 0) {
      addError(errors, `${sp}.head_handle_sec`, "shot.head_handle_sec must be a finite number >= 0");
    }
  }
  if (hasOwn(shot, "tail_handle_sec") && shot.tail_handle_sec !== undefined) {
    if (!isFiniteNumber(shot.tail_handle_sec) || shot.tail_handle_sec < 0) {
      addError(errors, `${sp}.tail_handle_sec`, "shot.tail_handle_sec must be a finite number >= 0");
    }
  }
  for (const optStr of ["staging", "qa_watch", "motif"]) {
    if (hasOwn(shot, optStr) && shot[optStr] !== null && typeof shot[optStr] !== "string") {
      addError(errors, `${sp}.${optStr}`, `shot.${optStr} must be a string or null`);
    }
  }
  if (hasOwn(shot, "source_provenance") && shot.source_provenance !== undefined) {
    if (!SOURCE_PROVENANCES.includes(shot.source_provenance)) {
      addError(
        errors,
        `${sp}.source_provenance`,
        `shot.source_provenance must be one of: ${SOURCE_PROVENANCES.join(", ")}`,
      );
    }
  }
}

export function validateSchema(spec) {
  const errors = [];
  if (!isPlainObject(spec)) {
    addError(errors, "root", "Spec root must be a JSON object");
    return errors;
  }

  checkClosedKeys(errors, spec, TOP_LEVEL_KEYS, "root");

  if (spec.schema_version !== SCHEMA_VERSION) {
    addError(errors, "schema_version", `schema_version must be "${SCHEMA_VERSION}"`);
  }
  if (!isNonEmptyString(spec.title)) {
    addError(errors, "title", "title must be a non-empty string");
  }
  if (!ENTRY_MODES.includes(spec.entry_mode)) {
    addError(errors, "entry_mode", `entry_mode must be one of: ${ENTRY_MODES.join(", ")}`);
  }
  if (!MODES.includes(spec.mode)) {
    addError(errors, "mode", `mode must be one of: ${MODES.join(", ")}`);
  }
  if (!LANGUAGES.includes(spec.language)) {
    addError(errors, "language", `language must be one of: ${LANGUAGES.join(", ")}`);
  }
  if (!isNonEmptyString(spec.tone_anchor)) {
    addError(errors, "tone_anchor", "tone_anchor must be a non-empty string");
  }
  if (!isFiniteNumber(spec.target_duration_sec) || spec.target_duration_sec <= 0) {
    addError(errors, "target_duration_sec", "target_duration_sec must be a finite number > 0");
  }
  if (!isNonEmptyString(spec.aspect_ratio) || !ASPECT_RATIO_RE.test(spec.aspect_ratio.trim())) {
    addError(errors, "aspect_ratio", 'aspect_ratio must match "<w>:<h>" (e.g. "16:9", "9:16")');
  }
  if (!EDIT_PERMISSIONS.includes(spec.edit_permission)) {
    addError(errors, "edit_permission", `edit_permission must be one of: ${EDIT_PERMISSIONS.join(", ")}`);
  }
  if (!isNonEmptyString(spec.rejected_stock_solution)) {
    addError(errors, "rejected_stock_solution", "rejected_stock_solution must be a non-empty string");
  }

  // Entry mode conditional requirements
  if (spec.entry_mode === "from_scratch") {
    if (!isNonEmptyString(spec.hero_moment)) {
      addError(errors, "hero_moment", 'hero_moment is required and non-empty when entry_mode is "from_scratch"');
    }
    if (hasOwn(spec, "locked_source")) {
      addError(errors, "locked_source", 'locked_source is forbidden when entry_mode is "from_scratch"');
    }
    if (hasOwn(spec, "visual_spine") && spec.visual_spine !== null && !isNonEmptyString(spec.visual_spine)) {
      addError(errors, "visual_spine", "visual_spine, when provided, must be a non-empty string or null");
    }
  } else if (spec.entry_mode === "from_script") {
    if (!isNonEmptyString(spec.visual_spine)) {
      addError(errors, "visual_spine", 'visual_spine is required and non-empty when entry_mode is "from_script"');
    }
    if (!hasOwn(spec, "locked_source")) {
      addError(errors, "locked_source", 'locked_source is required when entry_mode is "from_script"');
    } else {
      validateLockedSourceObj(errors, spec.locked_source, "locked_source");
    }
    if (hasOwn(spec, "hero_moment") && spec.hero_moment !== null && !isNonEmptyString(spec.hero_moment)) {
      addError(errors, "hero_moment", "hero_moment, when provided, must be a non-empty string or null");
    }
  }

  // phase_hashes
  if (!isPlainObject(spec.phase_hashes)) {
    addError(errors, "phase_hashes", "phase_hashes must be an object");
  } else {
    checkClosedKeys(errors, spec.phase_hashes, PHASE_HASHES_KEYS, "phase_hashes");
    for (const p of ["concept", "assets", "shots"]) {
      if (!hasOwn(spec.phase_hashes, p)) {
        addError(errors, `phase_hashes.${p}`, `phase_hashes.${p} is required (64-hex string or null)`);
      } else {
        const val = spec.phase_hashes[p];
        if (val !== null && (!isNonEmptyString(val) || !HEX_64_RE.test(val))) {
          addError(errors, `phase_hashes.${p}`, `phase_hashes.${p} must be a 64-character SHA-256 hex string or null`);
        }
      }
    }
    if (!Array.isArray(spec.phase_hashes.retired_ids)) {
      addError(errors, "phase_hashes.retired_ids", "phase_hashes.retired_ids must be an array of strings");
    } else {
      const seenRet = new Set();
      spec.phase_hashes.retired_ids.forEach((rid, idx) => {
        if (!isNonEmptyString(rid)) {
          addError(errors, `phase_hashes.retired_ids[${idx}]`, "retired_ids entries must be non-empty strings");
        } else if (seenRet.has(rid)) {
          addError(errors, `phase_hashes.retired_ids[${idx}]`, `Duplicate retired shot id "${rid}"`);
        } else {
          seenRet.add(rid);
        }
      });
    }
  }

  // decision_log
  if (!Array.isArray(spec.decision_log)) {
    addError(errors, "decision_log", "decision_log must be an array");
  } else {
    spec.decision_log.forEach((entry, idx) => {
      const dp = `decision_log[${idx}]`;
      if (!isPlainObject(entry)) {
        addError(errors, dp, "decision_log entry must be an object");
        return;
      }
      checkClosedKeys(errors, entry, DECISION_LOG_KEYS, dp);
      if (!isNonEmptyString(entry.timestamp)) {
        addError(errors, `${dp}.timestamp`, "decision_log.timestamp must be a non-empty string");
      }
      if (!DECISION_PHASES.includes(entry.phase)) {
        addError(errors, `${dp}.phase`, `decision_log.phase must be one of: ${DECISION_PHASES.join(", ")}`);
      }
      if (!isNonEmptyString(entry.decision)) {
        addError(errors, `${dp}.decision`, "decision_log.decision must be a non-empty string");
      }
      if (!isNonEmptyString(entry.reason)) {
        addError(errors, `${dp}.reason`, "decision_log.reason must be a non-empty string");
      }
    });
  }

  // acks
  if (!Array.isArray(spec.acks)) {
    addError(errors, "acks", "acks must be an array");
  } else {
    spec.acks.forEach((ack, idx) => {
      const ap = `acks[${idx}]`;
      if (!isPlainObject(ack)) {
        addError(errors, ap, "acks entry must be an object");
        return;
      }
      checkClosedKeys(errors, ack, ACK_KEYS, ap);
      if (!isNonEmptyString(ack.rule_id)) {
        addError(errors, `${ap}.rule_id`, "acks.rule_id must be a non-empty string");
      }
      if (!isNonEmptyString(ack.target)) {
        addError(errors, `${ap}.target`, "acks.target must be a non-empty string");
      }
      if (!isNonEmptyString(ack.reason)) {
        addError(errors, `${ap}.reason`, "acks.reason must be a non-empty string");
      }
    });
  }

  // hook_variants (optional)
  if (hasOwn(spec, "hook_variants") && spec.hook_variants !== undefined) {
    if (!Array.isArray(spec.hook_variants)) {
      addError(errors, "hook_variants", "hook_variants must be an array");
    } else {
      const seenHookIds = new Set();
      spec.hook_variants.forEach((hv, idx) => {
        const hp = `hook_variants[${idx}]`;
        if (!isPlainObject(hv)) {
          addError(errors, hp, "hook_variants entry must be an object");
          return;
        }
        checkClosedKeys(errors, hv, HOOK_VARIANT_KEYS, hp);
        if (!isNonEmptyString(hv.id)) {
          addError(errors, `${hp}.id`, "hook_variants.id must be a non-empty string");
        } else if (seenHookIds.has(hv.id)) {
          addError(errors, `${hp}.id`, `Duplicate hook_variants id "${hv.id}"`);
        } else {
          seenHookIds.add(hv.id);
        }
        if (!isNonEmptyString(hv.label)) {
          addError(errors, `${hp}.label`, "hook_variants.label must be a non-empty string");
        }
        if (!isNonEmptyString(hv.opening_visual)) {
          addError(errors, `${hp}.opening_visual`, "hook_variants.opening_visual must be a non-empty string");
        }
        if (typeof hv.opening_line !== "string") {
          addError(errors, `${hp}.opening_line`, "hook_variants.opening_line must be a string");
        }
        if (hasOwn(hv, "translation") && hv.translation !== null && typeof hv.translation !== "string") {
          addError(errors, `${hp}.translation`, "hook_variants.translation must be a string or null");
        }
        if (hasOwn(hv, "target_hook_sec") && hv.target_hook_sec !== undefined) {
          if (!isFiniteNumber(hv.target_hook_sec) || hv.target_hook_sec <= 0) {
            addError(errors, `${hp}.target_hook_sec`, "hook_variants.target_hook_sec must be a finite number > 0");
          }
        }
      });
    }
  }

  // active_template (optional)
  if (hasOwn(spec, "active_template") && spec.active_template !== null && spec.active_template !== undefined) {
    if (!isPlainObject(spec.active_template)) {
      addError(errors, "active_template", "active_template must be null or { ref, params }");
    } else {
      checkClosedKeys(errors, spec.active_template, ACTIVE_TEMPLATE_KEYS, "active_template");
      if (!isNonEmptyString(spec.active_template.ref)) {
        addError(errors, "active_template.ref", "active_template.ref must be a non-empty string");
      }
      if (!isPlainObject(spec.active_template.params)) {
        addError(errors, "active_template.params", "active_template.params must be a plain object");
      } else {
        scanProtoKeysDeep(errors, spec.active_template.params, "active_template.params");
      }
    }
  }

  // template_data (optional)
  if (hasOwn(spec, "template_data") && spec.template_data !== null && spec.template_data !== undefined) {
    if (!isPlainObject(spec.template_data)) {
      addError(errors, "template_data", "template_data must be null or a plain object");
    } else {
      scanProtoKeysDeep(errors, spec.template_data, "template_data");
    }
  }

  // safe_zones (optional)
  if (hasOwn(spec, "safe_zones") && spec.safe_zones !== null && spec.safe_zones !== undefined) {
    validateSafeZonesObj(errors, spec.safe_zones, "safe_zones");
  }

  // capabilities (optional)
  if (hasOwn(spec, "capabilities") && spec.capabilities !== null && spec.capabilities !== undefined) {
    validateCapabilitiesObj(errors, spec.capabilities, "capabilities");
  }

  // asset_bible
  if (!isPlainObject(spec.asset_bible)) {
    addError(errors, "asset_bible", "asset_bible must be an object { characters, locations, props }");
  } else {
    checkClosedKeys(errors, spec.asset_bible, ASSET_BIBLE_KEYS, "asset_bible");
    for (const group of ["characters", "locations", "props"]) {
      if (!Array.isArray(spec.asset_bible[group])) {
        addError(errors, `asset_bible.${group}`, `asset_bible.${group} must be an array`);
      } else {
        spec.asset_bible[group].forEach((item, idx) => {
          validateAssetItem(errors, item, `asset_bible.${group}[${idx}]`);
        });
      }
    }
  }

  // shots
  if (!Array.isArray(spec.shots) || spec.shots.length < 1) {
    addError(errors, "shots", "shots must be a non-empty array");
  } else {
    spec.shots.forEach((shot, idx) => validateShotItem(errors, shot, idx));
  }

  return errors;
}
