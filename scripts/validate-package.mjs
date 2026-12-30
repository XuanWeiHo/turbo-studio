#!/usr/bin/env node
/**
 * turbo-studio static package health validator.
 * Zero third-party dependencies, Node.js 18+ pure ESM.
 *
 * Usage:
 *   node scripts/validate-package.mjs [--skill-dir <path>] [--json] [--help]
 *
 * Exit codes:
 *   0 - Package passed all static health checks
 *   1 - One or more package health checks failed
 *   2 - Bad CLI arguments
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_FILE = fileURLToPath(import.meta.url);
const SCRIPT_DIR = path.dirname(SCRIPT_FILE);
export const DEFAULT_SKILL_DIR = path.resolve(SCRIPT_DIR, '../skills/turbo-studio');

export const MAX_SKILL_MD_LINES = 300;
export const EXPECTED_SKILL_NAME = 'turbo-studio';

export const REQUIRED_FILES = [
  'SKILL.md',
  'LICENSE',
  'scripts/turbo-studio.mjs',
  'scripts/lib/hashes.mjs',
  'scripts/lib/schema.mjs',
  'scripts/lib/ingest.mjs',
  'scripts/lib/workflow.mjs',
  'scripts/lib/lock.mjs',
  'scripts/lib/review.mjs',
  'scripts/lib/validate.mjs',
  'scripts/lib/render.mjs',
  'scripts/lib/template-loader.mjs',
  'scripts/lib/selftest.mjs',
  'references/workflow-shift-left.md',
  'references/creative-elevation.md',
  'references/craft-and-aigc-pitfalls.md',
  'references/de-ai-slop-zh-en.md',
  'references/critic-rubric.md',
  'references/spec-schema.md',
  'templates/CONTRACT.md',
  'templates/_example.mjs',
];

const TEXT_EXTENSIONS = new Set([
  '.md',
  '.mjs',
  '.js',
  '.cjs',
  '.json',
  '.txt',
  '.csv',
  '.srt',
  '.yml',
  '.yaml',
]);

const JUNK_EXACT_NAMES = new Set([
  '.ds_store',
  'thumbs.db',
  'desktop.ini',
  '.git',
  '.svn',
  '.hg',
  'package-lock.json',
  'yarn.lock',
  'pnpm-lock.yaml',
  '.npmrc',
]);

const JUNK_SUFFIXES = [
  '.tmp',
  '.temp',
  '.bak',
  '.orig',
  '.swp',
  '.swo',
  '.log',
  '.pid',
  '~',
];

const JUNK_PREFIXES = ['~$', '.tmp-', '.staging-', '.sync-'];

const W012_CLI_SUBCOMMANDS = [
  { id: 'init', re: /\binit\b/i },
  { id: 'critic', re: /\bcritic\s+(?:pack|check)\b/i },
  { id: 'ingest', re: /\bingest\b/i },
  { id: 'validate', re: /\bvalidate\b/i },
  { id: 'stamp', re: /\bstamp\b/i },
  { id: 'render', re: /\brender\b/i },
  { id: 'selftest', re: /\bselftest\b/i },
  { id: 'template inspect', re: /\btemplate\s+inspect\b/i },
  { id: 'template compile', re: /\btemplate\s+compile\b/i },
];

const W012_SPOILER_PATTERNS = [
  {
    id: 'gate_or_step_number',
    re: /\b(?:gate|step|phase|stage)\s*[-:#]?\s*(?:\d+|[一二三四五六七八九十]+)\b/i,
    label: 'explicit Gate/Step/Phase/Stage numbering',
  },
  {
    id: 'zh_step_ordinal',
    re: /第\s*[一二三四五六七八九十0-9]+\s*[步阶关轮]/,
    label: 'Chinese step/stage ordinal (第一步/第X阶段/第X关/第X轮)',
  },
  {
    id: 'arrow_pipeline',
    re: /(?:->|→|=>|⇒|➜|⟶)/,
    label: 'pipeline arrow sequence (-> / → / =>)',
  },
  {
    id: 'zh_sequential_steps',
    re: /(?<![优原早事预抢率领最首])先[^，。；,.;]{1,30}[，,、]?\s*(?:(?<!不)再(?!次|现|生|造)|然后|接着|随后)/,
    label: 'Chinese sequential step phrasing (先…再/然后…)',
  },
  {
    id: 'zh_first_then_steps',
    re: /首先[^，。；,.;]{1,30}[，,、]?\s*(?:其次|再|然后|接着|最后)/,
    label: 'Chinese ordered step phrasing (首先…其次/最后…)',
  },
  {
    id: 'zh_ordered_execution',
    re: /依次(?:执行|完成|通过|运行|调用|进入|进行)/,
    label: 'Chinese sequential execution phrasing (依次执行/完成…)',
  },
  {
    id: 'en_first_then',
    re: /(?<!-)\bfirst\b[^.;]{1,40}\bthen\b/i,
    label: 'English sequential step phrasing (first ... then ...)',
  },
  {
    id: 'en_step_imperative',
    re: /\b(?:then|finally|next)\s+(?:run|call|execute|validate|stamp|render|inspect|compile|review)\b/i,
    label: 'English pipeline command sequence (then/finally run/validate/render...)',
  },
  {
    id: 'numbered_step_sequence',
    re: /(?:^|[\s，,；;（(])(?:1[\.、\)]|①)[^。；;]{1,45}(?:2[\.、\)]|②)/,
    label: 'inline numbered step list (1. ... 2. ... / ①...②...)',
  },
  {
    id: 'cli_invocation_leak',
    re: /(?:turbo-studio\.mjs|--(?:refresh-lock|check|template|params|selftest|json)\b)/i,
    label: 'internal CLI filename or flag leaked into description',
  },
  {
    id: 'layer_pipeline_leak',
    re: /\bL[123]\b[^，。；,.;]{0,18}\bL[123]\b/i,
    label: 'internal L1/L2/L3 verification layer pipeline leaked into description',
  },
];

function usageText() {
  return [
    'Usage: node scripts/validate-package.mjs [options]',
    '',
    'Options:',
    `  --skill-dir <path>  Skill directory to validate (default: ${DEFAULT_SKILL_DIR})`,
    '  --json              Emit machine-readable JSON report to stdout',
    '  -h, --help          Show this help text and exit 0',
    '',
    'Exit codes:',
    '  0  All package health checks passed',
    '  1  Validation failure',
    '  2  Invalid CLI arguments',
  ].join('\n');
}

export function parseArgs(argv) {
  let skillDir = DEFAULT_SKILL_DIR;
  let json = argv.includes('--json');
  let help = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json') {
      json = true;
    } else if (arg === '--help' || arg === '-h') {
      help = true;
    } else if (arg === '--skill-dir') {
      if (i + 1 >= argv.length || !argv[i + 1] || argv[i + 1].startsWith('--')) {
        return { error: 'Missing value for --skill-dir', json };
      }
      skillDir = path.resolve(argv[i + 1]);
      i += 1;
    } else if (arg.startsWith('--skill-dir=')) {
      const value = arg.slice('--skill-dir='.length);
      if (!value) {
        return { error: 'Empty value for --skill-dir', json };
      }
      skillDir = path.resolve(value);
    } else {
      return { error: `Unknown or unexpected argument: ${arg}`, json };
    }
  }

  return { skillDir, json, help, error: null };
}

function isSymlinkOrReparse(targetPath) {
  let st;
  try {
    st = fs.lstatSync(targetPath);
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      return { exists: false, isLink: false, stat: null };
    }
    throw err;
  }

  if (st.isSymbolicLink()) {
    return { exists: true, isLink: true, kind: 'symlink', stat: st };
  }

  const parent = path.dirname(targetPath);
  const base = path.basename(targetPath);
  if (parent !== targetPath && base && !base.includes('~')) {
    try {
      const realSelf = fs.realpathSync.native(targetPath);
      const realParent = fs.realpathSync.native(parent);
      const expected = path.join(realParent, base);
      const normSelf = path.normalize(realSelf);
      const normExpected = path.normalize(expected);
      const equal =
        process.platform === 'win32'
          ? normSelf.toLowerCase() === normExpected.toLowerCase()
          : normSelf === normExpected;
      if (!equal) {
        return { exists: true, isLink: true, kind: 'reparse_point', stat: st };
      }
    } catch {
      // Fall back to lstat result when realpath cannot resolve.
    }
  }

  return { exists: true, isLink: false, stat: st };
}

function isJunkEntryName(name) {
  const lower = name.toLowerCase();
  if (JUNK_EXACT_NAMES.has(lower)) {
    return true;
  }
  for (const suffix of JUNK_SUFFIXES) {
    if (lower.endsWith(suffix)) {
      return true;
    }
  }
  for (const prefix of JUNK_PREFIXES) {
    if (lower.startsWith(prefix)) {
      return true;
    }
  }
  if (/\.staging-|\.sync-tmp|\.backup(?:$|-)/i.test(lower)) {
    return true;
  }
  return false;
}

function isLikelyTextFile(relPath, buf) {
  const ext = path.extname(relPath).toLowerCase();
  if (TEXT_EXTENSIONS.has(ext)) {
    return true;
  }
  const sampleLen = Math.min(buf.length, 8192);
  for (let i = 0; i < sampleLen; i += 1) {
    if (buf[i] === 0x00) {
      return false;
    }
  }
  return true;
}

function countLines(text) {
  if (text.length === 0) {
    return 0;
  }
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const trimmedTrailing = normalized.endsWith('\n')
    ? normalized.slice(0, -1)
    : normalized;
  if (trimmedTrailing.length === 0) {
    return 1;
  }
  return trimmedTrailing.split('\n').length;
}

function stripInlineYamlComment(raw) {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (inDouble) {
      if (ch === '\\') {
        i += 1;
        continue;
      }
      if (ch === '"') {
        inDouble = false;
      }
    } else if (inSingle) {
      if (ch === "'" && raw[i + 1] === "'") {
        i += 1;
        continue;
      }
      if (ch === "'") {
        inSingle = false;
      }
    } else {
      if (ch === '"') {
        inDouble = true;
      } else if (ch === "'") {
        inSingle = true;
      } else if (ch === '#' && (i === 0 || /\s/.test(raw[i - 1]))) {
        return raw.slice(0, i).trimEnd();
      }
    }
  }
  return raw.trimEnd();
}

function decodeYamlScalar(rawTrimmed) {
  if (rawTrimmed.length === 0) {
    return { ok: true, value: '', quoted: false, hasEmbeddedNewline: false };
  }
  if (rawTrimmed.startsWith('"')) {
    if (rawTrimmed.length < 2 || !rawTrimmed.endsWith('"')) {
      return { ok: false, error: 'Unclosed double-quoted YAML scalar' };
    }
    const inner = rawTrimmed.slice(1, -1);
    let out = '';
    let hasEmbeddedNewline = false;
    for (let i = 0; i < inner.length; i += 1) {
      const ch = inner[i];
      if (ch === '\\') {
        if (i + 1 >= inner.length) {
          return { ok: false, error: 'Trailing backslash in double-quoted YAML scalar' };
        }
        const next = inner[i + 1];
        i += 1;
        if (next === 'n') {
          out += '\n';
          hasEmbeddedNewline = true;
        } else if (next === 'r') {
          out += '\r';
          hasEmbeddedNewline = true;
        } else if (next === 't') {
          out += '\t';
        } else if (next === '"' || next === '\\' || next === '/') {
          out += next;
        } else if (next === 'u' && /^[0-9A-Fa-f]{4}$/.test(inner.slice(i + 1, i + 5))) {
          const cp = parseInt(inner.slice(i + 1, i + 5), 16);
          const chDecoded = String.fromCharCode(cp);
          if (chDecoded === '\n' || chDecoded === '\r') {
            hasEmbeddedNewline = true;
          }
          out += chDecoded;
          i += 4;
        } else {
          return { ok: false, error: `Unsupported escape sequence \\${next} in YAML scalar` };
        }
      } else if (ch === '"') {
        return { ok: false, error: 'Unescaped double quote inside double-quoted YAML scalar' };
      } else {
        out += ch;
      }
    }
    return { ok: true, value: out, quoted: true, hasEmbeddedNewline };
  }

  if (rawTrimmed.startsWith("'")) {
    if (rawTrimmed.length < 2 || !rawTrimmed.endsWith("'")) {
      return { ok: false, error: 'Unclosed single-quoted YAML scalar' };
    }
    const inner = rawTrimmed.slice(1, -1);
    let out = '';
    for (let i = 0; i < inner.length; i += 1) {
      if (inner[i] === "'") {
        if (inner[i + 1] === "'") {
          out += "'";
          i += 1;
        } else {
          return { ok: false, error: 'Unescaped single quote inside single-quoted YAML scalar' };
        }
      } else {
        out += inner[i];
      }
    }
    return { ok: true, value: out, quoted: true, hasEmbeddedNewline: false };
  }

  return { ok: true, value: rawTrimmed, quoted: false, hasEmbeddedNewline: false };
}

function isBlockScalarHeader(trimmed) {
  return /^[|>](?:[+-]|\d|[+-]\d|\d[+-])?$/.test(trimmed);
}

function parseInlineFlowMap(rawTrimmed) {
  if (!rawTrimmed.startsWith('{') || !rawTrimmed.endsWith('}')) {
    return null;
  }
  const inner = rawTrimmed.slice(1, -1).trim();
  const map = {};
  if (!inner) {
    return { ok: true, value: map };
  }

  const parts = [];
  let current = '';
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < inner.length; i += 1) {
    const ch = inner[i];
    if (inDouble) {
      current += ch;
      if (ch === '\\' && i + 1 < inner.length) {
        current += inner[i + 1];
        i += 1;
      } else if (ch === '"') {
        inDouble = false;
      }
    } else if (inSingle) {
      current += ch;
      if (ch === "'" && inner[i + 1] === "'") {
        current += "'";
        i += 1;
      } else if (ch === "'") {
        inSingle = false;
      }
    } else {
      if (ch === '"') {
        inDouble = true;
        current += ch;
      } else if (ch === "'") {
        inSingle = true;
        current += ch;
      } else if (ch === ',') {
        parts.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
  }
  if (inSingle || inDouble) {
    return { ok: false, error: 'Unclosed quote in inline YAML mapping' };
  }
  if (current.trim()) {
    parts.push(current.trim());
  }

  for (const part of parts) {
    const m = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(part);
    if (!m) {
      return { ok: false, error: `Invalid inline YAML mapping entry: ${part}` };
    }
    const decoded = decodeYamlScalar(m[2].trim());
    if (!decoded.ok) {
      return { ok: false, error: decoded.error };
    }
    map[m[1]] = decoded.value;
  }
  return { ok: true, value: map };
}

function validateSkillFrontmatter(rawText, errors) {
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');
  const firstLine = lines[0]?.startsWith('\uFEFF') ? lines[0].slice(1) : lines[0];

  if (firstLine !== '---') {
    errors.push({
      code: 'FRONTMATTER_MISSING',
      file: 'SKILL.md',
      line: 1,
      message: 'SKILL.md must begin with YAML frontmatter delimiter "---" on line 1.',
    });
    return null;
  }

  let closingIdx = -1;
  for (let i = 1; i < lines.length; i += 1) {
    if (lines[i] === '---') {
      closingIdx = i;
      break;
    }
  }

  if (closingIdx === -1) {
    errors.push({
      code: 'FRONTMATTER_UNCLOSED',
      file: 'SKILL.md',
      line: 1,
      message: 'SKILL.md YAML frontmatter is missing its closing "---" delimiter.',
    });
    return null;
  }

  const fmLines = lines.slice(1, closingIdx);
  const fields = new Map();
  let descriptionLine = null;
  let descriptionIsMultiline = false;
  let descriptionValue = null;

  let i = 0;
  while (i < fmLines.length) {
    const lineNum = i + 2;
    const rawLine = fmLines[i];

    if (/^\s*$/.test(rawLine) || /^\s*#/.test(rawLine)) {
      i += 1;
      continue;
    }

    if (/^\t/.test(rawLine)) {
      errors.push({
        code: 'FRONTMATTER_SYNTAX',
        file: 'SKILL.md',
        line: lineNum,
        message: 'Tab indentation is forbidden in YAML frontmatter.',
      });
      i += 1;
      continue;
    }

    const topMatch = /^([A-Za-z0-9_-]+)\s*:(.*)$/.exec(rawLine);
    if (!topMatch) {
      errors.push({
        code: 'FRONTMATTER_SYNTAX',
        file: 'SKILL.md',
        line: lineNum,
        message: `Malformed YAML frontmatter line: ${rawLine.trim()}`,
      });
      i += 1;
      continue;
    }

    const key = topMatch[1];
    const restNoComment = stripInlineYamlComment(topMatch[2]).trim();

    if (fields.has(key)) {
      errors.push({
        code: 'FRONTMATTER_SYNTAX',
        file: 'SKILL.md',
        line: lineNum,
        message: `Duplicate top-level YAML key "${key}".`,
      });
    }

    if (key === 'description') {
      descriptionLine = lineNum;
      if (isBlockScalarHeader(restNoComment)) {
        descriptionIsMultiline = true;
        errors.push({
          code: 'W012_MULTILINE_DESCRIPTION',
          file: 'SKILL.md',
          line: lineNum,
          message: `W012 violation: frontmatter "description" must be a single-line scalar, not a YAML block scalar ("${restNoComment}").`,
        });
        const collected = [];
        i += 1;
        while (i < fmLines.length && (/^\s*$/.test(fmLines[i]) || /^\s+/.test(fmLines[i]))) {
          if (fmLines[i].trim()) {
            collected.push(fmLines[i].trim());
          }
          i += 1;
        }
        descriptionValue = collected.join(' ');
        fields.set(key, descriptionValue);
        continue;
      }

      // Check for indented continuation lines following description:
      const continuationLines = [];
      let j = i + 1;
      while (j < fmLines.length) {
        if (/^\s*$/.test(fmLines[j])) {
          // Only consume blank lines if another indented line follows
          let lookahead = j + 1;
          while (lookahead < fmLines.length && /^\s*$/.test(fmLines[lookahead])) {
            lookahead += 1;
          }
          if (lookahead < fmLines.length && /^\s+/.test(fmLines[lookahead])) {
            j += 1;
            continue;
          }
          break;
        }
        if (/^\s+/.test(fmLines[j])) {
          continuationLines.push(fmLines[j].trim());
          j += 1;
        } else {
          break;
        }
      }

      if (continuationLines.length > 0) {
        descriptionIsMultiline = true;
        errors.push({
          code: 'W012_MULTILINE_DESCRIPTION',
          file: 'SKILL.md',
          line: lineNum,
          message: 'W012 violation: frontmatter "description" spans multiple lines; it must fit on one physical line.',
        });
        const combined = [restNoComment, ...continuationLines].filter(Boolean).join(' ');
        descriptionValue = combined.replace(/^["']|["']$/g, '');
        fields.set(key, descriptionValue);
        i = j;
        continue;
      }

      const decoded = decodeYamlScalar(restNoComment);
      if (!decoded.ok) {
        errors.push({
          code: 'FRONTMATTER_SYNTAX',
          file: 'SKILL.md',
          line: lineNum,
          message: `Invalid YAML scalar for "description": ${decoded.error}`,
        });
        fields.set(key, null);
        i += 1;
        continue;
      }

      if (decoded.hasEmbeddedNewline || /[\r\n]/.test(decoded.value)) {
        descriptionIsMultiline = true;
        errors.push({
          code: 'W012_MULTILINE_DESCRIPTION',
          file: 'SKILL.md',
          line: lineNum,
          message: 'W012 violation: frontmatter "description" contains embedded newline escape characters.',
        });
      }

      descriptionValue = decoded.value;
      fields.set(key, descriptionValue);
      i += 1;
      continue;
    }

    // Handle block scalar on non-description keys cleanly
    if (isBlockScalarHeader(restNoComment)) {
      const collected = [];
      i += 1;
      while (i < fmLines.length && (/^\s*$/.test(fmLines[i]) || /^\s+/.test(fmLines[i]))) {
        collected.push(fmLines[i].trim());
        i += 1;
      }
      fields.set(key, collected.join('\n').trim());
      continue;
    }

    // Handle nested mapping or sequence when value is empty on the key line
    if (restNoComment === '') {
      const nested = {};
      const list = [];
      let isSeq = false;
      let hasChild = false;
      let childIndent = null;
      let lastSubKey = null;
      i += 1;
      while (i < fmLines.length) {
        const subRaw = fmLines[i];
        const subLineNum = i + 2;
        if (/^\s*$/.test(subRaw) || /^\s*#/.test(subRaw)) {
          i += 1;
          continue;
        }
        if (/^\t/.test(subRaw)) {
          errors.push({
            code: 'FRONTMATTER_SYNTAX',
            file: 'SKILL.md',
            line: subLineNum,
            message: 'Tab indentation is forbidden in YAML frontmatter.',
          });
          i += 1;
          continue;
        }
        const indentMatch = /^( +)/.exec(subRaw);
        if (!indentMatch) {
          break;
        }
        const indentLen = indentMatch[1].length;
        if (childIndent === null) {
          childIndent = indentLen;
        }
        hasChild = true;
        const trimmedSub = stripInlineYamlComment(subRaw.trim());

        // Deeper-indented lines belong to the previous nested sub-key (e.g. metadata.tags list)
        if (indentLen > childIndent && lastSubKey !== null) {
          if (trimmedSub.startsWith('- ')) {
            const itemDecoded = decodeYamlScalar(trimmedSub.slice(2).trim());
            if (!itemDecoded.ok) {
              errors.push({
                code: 'FRONTMATTER_SYNTAX',
                file: 'SKILL.md',
                line: subLineNum,
                message: `Invalid YAML sequence item under "${key}.${lastSubKey}": ${itemDecoded.error}`,
              });
            } else {
              if (!Array.isArray(nested[lastSubKey])) {
                nested[lastSubKey] = [];
              }
              nested[lastSubKey].push(itemDecoded.value);
            }
          }
          i += 1;
          continue;
        }

        if (trimmedSub.startsWith('- ') && Object.keys(nested).length === 0) {
          isSeq = true;
          const itemDecoded = decodeYamlScalar(trimmedSub.slice(2).trim());
          if (!itemDecoded.ok) {
            errors.push({
              code: 'FRONTMATTER_SYNTAX',
              file: 'SKILL.md',
              line: subLineNum,
              message: `Invalid YAML sequence item under "${key}": ${itemDecoded.error}`,
            });
          } else {
            list.push(itemDecoded.value);
          }
          i += 1;
          continue;
        }
        const subMatch = /^([A-Za-z0-9_-]+)\s*:(.*)$/.exec(trimmedSub);
        if (!subMatch) {
          errors.push({
            code: 'FRONTMATTER_SYNTAX',
            file: 'SKILL.md',
            line: subLineNum,
            message: `Invalid nested YAML entry under "${key}": ${trimmedSub}`,
          });
          i += 1;
          continue;
        }
        const subKey = subMatch[1];
        const subRest = subMatch[2].trim();
        lastSubKey = subKey;
        const subDecoded = decodeYamlScalar(subRest);
        if (!subDecoded.ok) {
          errors.push({
            code: 'FRONTMATTER_SYNTAX',
            file: 'SKILL.md',
            line: subLineNum,
            message: `Invalid YAML scalar for "${key}.${subKey}": ${subDecoded.error}`,
          });
        } else {
          nested[subKey] = subDecoded.value;
        }
        i += 1;
      }
      fields.set(key, hasChild ? (isSeq ? list : nested) : '');
      continue;
    }

    // Inline flow mapping (e.g. metadata: { version: "1.0.0" })
    const flowMap = parseInlineFlowMap(restNoComment);
    if (flowMap) {
      if (!flowMap.ok) {
        errors.push({
          code: 'FRONTMATTER_SYNTAX',
          file: 'SKILL.md',
          line: lineNum,
          message: `Invalid inline YAML mapping for "${key}": ${flowMap.error}`,
        });
      } else {
        fields.set(key, flowMap.value);
      }
      i += 1;
      continue;
    }

    const decoded = decodeYamlScalar(restNoComment);
    if (!decoded.ok) {
      errors.push({
        code: 'FRONTMATTER_SYNTAX',
        file: 'SKILL.md',
        line: lineNum,
        message: `Invalid YAML scalar for "${key}": ${decoded.error}`,
      });
    } else {
      fields.set(key, decoded.value);
    }
    i += 1;
  }

  const name = fields.get('name');
  if (typeof name !== 'string' || name !== EXPECTED_SKILL_NAME) {
    errors.push({
      code: 'FRONTMATTER_NAME_INVALID',
      file: 'SKILL.md',
      line: 1,
      message: `Frontmatter "name" must be "${EXPECTED_SKILL_NAME}", got ${JSON.stringify(name ?? null)}.`,
    });
  }

  if (typeof descriptionValue !== 'string' || descriptionValue.trim().length === 0) {
    if (!descriptionIsMultiline) {
      errors.push({
        code: 'FRONTMATTER_DESCRIPTION_MISSING',
        file: 'SKILL.md',
        line: descriptionLine ?? 1,
        message: 'Frontmatter "description" must be a non-empty single-line string.',
      });
    }
  } else {
    checkW012WorkflowSpoilers(descriptionValue, descriptionLine ?? 1, errors);
  }

  const metadata = fields.get('metadata');
  const version =
    metadata && typeof metadata === 'object' && !Array.isArray(metadata)
      ? metadata.version
      : null;
  if (
    typeof version !== 'string' ||
    !/^\d+\.\d+(?:\.\d+)?(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(version.trim())
  ) {
    errors.push({
      code: 'FRONTMATTER_VERSION_INVALID',
      file: 'SKILL.md',
      line: 1,
      message: `Frontmatter "metadata.version" must be a valid version string (e.g. "1.0.0"), got ${JSON.stringify(version ?? null)}.`,
    });
  }

  const licenseVal = fields.get('license');
  const disableModelInvocation = fields.get('disable-model-invocation');

  return {
    name: typeof name === 'string' ? name : null,
    description: typeof descriptionValue === 'string' ? descriptionValue : null,
    version: typeof version === 'string' ? version : null,
    license: typeof licenseVal === 'string' && licenseVal.trim() ? licenseVal.trim() : null,
    disable_model_invocation:
      disableModelInvocation === 'true'
        ? true
        : disableModelInvocation === 'false'
          ? false
          : null,
  };
}

export function checkW012WorkflowSpoilers(description, lineNum, errors) {
  const flat = description.replace(/[\r\n]+/g, ' ');

  for (const rule of W012_SPOILER_PATTERNS) {
    const match = rule.re.exec(flat);
    if (match) {
      errors.push({
        code: 'W012_WORKFLOW_SPOILER',
        file: 'SKILL.md',
        line: lineNum,
        message: `W012 violation (${rule.id}): frontmatter "description" leaks workflow steps (${rule.label}: "${match[0]}"). Keep description strictly to trigger conditions and scope.`,
      });
    }
  }

  const matchedSubcommands = W012_CLI_SUBCOMMANDS.filter((item) => item.re.test(flat)).map(
    (item) => item.id,
  );
  if (matchedSubcommands.length >= 2) {
    errors.push({
      code: 'W012_WORKFLOW_SPOILER',
      file: 'SKILL.md',
      line: lineNum,
      message: `W012 violation (cli_pipeline_sequence): frontmatter "description" mentions multiple internal CLI subcommands (${matchedSubcommands.join(', ')}). Keep description strictly to trigger conditions.`,
    });
  }
}

function stripInlineCodeSpans(line) {
  let out = '';
  let i = 0;
  while (i < line.length) {
    if (line[i] === '`') {
      let ticks = 1;
      while (i + ticks < line.length && line[i + ticks] === '`') {
        ticks += 1;
      }
      const fence = '`'.repeat(ticks);
      const closeIdx = line.indexOf(fence, i + ticks);
      if (closeIdx !== -1) {
        out += ' '.repeat(closeIdx + ticks - i);
        i = closeIdx + ticks;
        continue;
      }
      out += fence;
      i += ticks;
      continue;
    }
    out += line[i];
    i += 1;
  }
  return out;
}

function extractMarkdownLinks(rawText) {
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');
  const links = [];

  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;

  for (let idx = 0; idx < lines.length; idx += 1) {
    const lineNum = idx + 1;
    const rawLine = lines[idx];

    const fenceMatch = /^\s{0,3}(`{3,}|~{3,})/.exec(rawLine);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      if (!inFence) {
        inFence = true;
        fenceChar = marker[0];
        fenceLen = marker.length;
        continue;
      }
      const closeRe = new RegExp(`^\\s{0,3}${fenceChar}{${fenceLen},}\\s*$`);
      if (closeRe.test(rawLine)) {
        inFence = false;
        fenceChar = '';
        fenceLen = 0;
        continue;
      }
    }

    if (inFence) {
      continue;
    }

    const line = stripInlineCodeSpans(rawLine);

    // Reference-style link definitions: [id]: target "optional title"
    const refMatch = /^\s{0,3}\[[^\]]+\]:\s*(<[^>]+>|\S+)/.exec(line);
    if (refMatch) {
      let target = refMatch[1];
      if (target.startsWith('<') && target.endsWith('>')) {
        target = target.slice(1, -1);
      }
      links.push({ target, line: lineNum });
      continue;
    }

    // Inline links and images: [text](target "title") or ![alt](target)
    let pos = 0;
    while (pos < line.length) {
      const openBracket = line.indexOf('[', pos);
      if (openBracket === -1) {
        break;
      }
      if (openBracket > 0 && line[openBracket - 1] === '\\') {
        pos = openBracket + 1;
        continue;
      }

      // Find matching ]
      let depth = 1;
      let closeBracket = openBracket + 1;
      while (closeBracket < line.length && depth > 0) {
        if (line[closeBracket] === '\\') {
          closeBracket += 2;
          continue;
        }
        if (line[closeBracket] === '[') {
          depth += 1;
        } else if (line[closeBracket] === ']') {
          depth -= 1;
        }
        closeBracket += 1;
      }
      if (depth !== 0) {
        pos = openBracket + 1;
        continue;
      }

      // closeBracket now points immediately after ']'
      if (line[closeBracket] !== '(') {
        pos = closeBracket;
        continue;
      }

      let cursor = closeBracket + 1;
      while (cursor < line.length && /\s/.test(line[cursor])) {
        cursor += 1;
      }

      let rawTarget = '';
      if (line[cursor] === '<') {
        const angleEnd = line.indexOf('>', cursor + 1);
        if (angleEnd === -1) {
          pos = closeBracket + 1;
          continue;
        }
        rawTarget = line.slice(cursor + 1, angleEnd);
        cursor = angleEnd + 1;
        const closeParen = line.indexOf(')', cursor);
        if (closeParen === -1) {
          pos = closeBracket + 1;
          continue;
        }
        pos = closeParen + 1;
      } else {
        let parenDepth = 1;
        let endParen = cursor;
        while (endParen < line.length && parenDepth > 0) {
          if (line[endParen] === '\\') {
            endParen += 2;
            continue;
          }
          if (line[endParen] === '(') {
            parenDepth += 1;
          } else if (line[endParen] === ')') {
            parenDepth -= 1;
          }
          endParen += 1;
        }
        if (parenDepth !== 0) {
          pos = closeBracket + 1;
          continue;
        }
        const inside = line.slice(cursor, endParen - 1).trim();
        // Strip optional link title after whitespace ("...", '...', or (...))
        const titleSplit = /^(\S+)(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?$/.exec(inside);
        rawTarget = titleSplit ? titleSplit[1] : inside.split(/\s+/)[0] || '';
        pos = endParen;
      }

      if (rawTarget) {
        links.push({ target: rawTarget, line: lineNum });
      }
    }
  }

  return links;
}

class CaseSensitiveDirCache {
  constructor() {
    this.cache = new Map();
  }

  readDir(absDir) {
    if (this.cache.has(absDir)) {
      return this.cache.get(absDir);
    }
    let names;
    try {
      names = fs.readdirSync(absDir);
    } catch {
      this.cache.set(absDir, null);
      return null;
    }
    const exact = new Set(names);
    const lowerMap = new Map();
    for (const name of names) {
      lowerMap.set(name.toLowerCase(), name);
    }
    const entry = { exact, lowerMap };
    this.cache.set(absDir, entry);
    return entry;
  }

  resolveRelativePath(baseDir, relSegments) {
    let current = baseDir;
    const actualSegments = [];
    let hadCaseMismatch = false;

    for (const seg of relSegments) {
      const dirInfo = this.readDir(current);
      if (!dirInfo) {
        return { status: 'missing', actualPath: null };
      }
      if (dirInfo.exact.has(seg)) {
        actualSegments.push(seg);
        current = path.join(current, seg);
      } else if (dirInfo.lowerMap.has(seg.toLowerCase())) {
        const realName = dirInfo.lowerMap.get(seg.toLowerCase());
        hadCaseMismatch = true;
        actualSegments.push(realName);
        current = path.join(current, realName);
      } else {
        return { status: 'missing', actualPath: null };
      }
    }

    const linkInfo = isSymlinkOrReparse(current);
    if (!linkInfo.exists) {
      return { status: 'missing', actualPath: null };
    }
    if (linkInfo.isLink) {
      return { status: 'symlink', actualPath: actualSegments.join('/'), stat: linkInfo.stat };
    }
    if (hadCaseMismatch) {
      return { status: 'case_mismatch', actualPath: actualSegments.join('/'), stat: linkInfo.stat };
    }
    return { status: 'ok', actualPath: actualSegments.join('/'), stat: linkInfo.stat };
  }
}

function verifyMarkdownLinks(skillDir, mdFiles, dirCache, errors) {
  let linksChecked = 0;

  for (const relMdFile of mdFiles) {
    const absMdFile = path.join(skillDir, ...relMdFile.split('/'));
    const rawText = fs.readFileSync(absMdFile, 'utf8');
    const links = extractMarkdownLinks(rawText);
    const mdDirRel = path.posix.dirname(relMdFile);

    for (const { target, line } of links) {
      const trimmed = target.trim();
      if (!trimmed || trimmed.startsWith('#')) {
        continue;
      }

      // Skip external web/email/data schemes
      if (/^(?:https?|mailto|tel|data):/i.test(trimmed)) {
        continue;
      }

      linksChecked += 1;

      if (/^file:/i.test(trimmed) || /^[A-Za-z]:[\\/]/.test(trimmed) || trimmed.startsWith('/')) {
        errors.push({
          code: 'LINK_NON_PORTABLE',
          file: relMdFile,
          line,
          message: `Non-portable absolute or file:// link "${trimmed}" is forbidden inside self-contained skill package.`,
        });
        continue;
      }

      if (trimmed.includes('\\')) {
        errors.push({
          code: 'LINK_BACKSLASH',
          file: relMdFile,
          line,
          message: `Relative link "${trimmed}" uses backslashes; use forward slashes ("/") for cross-platform portability.`,
        });
        continue;
      }

      const withoutAnchor = trimmed.split('#')[0].split('?')[0];
      if (!withoutAnchor) {
        continue;
      }

      let decodedTarget;
      try {
        decodedTarget = decodeURIComponent(withoutAnchor);
      } catch {
        errors.push({
          code: 'LINK_BROKEN',
          file: relMdFile,
          line,
          message: `Relative link "${trimmed}" has invalid URL percent-encoding.`,
        });
        continue;
      }

      const expectsDir = decodedTarget.endsWith('/');
      const joinedRel =
        mdDirRel === '.'
          ? path.posix.normalize(decodedTarget)
          : path.posix.normalize(path.posix.join(mdDirRel, decodedTarget));

      if (joinedRel === '..' || joinedRel.startsWith('../')) {
        errors.push({
          code: 'LINK_ESCAPES_SKILL',
          file: relMdFile,
          line,
          message: `Relative link "${trimmed}" resolves outside skill directory ("${joinedRel}").`,
        });
        continue;
      }

      const cleanRel = joinedRel.replace(/\/+$/, '');
      if (!cleanRel || cleanRel === '.') {
        continue;
      }

      const segments = cleanRel.split('/').filter(Boolean);
      const resolved = dirCache.resolveRelativePath(skillDir, segments);

      if (resolved.status === 'missing') {
        errors.push({
          code: 'LINK_BROKEN',
          file: relMdFile,
          line,
          message: `Broken relative link "${trimmed}" (resolved target "${cleanRel}" does not exist).`,
        });
      } else if (resolved.status === 'case_mismatch') {
        errors.push({
          code: 'LINK_CASE_MISMATCH',
          file: relMdFile,
          line,
          message: `Case-mismatched relative link "${trimmed}" -> resolved "${cleanRel}", but actual path on disk is "${resolved.actualPath}".`,
        });
      } else if (resolved.status === 'symlink') {
        errors.push({
          code: 'SYMLINK_FORBIDDEN',
          file: relMdFile,
          line,
          message: `Relative link "${trimmed}" targets a symbolic link ("${cleanRel}").`,
        });
      } else if (expectsDir && resolved.stat && !resolved.stat.isDirectory()) {
        errors.push({
          code: 'LINK_BROKEN',
          file: relMdFile,
          line,
          message: `Relative link "${trimmed}" expects a directory, but "${cleanRel}" is a file.`,
        });
      }
    }
  }

  return linksChecked;
}

export function validatePackage(options = {}) {
  const skillDir = path.resolve(options.skillDir ?? DEFAULT_SKILL_DIR);
  const errors = [];
  const dirCache = new CaseSensitiveDirCache();

  const rootInfo = isSymlinkOrReparse(skillDir);
  if (!rootInfo.exists) {
    errors.push({
      code: 'SKILL_DIR_MISSING',
      file: '.',
      line: null,
      message: `Skill directory does not exist: ${skillDir}`,
    });
    return {
      ok: false,
      exit_code: 1,
      skill_dir: skillDir,
      summary: {
        files_scanned: 0,
        markdown_files: 0,
        links_checked: 0,
        skill_md_lines: null,
        error_count: errors.length,
      },
      frontmatter: null,
      errors,
    };
  }

  if (rootInfo.isLink) {
    errors.push({
      code: 'SYMLINK_FORBIDDEN',
      file: '.',
      line: null,
      message: `Skill root directory itself is a ${rootInfo.kind}: ${skillDir}`,
    });
    return {
      ok: false,
      exit_code: 1,
      skill_dir: skillDir,
      summary: {
        files_scanned: 0,
        markdown_files: 0,
        links_checked: 0,
        skill_md_lines: null,
        error_count: errors.length,
      },
      frontmatter: null,
      errors,
    };
  }

  if (!rootInfo.stat.isDirectory()) {
    errors.push({
      code: 'SKILL_DIR_NOT_DIRECTORY',
      file: '.',
      line: null,
      message: `Skill path is not a directory: ${skillDir}`,
    });
    return {
      ok: false,
      exit_code: 1,
      skill_dir: skillDir,
      summary: {
        files_scanned: 0,
        markdown_files: 0,
        links_checked: 0,
        skill_md_lines: null,
        error_count: errors.length,
      },
      frontmatter: null,
      errors,
    };
  }

  // 1. Recursive filesystem hygiene scan (no node_modules, no symlinks, no junk, LF-only)
  let filesScanned = 0;
  const markdownFiles = [];

  function walk(absDir, relPrefix) {
    const entries = fs.readdirSync(absDir).sort();
    for (const name of entries) {
      const absPath = path.join(absDir, name);
      const relPath = relPrefix ? `${relPrefix}/${name}` : name;

      if (name === 'node_modules') {
        errors.push({
          code: 'NODE_MODULES_FORBIDDEN',
          file: relPath,
          line: null,
          message: `Forbidden "node_modules" directory/entry found inside skill package: ${relPath}`,
        });
        continue;
      }

      const info = isSymlinkOrReparse(absPath);
      if (info.isLink) {
        errors.push({
          code: 'SYMLINK_FORBIDDEN',
          file: relPath,
          line: null,
          message: `Symbolic link or reparse point is forbidden inside skill package: ${relPath}`,
        });
        continue;
      }

      if (isJunkEntryName(name)) {
        errors.push({
          code: 'UNEXPECTED_JUNK_FILE',
          file: relPath,
          line: null,
          message: `Unexpected temporary/junk/VCS entry found inside skill package: ${relPath}`,
        });
        if (info.stat.isDirectory()) {
          continue;
        }
      }

      if (info.stat.isDirectory()) {
        walk(absPath, relPath);
      } else if (info.stat.isFile()) {
        filesScanned += 1;
        const buf = fs.readFileSync(absPath);
        if (isLikelyTextFile(relPath, buf)) {
          if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
            errors.push({
              code: 'UTF8_BOM_FORBIDDEN',
              file: relPath,
              line: 1,
              message: `UTF-8 BOM is forbidden in skill package file: ${relPath}`,
            });
          }

          let crlfCount = 0;
          let bareCrCount = 0;
          for (let i = 0; i < buf.length; i += 1) {
            if (buf[i] === 0x0d) {
              if (i + 1 < buf.length && buf[i + 1] === 0x0a) {
                crlfCount += 1;
              } else {
                bareCrCount += 1;
              }
            }
          }
          if (crlfCount > 0 || bareCrCount > 0) {
            errors.push({
              code: 'LINE_ENDING_NOT_LF',
              file: relPath,
              line: null,
              message: `Non-LF line endings detected in ${relPath} (CRLF: ${crlfCount}, bare CR: ${bareCrCount}); skill package must use LF only.`,
            });
          }
        }

        if (name.toLowerCase().endsWith('.md')) {
          markdownFiles.push(relPath);
        }
      }
    }
  }

  walk(skillDir, '');

  // 2. Verify all required files exist with exact case and are regular files
  for (const requiredRel of REQUIRED_FILES) {
    const segments = requiredRel.split('/');
    const resolved = dirCache.resolveRelativePath(skillDir, segments);
    if (resolved.status === 'missing') {
      errors.push({
        code: 'REQUIRED_FILE_MISSING',
        file: requiredRel,
        line: null,
        message: `Required package file is missing: ${requiredRel}`,
      });
    } else if (resolved.status === 'case_mismatch') {
      errors.push({
        code: 'REQUIRED_FILE_CASE_MISMATCH',
        file: requiredRel,
        line: null,
        message: `Required package file "${requiredRel}" has wrong case on disk: "${resolved.actualPath}".`,
      });
    } else if (resolved.status === 'symlink') {
      errors.push({
        code: 'SYMLINK_FORBIDDEN',
        file: requiredRel,
        line: null,
        message: `Required package file "${requiredRel}" cannot be a symlink.`,
      });
    } else if (resolved.stat && !resolved.stat.isFile()) {
      errors.push({
        code: 'REQUIRED_FILE_NOT_FILE',
        file: requiredRel,
        line: null,
        message: `Required package path "${requiredRel}" is not a regular file.`,
      });
    }
  }

  // 3. SKILL.md line limit, YAML frontmatter, and W012 enforcement
  let skillMdLines = null;
  let frontmatter = null;
  const skillMdResolved = dirCache.resolveRelativePath(skillDir, ['SKILL.md']);
  if (skillMdResolved.status === 'ok' && skillMdResolved.stat?.isFile()) {
    const skillText = fs.readFileSync(path.join(skillDir, 'SKILL.md'), 'utf8');
    skillMdLines = countLines(skillText);
    if (skillMdLines > MAX_SKILL_MD_LINES) {
      errors.push({
        code: 'SKILL_LINE_LIMIT',
        file: 'SKILL.md',
        line: skillMdLines,
        message: `SKILL.md exceeds ${MAX_SKILL_MD_LINES} lines (actual: ${skillMdLines}).`,
      });
    }
    frontmatter = validateSkillFrontmatter(skillText, errors);
  }

  // 4. Case-sensitive relative markdown link verification across ALL .md files
  const linksChecked = verifyMarkdownLinks(skillDir, markdownFiles, dirCache, errors);

  const ok = errors.length === 0;
  return {
    ok,
    exit_code: ok ? 0 : 1,
    skill_dir: skillDir,
    summary: {
      files_scanned: filesScanned,
      markdown_files: markdownFiles.length,
      links_checked: linksChecked,
      skill_md_lines: skillMdLines,
      error_count: errors.length,
    },
    frontmatter,
    errors,
  };
}

function formatHumanReport(report) {
  const lines = [];
  if (report.ok) {
    lines.push(
      `[PASS] turbo-studio package health check passed (${report.skill_dir})`,
    );
    lines.push(
      `  files=${report.summary.files_scanned} md=${report.summary.markdown_files} links=${report.summary.links_checked} SKILL.md=${report.summary.skill_md_lines} lines (<= ${MAX_SKILL_MD_LINES})`,
    );
    if (report.frontmatter) {
      lines.push(
        `  name=${report.frontmatter.name} version=${report.frontmatter.version}`,
      );
    }
  } else {
    lines.push(
      `[FAIL] turbo-studio package health check failed with ${report.errors.length} error(s) (${report.skill_dir})`,
    );
    for (const err of report.errors) {
      const loc = err.line ? `${err.file}:${err.line}` : err.file;
      lines.push(`  - [${err.code}] ${loc}: ${err.message}`);
    }
  }
  return lines.join('\n');
}

export function runCli(argv = process.argv.slice(2)) {
  const parsed = parseArgs(argv);
  if (parsed.error) {
    if (parsed.json) {
      process.stdout.write(
        `${JSON.stringify({ ok: false, exit_code: 2, error: parsed.error }, null, 2)}\n`,
      );
    } else {
      process.stderr.write(`Error: ${parsed.error}\n\n${usageText()}\n`);
    }
    return 2;
  }

  if (parsed.help) {
    process.stdout.write(`${usageText()}\n`);
    return 0;
  }

  const report = validatePackage({ skillDir: parsed.skillDir });
  if (parsed.json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    process.stdout.write(`${formatHumanReport(report)}\n`);
  }
  return report.exit_code;
}

function isExecutedDirectly() {
  if (!process.argv[1]) {
    return false;
  }
  const invoked = path.resolve(process.argv[1]);
  const self = path.resolve(SCRIPT_FILE);
  return process.platform === 'win32'
    ? invoked.toLowerCase() === self.toLowerCase()
    : invoked === self;
}

if (isExecutedDirectly()) {
  process.exitCode = runCli(process.argv.slice(2));
}
