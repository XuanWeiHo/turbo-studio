import fs from "node:fs";
import path from "node:path";
import { lockHash } from "./hashes.mjs";

export class IngestError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "IngestError";
    this.code = code;
  }
}

const VALID_FORMATS = new Set(["auto", "text", "srt", "csv", "md-table", "rows-json"]);

const VO_ALIASES = new Set([
  "vo", "voiceover", "voice_over", "voice-over", "narration", "script", "copy",
  "text", "dialogue", "line", "lines", "spoken", "audio_text",
  "口播定稿", "中文口播", "口播正文", "口播文案", "旁白定稿", "旁白文案", "中文旁白", "旁白", "口播", "文案", "台词", "解说", "解说词", "配音", "正文", "脚本正文", "旁白正文",
]);

const VISUAL_ALIASES = new Set([
  "visual", "visual_note", "visual-note", "visuals", "scene", "shot", "picture",
  "screen", "broll", "b-roll", "image", "frame_note",
  "画面参考", "参考画面", "画面建议", "画面内容", "视觉参考", "画面", "画面备注", "视觉", "镜头", "画面描述", "分镜", "场景", "画面说明", "视觉备注",
]);

const DURATION_ALIASES = new Set([
  "duration", "duration_sec", "dur", "sec", "seconds", "length",
  "预计时长", "参考时长", "建议时长", "预估时长", "镜头时长", "时长", "时长(秒)", "时长（秒）", "秒数", "秒", "时间长度",
]);

const START_ALIASES = new Set([
  "start", "start_sec", "start_time", "in", "tc_in", "开始", "开始时间", "入点",
]);

const END_ALIASES = new Set([
  "end", "end_sec", "end_time", "out", "tc_out", "结束", "结束时间", "出点",
]);

const TIMECODE_ALIASES = new Set([
  "timecode", "time_range", "time", "window", "tc", "range",
  "时间码", "起止时间", "时间段", "时段", "时间",
]);

const ROW_ID_ALIASES = new Set([
  "row_id", "id", "no", "num", "index", "seq", "row",
  "序号", "行号", "编号", "镜号",
]);

const TRANSLATION_ALIASES = new Set([
  "translation", "trans", "en", "zh", "subtitle_en", "subtitle_zh",
  "中文口播", "中文旁白", "英文口播", "英文旁白", "英文翻译", "译文", "翻译", "英文", "英文译文", "中文", "中文译文",
]);

const SRT_TIMECODE_LINE_RE = /^(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3})(?:\s+.*)?$/;
const SRT_INLINE_TAG_RE = /<\/?(?:i|b|u|font)(?:\s+[^>]*)?>|\{\\[a-zA-Z0-9]+[^}]*\}/gi;
const MD_BR_TAG_RE = /<br\s*\/?>/gi;
const MD_SEP_CELL_RE = /^:?-{3,}:?$/;
const INVISIBLE_INGEST_RE = /[\u00AD\u034F\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2062\uFEFF\u{E0000}-\u{E007F}]/gu;

function roundMs(sec) {
  return Math.round(sec * 1000) / 1000;
}

function formatRowId(index, total) {
  const width = total >= 100 ? 3 : 2;
  return `R${String(index + 1).padStart(width, "0")}`;
}

function normalizeHeader(h) {
  return String(h ?? "").trim().toLowerCase().replace(/\s*[（(]\s*(?:秒|s|sec)\s*[)）]$/, "").replace(/\s+/g, "_");
}

function normalizeHeaderRaw(h) {
  return String(h ?? "").trim().toLowerCase();
}

