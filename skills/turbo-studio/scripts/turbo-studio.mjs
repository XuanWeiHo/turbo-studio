#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { detectStalePhases, lockStatus, refreshLock, stampPhases } from "./lib/hashes.mjs";
import { IngestError, ingestFile } from "./lib/ingest.mjs";
import { checkRenderDrift, renderSpecMarkdown } from "./lib/render.mjs";
import { TemplateError, compileTemplate, inspectTemplate, loadTemplate } from "./lib/template-loader.mjs";
import { validateForRender, validateSpec } from "./lib/validate.mjs";

import { checkCritic, createDraft, criticPacket } from "./lib/workflow.mjs";

class CliError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "CliError";
    this.code = code;
  }
}

const HELP_TEXT = `turbo-studio CLI — Zero-dependency AIGC video script & production spec engine

Usage:
  turbo-studio init [--from <raw-or-locked-file> | --duration <seconds> [--shot-sec <seconds>]] [--title <title>] [--language zh|en|bilingual] [--mode dramatic|commercial_info|hybrid] [--aspect <w:h>] [ingest column flags] --out <spec.json> [--json]
  turbo-studio critic pack <spec.json> --brief <brief.txt> --out <packet.json> [--json]
  turbo-studio critic check <packet.json> <critic-report.md> [--json]
  turbo-studio validate <spec.json> [--json]
  turbo-studio render <spec.json> [--out <spec.md>] [--check] [--json]
  turbo-studio template inspect --template <name-or-path> [--json]
  turbo-studio template compile --template <name-or-path> [--params <json> | --params-file <file>] [--json]
  turbo-studio ingest <file> [--format auto|text|srt|csv|md-table|rows-json] [--vo-col <name>] [--translation-col <name>] [--visual-col <name>] [--duration-col <name>] [--out <file>] [--json]
  turbo-studio stamp <spec.json> [--migrate-acks] [--phase concept|assets|shots] [--refresh-lock --reason <why>] [--json]
  turbo-studio selftest [--json]

Exit codes:
  0  Pass
  1  L1 hard error / unacknowledged L2 review / render --check drift / selftest failure
  2  CLI argument, I/O, JSON parse, or template contract error
`;

function canonicalPathKey(p) {
  const resolved = path.resolve(p);
  let target = resolved;
  try {
    target = fs.realpathSync(resolved);
  } catch {
    // Path may not exist yet; use resolved path.
  }
  return process.platform === "win32" ? target.toLowerCase() : target;
}

function assertDistinctPaths(inputPath, outputPath) {
  if (canonicalPathKey(inputPath) === canonicalPathKey(outputPath)) {
    throw new CliError(
      "OUTPUT_OVERWRITES_INPUT",
      `Refusing to overwrite input file with --out: ${path.resolve(outputPath)}`,
    );
  }
}

function atomicWriteFileSync(targetPath, content) {
  const abs = path.resolve(targetPath);
  const dir = path.dirname(abs);
  fs.mkdirSync(dir, { recursive: true });
  const suffix = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const tmpPath = path.join(dir, `.${path.basename(abs)}.tmp-${suffix}`);
  const lfContent = String(content).replace(/\r\n/g, "\n");
  try {
    fs.writeFileSync(tmpPath, lfContent, { encoding: "utf8" });
    fs.renameSync(tmpPath, abs);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // Ignore cleanup failure
    }
    throw new CliError("IO_ERROR", `Failed to write "${abs}": ${err.message}`);
  }
  return Buffer.byteLength(lfContent, "utf8");
}

function readJsonFile(filePath, label = "JSON file") {
  let raw;
  try {
    raw = fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, "");
  } catch (err) {
    throw new CliError("IO_ERROR", `Failed to read ${label} "${filePath}": ${err.message}`);
  }
  try {
    return JSON.parse(raw);
  } catch (err) {
    throw new CliError("JSON_PARSE_ERROR", `Failed to parse ${label} "${filePath}": ${err.message}`);
  }
}

function parseFlags(argv, spec) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === "--") {
      positionals.push(...argv.slice(i + 1));
      break;
    }
    if (token.startsWith("--")) {
      const eqIdx = token.indexOf("=");
      let name;
      let inlineVal = null;
      if (eqIdx !== -1) {
        name = token.slice(2, eqIdx);
        inlineVal = token.slice(eqIdx + 1);
      } else {
        name = token.slice(2);
      }
      const def = Object.hasOwn(spec, name) && spec[name];
      if (!def) {
        throw new CliError("UNKNOWN_FLAG", `Unknown option "--${name}"`);
      }
      if (def.type === "boolean") {
        if (inlineVal !== null) {
          throw new CliError("INVALID_FLAG", `Flag "--${name}" does not take a value`);
        }
        flags[name] = true;
      } else {
        if (inlineVal !== null) {
          flags[name] = inlineVal;
        } else {
          if (i + 1 >= argv.length || argv[i + 1].startsWith("--")) {
            throw new CliError("MISSING_FLAG_VALUE", `Flag "--${name}" requires a value`);
          }
          flags[name] = argv[++i];
        }
      }
    } else if (token === "-h") {
      flags.help = true;
    } else {
      positionals.push(token);
    }
  }
  return { positionals, flags };
}

const NOT_CHECKED_ITEMS = [
  "审美高低、情绪感染力与叙事创意（需人工与独立新鲜上下文 L3 盲审） / Aesthetics, emotional impact, and narrative originality (requires human judgment & fresh-context L3 review).",
  "商业主张、产品功能、数据指标与对比结论的事实真伪 / Factual accuracy of commercial claims, product specs, and comparisons.",
  "实际生成视频/静图的真实物理运动、五官一致性与跨镜视觉连续性 / Actual generated video/image motion, physical fidelity, face consistency, and cross-shot continuity.",
  "实机成片字幕的字号、字体渲染、对比度与平台 UI 真实裁切 / Final rendered subtitle legibility, contrast, and live platform UI cropping.",
  "真实配音的语调气口、音画同步与人物口型对位 / Actual voiceover tone/cadence, audio-video sync, and lip sync.",
];

function formatNotCheckedBlock() {
  return [
    "本脚本未检查的内容 / What this script did NOT check:",
    ...NOT_CHECKED_ITEMS.map((item) => `  - ${item}`),
  ].join("\n");
}

function formatValidationHuman(report, specPath) {
  const lines = [];
  lines.push(`[${report.ok ? "PASS" : "BLOCKED"}] ${specPath}`);
  lines.push(
    `Counts: hardErrors=${report.counts.hardErrors}, reviewRequired=${report.counts.reviewRequired}, acknowledged=${report.counts.acknowledged}, advisories=${report.counts.advisories}`,
  );
  lines.push(
    `Phases: concept=${report.phaseStatus.concept}, assets=${report.phaseStatus.assets}, shots=${report.phaseStatus.shots}${report.stalePhases.length ? ` (stale: ${report.stalePhases.join(", ")})` : ""}`,
  );
  if (report.hardErrors.length > 0) {
    lines.push("L1 Hard Errors:");
    for (const e of report.hardErrors) {
      lines.push(`  - [${e.rule_id}] ${e.target}: ${e.message}`);
    }
  }
  if (report.reviewRequired.length > 0) {
    lines.push("L2 Review Required:");
    for (const r of report.reviewRequired) {
      lines.push(`  - [${r.rule_id}] ${r.target}: ${r.message}`);
    }
  }
  if (report.advisories.length > 0) {
    lines.push("Advisories:");
    for (const a of report.advisories) {
      lines.push(`  - [${a.rule_id}] ${a.target}: ${a.message}`);
    }
  }
  lines.push(formatNotCheckedBlock());
  return lines.join("\n");
}

function emitJson(obj) {
  process.stdout.write(`${JSON.stringify(obj, null, 2)}\n`);
}