export function normalizeInputText(raw) {
  let text = String(raw ?? "");
  if (text.charCodeAt(0) === 0xfeff) {
    text = text.slice(1);
  }
  return text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

function parseClockToSec(token) {
  const s = String(token ?? "").trim();
  const hms = /^(\d{1,2}):(\d{2}):(\d{2})(?:[,.](\d{1,3}))?$/.exec(s);
  if (hms) {
    const hh = Number(hms[1]);
    const mm = Number(hms[2]);
    const ss = Number(hms[3]);
    const ms = hms[4] ? Number(hms[4].padEnd(3, "0")) : 0;
    if (mm >= 60 || ss >= 60) {
      throw new IngestError("INVALID_TIMECODE", `Invalid timecode "${s}": minutes/seconds out of range`);
    }
    return roundMs(hh * 3600 + mm * 60 + ss + ms / 1000);
  }
  const msShort = /^(\d{1,2}):(\d{2})(?:[,.](\d{1,3}))?$/.exec(s);
  if (msShort) {
    const mm = Number(msShort[1]);
    const ss = Number(msShort[2]);
    const ms = msShort[3] ? Number(msShort[3].padEnd(3, "0")) : 0;
    if (ss >= 60) {
      throw new IngestError("INVALID_TIMECODE", `Invalid timecode "${s}": seconds out of range`);
    }
    return roundMs(mm * 60 + ss + ms / 1000);
  }
  const numSec = /^(\d+(?:\.\d+)?)\s*(?:s|sec|secs|秒钟|秒)?$/i.exec(s);
  if (numSec) {
    const seconds = roundMs(Number(numSec[1]));
    return Number.isFinite(seconds) ? seconds : null;
  }
  return null;
}

function parseTimeRangeCell(cell) {
  const s = String(cell ?? "").trim();
  if (!s) return null;
  const arrowParts = s.split(/\s*(?:-->|->|~|～|—|–|至|到|-)\s*/);
  if (arrowParts.length === 2) {
    const a = parseClockToSec(arrowParts[0]);
    const b = parseClockToSec(arrowParts[1]);
    if (a !== null && b !== null) {
      if (b <= a) {
        throw new IngestError("INVALID_TIME_RANGE", `Time range "${s}" must have end > start`);
      }
      return { start_sec: a, end_sec: b };
    }
  }
  return null;
}

function parseDurationCell(cell, rowLabel, warnings) {
  const raw = String(cell).trim();
  const s = raw.replace(/^(?:约为|大?约|≈|~|around\b|about\b)\s*/i, "").replace(/\s*左右$/, "");
  // A clock or arrow explicitly marks an absolute window even in a duration column.
  const range = parseTimeRangeCell(s);
  if (range && /:|->/.test(s)) return range;
  const sec = range ? roundMs((range.start_sec + range.end_sec) / 2) : parseClockToSec(s);
  if (!Number.isFinite(sec) || sec <= 0 || range?.start_sec === 0) {
    throw new IngestError("INVALID_DURATION", `Invalid duration value "${raw}" at ${rowLabel}. Use a timecode column for absolute windows.`);
  }
  if (range || raw !== s) warnings.push(`${rowLabel}: "${raw}" interpreted as a reference duration of ${sec}s.`);
  return { duration_sec: sec };
}

export function parseCsv(rawText) {
  const text = normalizeInputText(rawText);
  const rows = [];
  let currentRow = [];
  let field = "";
  let inQuotes = false;
  let fieldStarted = false;
  let afterClosingQuote = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
          afterClosingQuote = true;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (afterClosingQuote && (ch === " " || ch === "\t")) {
      continue;
    }

    if (ch === '"' && (!fieldStarted || /^[ \t]+$/.test(field))) {
      field = "";
      inQuotes = true;
      fieldStarted = true;
      afterClosingQuote = false;
    } else if (ch === ",") {
      currentRow.push(field);
      field = "";
      fieldStarted = false;
      afterClosingQuote = false;
    } else if (ch === "\n") {
      currentRow.push(field);
      rows.push(currentRow);
      currentRow = [];
      field = "";
      fieldStarted = false;
      afterClosingQuote = false;
    } else {
      field += ch;
      fieldStarted = true;
      afterClosingQuote = false;
    }
  }

  if (inQuotes) {
    throw new IngestError("MALFORMED_CSV", "Unclosed quoted field in CSV input");
  }

  if (fieldStarted || currentRow.length > 0) {
    currentRow.push(field);
    rows.push(currentRow);
  }

  // Filter out completely blank trailing/empty rows
  return rows.filter((r) => r.some((cell) => cell.trim() !== ""));
}

function normalizeMdCell(rawCell) {
  return rawCell
    .replace(MD_BR_TAG_RE, "\n")
    .split("\n")
    .map((part) => part.trim())
    .join("\n")
    .trim();
}