async function handleValidate(rest) {
  const { positionals, flags } = parseFlags(rest, {
    json: { type: "boolean" },
    help: { type: "boolean" },
  });
  if (flags.help) {
    process.stdout.write(HELP_TEXT);
    return 0;
  }
  if (positionals.length !== 1) {
    throw new CliError("INVALID_ARGS", "Usage: turbo-studio validate <spec.json> [--json]");
  }
  const specPath = path.resolve(positionals[0]);
  const spec = readJsonFile(specPath, "spec.json");
  const report = await validateSpec(spec, { baseDir: path.dirname(specPath) });
  const exitCode = report.ok ? 0 : 1;

  if (flags.json) {
    emitJson({ command: "validate", ok: report.ok, exitCode, specPath, report, notChecked: NOT_CHECKED_ITEMS });
  } else {
    process.stdout.write(`${formatValidationHuman(report, specPath)}\n`);
  }
  return exitCode;
}

async function handleRender(rest) {
  const { positionals, flags } = parseFlags(rest, {
    out: { type: "string" },
    check: { type: "boolean" },
    json: { type: "boolean" },
    help: { type: "boolean" },
  });
  if (flags.help) {
    process.stdout.write(HELP_TEXT);
    return 0;
  }
  if (positionals.length !== 1) {
    throw new CliError("INVALID_ARGS", "Usage: turbo-studio render <spec.json> [--out <spec.md>] [--check] [--json]");
  }
  const specPath = path.resolve(positionals[0]);
  const outPath = flags.out
    ? path.resolve(flags.out)
    : path.join(path.dirname(specPath), "spec.md");

  assertDistinctPaths(specPath, outPath);

  const spec = readJsonFile(specPath, "spec.json");
  const { report, templateSection } = await validateForRender(spec, { baseDir: path.dirname(specPath) });
  const markdown = renderSpecMarkdown(spec, report, templateSection);

  if (flags.check) {
    let diskContent = null;
    let missingFile = false;
    try {
      diskContent = fs.readFileSync(outPath, "utf8");
    } catch (err) {
      if (err && err.code === "ENOENT") {
        missingFile = true;
      } else {
        throw new CliError("IO_ERROR", `Failed to read "${outPath}": ${err.message}`);
      }
    }

    const drift = missingFile
      ? {
          inSync: false,
          expectedBytes: Buffer.byteLength(markdown, "utf8"),
          actualBytes: 0,
          firstDiffLine: 1,
          diffPreview: `Rendered file does not exist: ${outPath}`,
        }
      : checkRenderDrift(diskContent, markdown);

    const exitCode = drift.inSync ? 0 : 1;
    if (flags.json) {
      emitJson({
        command: "render",
        mode: "check",
        ok: drift.inSync,
        exitCode,
        specPath,
        outPath,
        inSync: drift.inSync,
        drift,
        report,
        notChecked: NOT_CHECKED_ITEMS,
      });
    } else if (drift.inSync) {
      process.stdout.write(
        `[IN_SYNC] ${outPath} matches rendered spec (${drift.expectedBytes} bytes).\n${formatNotCheckedBlock()}\n`,
      );
    } else {
      process.stdout.write(
        `[DRIFT] ${outPath} is out of sync: ${drift.diffPreview}\n${formatNotCheckedBlock()}\n`,
      );
    }
    return exitCode;
  }

  // Write rendered Markdown even in blocked state so directors can inspect diagnostics in spec.md.
  const bytesWritten = atomicWriteFileSync(outPath, markdown);
  const exitCode = report.ok ? 0 : 1;
  if (flags.json) {
    emitJson({
      command: "render",
      mode: "write",
      ok: report.ok,
      exitCode,
      specPath,
      outPath,
      bytesWritten,
      report,
      notChecked: NOT_CHECKED_ITEMS,
    });
  } else {
    process.stdout.write(
      `[RENDERED:${report.ok ? "PASS" : "BLOCKED"}] ${outPath} (${bytesWritten} bytes)\n${formatValidationHuman(report, specPath)}\n`,
    );
  }
  return exitCode;
}