function splitMdRow(line) {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);

  const cells = [];
  let cur = "";
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "\\" && s[i + 1] === "|") {
      cur += "|";
      i++;
    } else if (s[i] === "|") {
      cells.push(normalizeMdCell(cur));
      cur = "";
    } else {
      cur += s[i];
    }
  }
  cells.push(normalizeMdCell(cur));
  return cells;
}

function isMdSeparatorLine(line) {
  if (!line || !line.includes("|") || !line.includes("-")) return false;
  const cells = splitMdRow(line);
  return cells.length >= 1 && cells.every((c) => MD_SEP_CELL_RE.test(c.trim()));
}

function tableHeadersMatchVo(headers, voCol) {
  if (voCol !== undefined && voCol !== null && String(voCol).trim() !== "") {
    const wantRaw = normalizeHeaderRaw(voCol);
    const wantNorm = normalizeHeader(voCol);
    return headers.some((h) => normalizeHeaderRaw(h) === wantRaw || normalizeHeader(h) === wantNorm);
  }
  return headers.some((h) => VO_ALIASES.has(normalizeHeaderRaw(h)) || VO_ALIASES.has(normalizeHeader(h)));
}

export function parseMdTable(rawText, options = {}) {
  const lines = normalizeInputText(rawText).split("\n");
  const tables = [];
  let idx = 0;
  while (idx < lines.length - 1) {
    if (lines[idx].includes("|") && isMdSeparatorLine(lines[idx + 1])) {
      const header = splitMdRow(lines[idx]);
      const tableRows = [header];
      let endIdx = idx + 2;
      while (endIdx < lines.length) {
        const line = lines[endIdx].trim();
        if (!line || !line.includes("|")) break;
        const cells = splitMdRow(line);
        if (cells.some((c) => c.trim() !== "")) {
          tableRows.push(cells);
        }
        endIdx++;
      }
      tables.push(tableRows);
      idx = endIdx;
      continue;
    }
    idx++;
  }

  if (tables.length === 0) {
    throw new IngestError("MALFORMED_MD_TABLE", "No valid Markdown pipe table found");
  }
  if (tables.length === 1) {
    return tables[0];
  }
  const matched = tables.find((tbl) => tableHeadersMatchVo(tbl[0], options.voCol));
  return matched ?? tables[0];
}

export function parseSrt(rawText) {
  const text = normalizeInputText(rawText).trim();
  if (!text) {
    throw new IngestError("EMPTY_INPUT", "SRT input is empty");
  }
  const blocks = text.split(/\n\s*\n+/);
  const parsed = [];

  for (let b = 0; b < blocks.length; b++) {
    const lines = blocks[b].split("\n").map((l) => l.trimEnd());
    const nonEmpty = lines.filter((l) => l.trim() !== "");
    if (nonEmpty.length === 0) continue;

    let tcIdx = 0;
    if (/^\d+$/.test(nonEmpty[0].trim()) && nonEmpty.length >= 2) {
      tcIdx = 1;
    }
    const m = SRT_TIMECODE_LINE_RE.exec(nonEmpty[tcIdx].trim());
    if (!m) {
      throw new IngestError(
        "MALFORMED_SRT",
        `Invalid SRT timecode block #${b + 1}: "${nonEmpty[tcIdx]}"`,
      );
    }
    const startSec = parseClockToSec(m[1]);
    const endSec = parseClockToSec(m[2]);
    if (startSec === null || endSec === null || endSec <= startSec) {
      throw new IngestError(
        "MALFORMED_SRT",
        `Invalid SRT time range in block #${b + 1}: ${m[1]} --> ${m[2]}`,
      );
    }
    const bodyLines = nonEmpty.slice(tcIdx + 1);
    const body = bodyLines.join("\n").replace(SRT_INLINE_TAG_RE, "").trim();
    parsed.push({
      start_sec: startSec,
      end_sec: endSec,
      text: body,
    });
  }

  if (parsed.length === 0) {
    throw new IngestError("MALFORMED_SRT", "No valid SRT subtitle cues found");
  }

  return parsed.map((item, idx) => ({
    row_id: formatRowId(idx, parsed.length),
    text: item.text,
    start_sec: item.start_sec,
    end_sec: item.end_sec,
  }));
}

function findColumnIndex(headers, explicitName, aliasSet, flagName, claimed = null) {
  if (explicitName !== undefined && explicitName !== null && String(explicitName).trim() !== "") {
    const wantRaw = normalizeHeaderRaw(explicitName);
    const wantNorm = normalizeHeader(explicitName);
    const idx = headers.findIndex(
      (h) => normalizeHeaderRaw(h) === wantRaw || normalizeHeader(h) === wantNorm,
    );
    if (idx === -1) {
      throw new IngestError(
        "COLUMN_NOT_FOUND",
        `Column "${explicitName}" (${flagName}) not found. Available columns: ${headers.join(", ")}`,
      );
    }
    return idx;
  }
  return headers.findIndex((h, idx) => {
    if (claimed && claimed.has(idx)) return false;
    const raw = normalizeHeaderRaw(h);
    const norm = normalizeHeader(h);
    return aliasSet.has(raw) || aliasSet.has(norm);
  });
}

function tableToLockedRows(tableRows, options = {}) {
  if (!Array.isArray(tableRows) || tableRows.length < 2) {
    throw new IngestError("EMPTY_TABLE", "Table must include a header row and at least one data row");
  }
  const headers = tableRows[0].map((h) => h.trim());
  const dataRows = tableRows.slice(1);

  const claimed = new Set();
  // Explicit roles claim their columns before any automatic lookup.
  const roles = [
    ["vo", VO_ALIASES], ["visual", VISUAL_ALIASES], ["duration", DURATION_ALIASES],
    ["translation", TRANSLATION_ALIASES], ["start", START_ALIASES], ["end", END_ALIASES],
    ["timecode", TIMECODE_ALIASES], ["id", ROW_ID_ALIASES],
  ];
  const columns = {};
  for (const explicit of [true, false]) {
    for (const [role, aliases] of roles) {
      const name = options[role + "Col"];
      if (Boolean(name?.trim()) !== explicit) continue;
      const idx = findColumnIndex(headers, name, aliases, "--" + role + "-col", claimed);
      if (claimed.has(idx)) throw new IngestError("COLUMN_CONFLICT", "Each column can have only one role");
      if (idx >= 0) claimed.add(idx);
      columns[role] = idx;
    }
  }
  const { vo: voIdx, visual: visualIdx, duration: durationIdx, translation: transIdx,
    start: startIdx, end: endIdx, timecode: tcIdx, id: rowIdIdx } = columns;
  if (voIdx === -1) {
    throw new IngestError("VO_COLUMN_NOT_FOUND",
      `Could not identify voiceover column. Specify --vo-col. Available columns: ${headers.join(", ")}`);
  }

  const { warnings } = options;
  const width = dataRows.reduce((n, row) => Math.max(n, row.length), headers.length);
  for (let col = 0; col < width; col++) {
    if (claimed.has(col) || !dataRows.some(row => row[col]?.trim())) continue;
    warnings.push(`Unused column #${col + 1} "${headers[col] || "(unnamed)"}". Map it explicitly with --vo-col, --translation-col, --visual-col or --duration-col if needed.`);
  }
  const usedIds = new Set();
  const rows = [];

  for (let i = 0; i < dataRows.length; i++) {
    const cells = dataRows[i];
    const getCell = (idx) => (idx >= 0 && idx < cells.length ? String(cells[idx]).trim() : "");
    const voText = getCell(voIdx);
    const visualNote = visualIdx >= 0 ? getCell(visualIdx) : "";
    const durCell = durationIdx >= 0 ? getCell(durationIdx) : "";
    const startCell = startIdx >= 0 ? getCell(startIdx) : "";
    const endCell = endIdx >= 0 ? getCell(endIdx) : "";
    const tcCell = tcIdx >= 0 ? getCell(tcIdx) : "";
    const transCell = transIdx >= 0 ? getCell(transIdx) : "";
    const explicitId = rowIdIdx >= 0 ? getCell(rowIdIdx) : "";

    // Skip rows where every relevant cell is blank
    if (!voText && !visualNote && !durCell && !startCell && !endCell && !tcCell && !transCell) {
      continue;
    }

    const rowLabel = `table row ${i + 2}`;
    let rowId = explicitId || formatRowId(rows.length, dataRows.length);
    if (usedIds.has(rowId)) {
      throw new IngestError("DUPLICATE_ROW_ID", `Duplicate row_id "${rowId}" at ${rowLabel}`);
    }
    usedIds.add(rowId);

    const rowObj = {
      row_id: rowId,
      text: voText,
    };
    if (visualNote) rowObj.visual_note = visualNote;
    if (transCell) rowObj.translation = transCell;

    // Resolve explicit time constraints (start/end or timecode range or duration)
    if (startCell || endCell) {
      if (!startCell || !endCell) {
        throw new IngestError("INCOMPLETE_TIMECODE", `Both start and end time must be set at ${rowLabel}`);
      }
      const s = parseClockToSec(startCell);
      const e = parseClockToSec(endCell);
      if (s === null || e === null || e <= s) {
        throw new IngestError("INVALID_TIMECODE", `Invalid start/end time "${startCell}" - "${endCell}" at ${rowLabel}`);
      }
      rowObj.start_sec = s;
      rowObj.end_sec = e;
    }
    for (const [cell, isTimecode] of [[tcCell, true], [durCell, false]]) {
      if (!cell) continue;
      const parsed = (isTimecode && parseTimeRangeCell(cell)) || parseDurationCell(cell, rowLabel, warnings);
      for (const [key, value] of Object.entries(parsed)) {
        if (rowObj[key] !== undefined && rowObj[key] !== value) {
          throw new IngestError("DURATION_MISMATCH", `Conflicting ${key} values at ${rowLabel}`);
        }
        rowObj[key] = value;
      }
    }
    if (rowObj.duration_sec !== undefined && rowObj.start_sec !== undefined &&
        Math.abs(rowObj.end_sec - rowObj.start_sec - rowObj.duration_sec) > 1e-6) {
      warnings.push(`${rowLabel}: timecode takes precedence over reference duration ${rowObj.duration_sec}s.`);
      delete rowObj.duration_sec;
    }

    rows.push(rowObj);
  }

  if (rows.length === 0) {
    throw new IngestError("EMPTY_TABLE", "Table contained no non-empty script rows");
  }
  return rows;
}