async function handleTemplate(rest) {
  const sub = rest[0];
  if (!sub || sub === "--help" || sub === "-h") {
    process.stdout.write(HELP_TEXT);
    return 0;
  }
  if (sub === "inspect") {
    const { positionals, flags } = parseFlags(rest.slice(1), {
      template: { type: "string" },
      json: { type: "boolean" },
      help: { type: "boolean" },
    });
    if (flags.help) {
      process.stdout.write(HELP_TEXT);
      return 0;
    }
    if (positionals.length > 0 || !flags.template) {
      throw new CliError("INVALID_ARGS", "Usage: turbo-studio template inspect --template <name-or-path> [--json]");
    }
    const info = await inspectTemplate(flags.template, { baseDir: process.cwd() });
    if (flags.json) {
      emitJson({ command: "template inspect", ok: true, exitCode: 0, ...info });
    } else {
      process.stdout.write(
        `Template: ${info.meta.id} (${info.meta.name} v${info.meta.version})\nPath: ${info.resolvedPath}\nDescription: ${info.meta.description}\nParams: ${Object.keys(info.paramsSchema).join(", ") || "(none)"}\nrenderSection: ${info.hasRenderSection ? "yes" : "no"}\n`,
      );
    }
    return 0;
  }

  if (sub === "compile") {
    const { positionals, flags } = parseFlags(rest.slice(1), {
      template: { type: "string" },
      params: { type: "string" },
      "params-file": { type: "string" },
      json: { type: "boolean" },
      help: { type: "boolean" },
    });
    if (flags.help) {
      process.stdout.write(HELP_TEXT);
      return 0;
    }
    if (positionals.length > 0 || !flags.template) {
      throw new CliError(
        "INVALID_ARGS",
        "Usage: turbo-studio template compile --template <name-or-path> [--params <json> | --params-file <file>] [--json]",
      );
    }
    if (flags.params !== undefined && flags["params-file"] !== undefined) {
      throw new CliError("INVALID_ARGS", "Use either --params or --params-file, not both");
    }

    let rawParams = {};
    if (flags.params !== undefined) {
      try {
        rawParams = JSON.parse(flags.params);
      } catch (err) {
        throw new CliError("JSON_PARSE_ERROR", `Failed to parse --params JSON: ${err.message}`);
      }
    } else if (flags["params-file"] !== undefined) {
      rawParams = readJsonFile(path.resolve(flags["params-file"]), "params file");
    }

    const loaded = await loadTemplate(flags.template, { baseDir: process.cwd() });
    const compiledBundle = compileTemplate(loaded, rawParams);
    if (flags.json) {
      emitJson({
        command: "template compile",
        ok: true,
        exitCode: 0,
        ref: loaded.ref,
        resolvedPath: loaded.resolvedPath,
        ...compiledBundle,
      });
    } else {
      process.stdout.write(`${JSON.stringify(compiledBundle, null, 2)}\n`);
    }
    return 0;
  }

  throw new CliError("UNKNOWN_SUBCOMMAND", `Unknown template subcommand "${sub}". Expected "inspect" or "compile".`);
}

const sourceFlags = {
  format: { type: "string" },
  "vo-col": { type: "string" },
  "translation-col": { type: "string" },
  "visual-col": { type: "string" },
  "duration-col": { type: "string" },
};

async function handleIngest(rest) {
  const { positionals, flags } = parseFlags(rest, {
    ...sourceFlags,
    out: { type: "string" },
    json: { type: "boolean" },
    help: { type: "boolean" },
  });
  if (flags.help) {
    process.stdout.write(HELP_TEXT);
    return 0;
  }
  if (positionals.length !== 1) {
    throw new CliError(
      "INVALID_ARGS",
      "Usage: turbo-studio ingest <file> [--format auto|text|srt|csv|md-table|rows-json] [--vo-col <name>] [--translation-col <name>] [--visual-col <name>] [--duration-col <name>] [--out <file>] [--json]",
    );
  }
  const inputPath = path.resolve(positionals[0]);
  const outPath = flags.out ? path.resolve(flags.out) : null;
  if (outPath) {
    assertDistinctPaths(inputPath, outPath);
  }

  const { format, locked_source, warnings } = ingestFile(inputPath, sourceOptions(flags));

  if (!flags.json) for (const warning of warnings) process.stderr.write(`[WARNING] ${warning}\n`);
  if (outPath) {
    atomicWriteFileSync(outPath, `${JSON.stringify(locked_source, null, 2)}\n`);
  }

  if (flags.json) {
    emitJson({
      command: "ingest",
      ok: true,
      exitCode: 0,
      inputPath,
      outPath,
      format,
      warnings,
      rowCount: locked_source.rows.length,
      locked_source,
    });
  } else if (outPath) {
    process.stdout.write(
      `[INGESTED] format=${format}, rows=${locked_source.rows.length}, baseline=${locked_source.baseline_hash.slice(0, 12)}... -> ${outPath}\n`,
    );
  } else {
    process.stdout.write(`${JSON.stringify(locked_source, null, 2)}\n`);
  }
  return 0;
}