function parseRowsJson(rawText) {
  let parsed;
  try {
    parsed = JSON.parse(normalizeInputText(rawText));
  } catch (err) {
    throw new IngestError("INVALID_JSON", `Failed to parse rows-json: ${err.message}`);
  }
  const rawRows = Array.isArray(parsed)
    ? parsed
    : (parsed && typeof parsed === "object" && Array.isArray(parsed.rows) ? parsed.rows : null);
  if (!rawRows || rawRows.length === 0) {
    throw new IngestError("INVALID_ROWS_JSON", "rows-json must be a non-empty array or an object with a non-empty rows array");
  }

  const usedIds = new Set();
  return rawRows.map((item, idx) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new IngestError("INVALID_ROWS_JSON", `Row at index ${idx} must be an object`);
    }
    for (const [key, value] of Object.entries(item)) {
      if (typeof value === "string") rejectInvisible(value, `rows[${idx}].${key}`);
    }
    const rowId = typeof item.row_id === "string" && item.row_id.trim()
      ? item.row_id.trim()
      : formatRowId(idx, rawRows.length);
    if (usedIds.has(rowId)) {
      throw new IngestError("DUPLICATE_ROW_ID", `Duplicate row_id "${rowId}" in rows-json`);
    }
    usedIds.add(rowId);

    if (typeof item.text !== "string") {
      throw new IngestError("INVALID_ROWS_JSON", `Row "${rowId}" must have a string "text" field`);
    }
    const rowObj = { row_id: rowId, text: item.text };
    if (item.visual_note !== undefined && item.visual_note !== null) {
      if (typeof item.visual_note !== "string") {
        throw new IngestError("INVALID_ROWS_JSON", `Row "${rowId}" visual_note must be a string`);
      }
      if (item.visual_note.trim() !== "") rowObj.visual_note = item.visual_note;
    }
    if (item.translation !== undefined && item.translation !== null) {
      if (typeof item.translation !== "string") {
        throw new IngestError("INVALID_ROWS_JSON", `Row "${rowId}" translation must be a string`);
      }
      if (item.translation.trim() !== "") rowObj.translation = item.translation;
    }

    const hasStart = item.start_sec !== undefined && item.start_sec !== null;
    const hasEnd = item.end_sec !== undefined && item.end_sec !== null;
    if (hasStart !== hasEnd) {
      throw new IngestError("INVALID_ROWS_JSON", `Row "${rowId}" start_sec and end_sec must be paired`);
    }
    if (hasStart && hasEnd) {
      if (typeof item.start_sec !== "number" || !Number.isFinite(item.start_sec) || item.start_sec < 0) {
        throw new IngestError("INVALID_ROWS_JSON", `Row "${rowId}" start_sec must be a finite number >= 0`);
      }
      if (typeof item.end_sec !== "number" || !Number.isFinite(item.end_sec) || item.end_sec <= item.start_sec) {
        throw new IngestError("INVALID_ROWS_JSON", `Row "${rowId}" end_sec must be > start_sec`);
      }
      rowObj.start_sec = item.start_sec;
      rowObj.end_sec = item.end_sec;
    }
    if (item.duration_sec !== undefined && item.duration_sec !== null) {
      if (typeof item.duration_sec !== "number" || !Number.isFinite(item.duration_sec) || item.duration_sec <= 0) {
        throw new IngestError("INVALID_ROWS_JSON", `Row "${rowId}" duration_sec must be a finite number > 0`);
      }
      if (hasStart && hasEnd && Math.abs((item.end_sec - item.start_sec) - item.duration_sec) > 1e-6) {
        throw new IngestError("INVALID_ROWS_JSON", `Row "${rowId}" duration_sec conflicts with start_sec/end_sec`);
      }
      rowObj.duration_sec = item.duration_sec;
    }
    return rowObj;
  });
}

function parsePlainText(rawText) {
  const text = normalizeInputText(rawText).trim();
  if (!text) {
    throw new IngestError("EMPTY_INPUT", "Text input is empty");
  }
  const hasBlankLines = /\n\s*\n/.test(text);
  const chunks = hasBlankLines
    ? text.split(/\n\s*\n+/).map((p) => p.trim()).filter(Boolean)
    : text.split("\n").map((l) => l.trim()).filter(Boolean);

  if (chunks.length === 0) {
    throw new IngestError("EMPTY_INPUT", "Text input contains no script lines");
  }
  // Never estimate or persist duration_sec/start_sec/end_sec for untimed plain text.
  return chunks.map((chunk, idx) => ({
    row_id: formatRowId(idx, chunks.length),
    text: chunk,
  }));
}

function looksLikeSrt(text) {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  for (let i = 0; i < Math.min(lines.length, 6); i++) {
    if (SRT_TIMECODE_LINE_RE.test(lines[i])) return true;
  }
  return false;
}

function looksLikeMdTable(text) {
  const lines = text.split("\n");
  for (let i = 0; i < lines.length - 1; i++) {
    if (lines[i].includes("|") && isMdSeparatorLine(lines[i + 1])) return true;
  }
  return false;
}

function detectFormat(text, filePath) {
  const ext = filePath ? path.extname(filePath).toLowerCase() : "";
  if (ext === ".srt") return "srt";
  if (ext === ".csv") return "csv";
  if (ext === ".json") return "rows-json";
  if (ext === ".md" || ext === ".markdown") {
    return looksLikeMdTable(text) ? "md-table" : "text";
  }
  if (looksLikeSrt(text)) return "srt";
  if (looksLikeMdTable(text)) return "md-table";
  return "text";
}

function rejectInvisible(text, label) {
  const hit = INVISIBLE_INGEST_RE.exec(text);
  INVISIBLE_INGEST_RE.lastIndex = 0;
  if (!hit) return;
  const lines = text.slice(0, hit.index).split("\n");
  const code = hit[0].codePointAt(0).toString(16).toUpperCase().padStart(4, "0");
  throw new IngestError("INVISIBLE_UNICODE",
    `${label}, line ${lines.length}, column ${[...lines.at(-1)].length + 1}: invisible U+${code}. Clean source manually.`);
}