function sourceOptions(flags) {
  return { format: flags.format ?? "auto", voCol: flags["vo-col"], translationCol: flags["translation-col"], visualCol: flags["visual-col"], durationCol: flags["duration-col"] };
}

function writeNewJson(out, value, inputs) {
  for (const input of inputs) assertDistinctPaths(input, out);
  if (fs.existsSync(out)) throw new CliError("OUTPUT_EXISTS", "Choose an unused output path: " + out);
  atomicWriteFileSync(out, JSON.stringify(value, null, 2) + "\n");
}

function readText(file) {
  try { return new TextDecoder("utf-8", { fatal: true }).decode(fs.readFileSync(file)); }
  catch (e) { throw new CliError("IO_ERROR", file + ": " + e.message); }
}

function handleInit(rest) {
  const string = { type: "string" };
  const { positionals, flags } = parseFlags(rest, {
    ...sourceFlags, from: string, duration: string, "shot-sec": string, title: string, language: string,
    mode: string, aspect: string, out: string, json: { type: "boolean" }, help: { type: "boolean" },
  });
  if (flags.help) { process.stdout.write(HELP_TEXT); return 0; }
  if (positionals.length || !flags.out || (!flags.from && Object.keys(sourceFlags).some(f => f in flags))) {
    throw new CliError("INVALID_ARGS", "init requires --out and optionally --from with ingest flags");
  }
  let locked, warnings = [];
  if (flags.from) {
    if (/\.json$/i.test(flags.from) && [undefined, "auto", "rows-json"].includes(flags.format)) {
      const input = readJsonFile(flags.from);
      if (input?.baseline_hash !== undefined || (input?.format && input?.rows && input?.check_locked_copy !== undefined)) locked = input;
      else if (input?.command === "ingest" && input.locked_source) locked = input.locked_source;
    }
    if (locked && lockStatus(locked) === "legacy") warnings.push("LEGACY_LOCK: compare translations with the original before refreshing the baseline.");
    if (!locked) ({ locked_source: locked, warnings } = ingestFile(flags.from, sourceOptions(flags)));
  }
  let spec;
  try {
    spec = createDraft({
      ...flags,
      duration: flags.duration === undefined ? undefined : Number(flags.duration),
      shotSec: flags["shot-sec"] === undefined ? undefined : Number(flags["shot-sec"]),
      locked,
    });
  } catch (e) { throw new CliError("INVALID_DRAFT", e.message); }
  writeNewJson(flags.out, spec, flags.from ? [flags.from] : []);
  if (flags.json) emitJson({ command: "init", ok: true, exitCode: 0, draft: true, outPath: path.resolve(flags.out),
    entry_mode: spec.entry_mode, shotCount: spec.shots.length, warnings });
  else {
    for (const warning of warnings) process.stderr.write("[WARNING] " + warning + "\n");
    process.stdout.write("[DRAFT] " + flags.out + " — replace TODOs, review timing, then validate.\n");
  }
  return 0;
}