export function ingestContent(rawText, options = {}) {
  const requestedFormat = options.format ?? "auto";
  if (!VALID_FORMATS.has(requestedFormat)) {
    throw new IngestError(
      "INVALID_FORMAT",
      `Unsupported format "${requestedFormat}". Expected one of: ${[...VALID_FORMATS].join(", ")}`,
    );
  }

  const normalized = normalizeInputText(rawText);
  rejectInvisible(normalized, options.sourceFile ?? "source");
  const warnings = [];
  const format = requestedFormat === "auto"
    ? detectFormat(normalized, options.sourceFile)
    : requestedFormat;

  let rows;
  if (format === "text") {
    rows = parsePlainText(normalized);
  } else if (format === "srt") {
    rows = parseSrt(normalized);
  } else if (format === "csv") {
    rows = tableToLockedRows(parseCsv(normalized), { ...options, warnings });
  } else if (format === "md-table") {
    rows = tableToLockedRows(parseMdTable(normalized, options), { ...options, warnings });
  } else if (format === "rows-json") {
    rows = parseRowsJson(normalized);
  } else {
    throw new IngestError("INVALID_FORMAT", `Unsupported format "${format}"`);
  }

  const lockedSource = {
    format,
    source_file: options.sourceFile ? path.basename(options.sourceFile) : null,
    baseline_hash: "",
    check_locked_copy: false,
    rows,
  };
  lockedSource.baseline_hash = lockHash(lockedSource);

  return { format, locked_source: lockedSource, warnings };
}

export function ingestFile(filePath, options = {}) {
  if (!filePath || typeof filePath !== "string") {
    throw new IngestError("MISSING_FILE", "Input file path is required");
  }
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".xlsx" || ext === ".xls") {
    throw new IngestError(
      "UNSUPPORTED_EXCEL",
      `Direct .xlsx/.xls reading is intentionally unsupported in zero-dependency CLI ("${path.basename(filePath)}"). Normalize upstream to .csv or rows-json first.`,
    );
  }

  let buf;
  try {
    buf = fs.readFileSync(filePath);
  } catch (err) {
    throw new IngestError("IO_ERROR", `Failed to read "${filePath}": ${err.message}`);
  }

  // Detect ZIP/OOXML (.xlsx) or OLE2 Compound Document (.xls) binary containers even if renamed
  if (buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) {
    throw new IngestError(
      "UNSUPPORTED_EXCEL",
      `Binary ZIP/OOXML archive detected ("${path.basename(filePath)}"). Convert spreadsheets to UTF-8 .csv or rows-json before ingesting.`,
    );
  }
  if (
    buf.length >= 8 &&
    buf[0] === 0xd0 &&
    buf[1] === 0xcf &&
    buf[2] === 0x11 &&
    buf[3] === 0xe0 &&
    buf[4] === 0xa1 &&
    buf[5] === 0xb1 &&
    buf[6] === 0x1a &&
    buf[7] === 0xe1
  ) {
    throw new IngestError(
      "UNSUPPORTED_EXCEL",
      `Binary OLE2 spreadsheet detected ("${path.basename(filePath)}"). Convert spreadsheets to UTF-8 .csv or rows-json before ingesting.`,
    );
  }
  if (buf.length >= 2 && ((buf[0] === 0xff && buf[1] === 0xfe) || (buf[0] === 0xfe && buf[1] === 0xff))) {
    throw new IngestError(
      "INVALID_ENCODING",
      `UTF-16 encoded file detected ("${path.basename(filePath)}"). Re-save as UTF-8 before ingesting.`,
    );
  }

  let rawText;
  try {
    rawText = new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    throw new IngestError(
      "INVALID_ENCODING",
      `Input file "${path.basename(filePath)}" is not valid UTF-8 (possible GBK/ANSI spreadsheet export). Re-save as UTF-8 before ingesting.`,
    );
  }
  return ingestContent(rawText, { ...options, sourceFile: filePath });
}