async function handleCritic([sub, ...rest]) {
  if (!sub || sub === "--help" || sub === "-h") { process.stdout.write(HELP_TEXT); return 0; }
  const { positionals: args, flags } = parseFlags(rest, {
    ...(sub === "pack" ? { brief: { type: "string" }, out: { type: "string" } } : {}),
    json: { type: "boolean" }, help: { type: "boolean" },
  });
  if (flags.help) { process.stdout.write(HELP_TEXT); return 0; }
  let result;
  if (sub === "pack" && args.length === 1 && flags.brief && flags.out) {
    const spec = readJsonFile(args[0]);
    const report = await validateSpec(spec, { baseDir: path.dirname(path.resolve(args[0])) });
    if (!report.ok) {
      result = { ok: false, errors: ["Resolve L1/L2 findings before packing. Run validate for details."] };
    } else {
      const brief = readText(flags.brief);
      if (!brief.trim()) throw new CliError("INVALID_ARGS", "Empty brief");
      const packet = criticPacket(spec, brief);
      writeNewJson(flags.out, packet, [args[0], flags.brief]);
      result = { ok: true, packet_id: packet.packet_id, outPath: path.resolve(flags.out) };
    }
  } else if (sub === "check" && args.length === 2) {
    const packet = readJsonFile(args[0]);
    const markdown = readText(args[1]);
    try { result = checkCritic(packet, markdown); }
    catch (e) { throw new CliError("INVALID_PACKET", e.message); }
  } else throw new CliError("INVALID_ARGS", "Use critic pack <spec> --brief <file> --out <packet> or critic check <packet> <report>");
  const exitCode = result.ok ? 0 : 1;
  if (flags.json) emitJson({ command: "critic " + sub, exitCode, ...result });
  else process.stdout.write(result.ok ? "[PASS] " + (result.outPath ?? "Receipt structure verified") + "\n" : result.errors.join("\n") + "\n");
  return exitCode;
}

async function handleStamp(rest) {
  const { positionals, flags } = parseFlags(rest, {
    phase: { type: "string" },
    "migrate-acks": { type: "boolean" },
    "refresh-lock": { type: "boolean" },
    reason: { type: "string" },
    json: { type: "boolean" },
    help: { type: "boolean" },
  });
  if (flags.help) {
    process.stdout.write(HELP_TEXT);
    return 0;
  }
  if (positionals.length !== 1) {
    throw new CliError(
      "INVALID_ARGS",
      "Usage: turbo-studio stamp <spec.json> [--migrate-acks] [--phase concept|assets|shots] [--refresh-lock --reason <why>] [--json]",
    );
  }
  if (flags.phase !== undefined && !["concept", "assets", "shots"].includes(flags.phase)) {
    throw new CliError("INVALID_ARGS", `--phase must be one of: concept, assets, shots`);
  }
  if (flags["refresh-lock"] && (!flags.reason || !flags.reason.trim())) {
    throw new CliError("INVALID_ARGS", "--refresh-lock requires a non-empty --reason <why>");
  }
  if (flags.reason && !flags["refresh-lock"]) {
    throw new CliError("INVALID_ARGS", "--reason is only valid together with --refresh-lock");
  }

  const specPath = path.resolve(positionals[0]);
  let spec = readJsonFile(specPath, "spec.json");
  if (flags["migrate-acks"]) {
    const report = await validateSpec(spec, { baseDir: path.dirname(specPath) });
    if (!report.ok) {
      if (flags.json) emitJson({ command: "stamp", ok: false, exitCode: 1, report });
      else process.stdout.write(formatValidationHuman(report, specPath) + "\n");
      return 1;
    }
    spec.acks = report.acknowledged.map(({ rule_id, target, reason }) => ({ rule_id, target, reason }));
  }
  let refreshedLock = false;
  let stampedPhases = [];

  if (flags["refresh-lock"]) {
    try {
      spec = refreshLock(spec, flags.reason);
      refreshedLock = true;
    } catch (err) {
      throw new CliError("REFRESH_LOCK_ERROR", err.message);
    }
  }

  if (flags.phase) {
    stampedPhases = [flags.phase];
    spec = stampPhases(spec, stampedPhases);
  } else if (!flags["refresh-lock"]) {
    stampedPhases = ["concept", "assets", "shots"];
    spec = stampPhases(spec, stampedPhases);
  } else {
    const { phaseStatus } = detectStalePhases(spec);
    if (
      spec?.phase_hashes?.shots !== null &&
      spec?.phase_hashes?.shots !== undefined &&
      phaseStatus.concept !== "stale" &&
      phaseStatus.assets !== "stale" &&
      phaseStatus.shots === "stale"
    ) {
      stampedPhases = ["shots"];
      spec = stampPhases(spec, stampedPhases);
    }
  }

  atomicWriteFileSync(specPath, `${JSON.stringify(spec, null, 2)}\n`);

  const payload = {
    command: "stamp",
    ok: true,
    exitCode: 0,
    specPath,
    stampedPhases,
    refreshedLock,
    phase_hashes: spec.phase_hashes,
    baseline_hash: spec.locked_source?.baseline_hash ?? null,
  };
  if (flags.json) {
    emitJson(payload);
  } else {
    const parts = [];
    if (stampedPhases.length > 0) parts.push(`stamped phases: ${stampedPhases.join(", ")}`);
    if (refreshedLock) parts.push(`refreshed lock baseline: ${payload.baseline_hash?.slice(0, 12)}...`);
    process.stdout.write(`[STAMPED] ${specPath} (${parts.join("; ")})\n`);
  }
  return 0;
}

async function handleSelftest(rest) {
  const { positionals, flags } = parseFlags(rest, {
    json: { type: "boolean" },
    help: { type: "boolean" },
  });
  if (flags.help) {
    process.stdout.write(HELP_TEXT);
    return 0;
  }
  if (positionals.length > 0) {
    throw new CliError("INVALID_ARGS", "Usage: turbo-studio selftest [--json]");
  }
  let mod;
  try {
    mod = await import("./lib/selftest.mjs");
  } catch (err) {
    throw new CliError("SELFTEST_LOAD_ERROR", `Failed to load selftest.mjs: ${err.message}`);
  }
  if (typeof mod.runSelftest !== "function") {
    throw new CliError("SELFTEST_CONTRACT", "selftest.mjs must export runSelftest()");
  }
  const result = await mod.runSelftest();
  const exitCode = result?.ok ? 0 : 1;
  if (flags.json) {
    emitJson({
      command: "selftest",
      ok: Boolean(result?.ok),
      exitCode,
      passed: result?.passed ?? 0,
      failed: result?.failed ?? 0,
      total: result?.total ?? 0,
      cases: Array.isArray(result?.cases) ? result.cases : [],
    });
  } else {
    process.stdout.write(
      `[SELFTEST:${result?.ok ? "PASS" : "FAIL"}] ${result?.passed ?? 0}/${result?.total ?? 0} passed (${result?.failed ?? 0} failed)\n`,
    );
    if (Array.isArray(result?.cases)) {
      for (const c of result.cases) {
        if (!c.ok) {
          process.stdout.write(`  FAIL: ${c.name}${c.detail ? ` — ${c.detail}` : ""}\n`);
        }
      }
    }
  }
  return exitCode;
}

async function main() {
  const argv = process.argv.slice(2);
  const wantsJson = argv.includes("--json");
  const cmd = argv[0];
  let commandLabel = cmd ?? "help";
  if ((cmd === "template" || cmd === "critic") && argv[1] && !argv[1].startsWith("-")) {
    commandLabel = `template ${argv[1]}`;
  }

  if (!cmd || cmd === "--help" || cmd === "-h") {
    process.stdout.write(HELP_TEXT);
    process.exit(0);
  }

  try {
    let code;
    if (cmd === "init") code = handleInit(argv.slice(1));
    else if (cmd === "critic") code = await handleCritic(argv.slice(1));
    else if (cmd === "validate") {
      code = await handleValidate(argv.slice(1));
    } else if (cmd === "render") {
      code = await handleRender(argv.slice(1));
    } else if (cmd === "template") {
      code = await handleTemplate(argv.slice(1));
    } else if (cmd === "ingest") {
      code = await handleIngest(argv.slice(1));
    } else if (cmd === "stamp") {
      code = await handleStamp(argv.slice(1));
    } else if (cmd === "selftest") {
      code = await handleSelftest(argv.slice(1));
    } else {
      throw new CliError("UNKNOWN_COMMAND", `Unknown command "${cmd}". Run with --help for usage.`);
    }
    process.exitCode = code;
  } catch (err) {
    const errorCode = (err instanceof CliError || err instanceof IngestError || err instanceof TemplateError)
      ? err.code
      : "INTERNAL_ERROR";
    const message = err instanceof Error ? err.message : String(err);
    if (wantsJson) {
      emitJson({
        command: commandLabel,
        ok: false,
        exitCode: 2,
        error: { code: errorCode, message },
      });
    } else {
      process.stderr.write(`[ERROR:${errorCode}] ${message}\n`);
    }
    process.exitCode = 2;
  }
}

await main();
