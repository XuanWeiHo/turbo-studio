#!/usr/bin/env node
/**
 * turbo-studio atomic skill directory mirror & drift checker.
 * Zero third-party dependencies, Node.js 18+ pure ESM.
 *
 * Usage:
 *   node scripts/sync-skill.mjs [--target <agent>] [--project <dir>] [--src <dir>] [--dest <dir>] [--check] [--no-backup] [--list-targets] [--json] [--help]
 *
 * Exit codes:
 *   0 - Sync succeeded or --check found exact zero-drift match
 *   1 - Safety guard rejection or --check detected drift
 *   2 - Bad CLI arguments or unexpected filesystem swap I/O error
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_FILE = fileURLToPath(import.meta.url);
const SCRIPT_DIR = path.dirname(SCRIPT_FILE);

export const DEFAULT_SRC = path.resolve(SCRIPT_DIR, '../skills/turbo-studio');
export const DEFAULT_DEST = path.join(
  os.homedir(),
  '.gemini',
  'config',
  'skills',
  'turbo-studio',
);

export const EXPECTED_SKILL_NAME = 'turbo-studio';
export const MANAGED_MARKER_FILENAME = '.turbo-studio-managed';
export const TARGET_PRESETS = Object.freeze({
  claude: {
    label: 'Claude Code',
    globalRel: ['.claude', 'skills', EXPECTED_SKILL_NAME],
    projectRel: ['.claude', 'skills', EXPECTED_SKILL_NAME],
  },
  codex: {
    label: 'OpenAI Codex',
    globalRel: ['.codex', 'skills', EXPECTED_SKILL_NAME],
    projectRel: ['.agents', 'skills', EXPECTED_SKILL_NAME],
  },
  cursor: {
    label: 'Cursor',
    globalRel: ['.cursor', 'skills', EXPECTED_SKILL_NAME],
    projectRel: ['.cursor', 'skills', EXPECTED_SKILL_NAME],
  },
  antigravity: {
    label: 'Antigravity',
    globalRel: ['.gemini', 'config', 'skills', EXPECTED_SKILL_NAME],
    projectRel: ['.agents', 'skills', EXPECTED_SKILL_NAME],
  },
  'gemini-cli': {
    label: 'Gemini CLI',
    globalRel: ['.gemini', 'skills', EXPECTED_SKILL_NAME],
    projectRel: ['.gemini', 'skills', EXPECTED_SKILL_NAME],
  },
  opencode: {
    label: 'OpenCode',
    globalRel: ['.config', 'opencode', 'skills', EXPECTED_SKILL_NAME],
    projectRel: ['.opencode', 'skills', EXPECTED_SKILL_NAME],
  },
  windsurf: {
    label: 'Windsurf',
    globalRel: ['.codeium', 'windsurf', 'skills', EXPECTED_SKILL_NAME],
    projectRel: ['.windsurf', 'skills', EXPECTED_SKILL_NAME],
  },
  agents: {
    label: 'Universal Agent Skills (.agents/skills)',
    globalRel: ['.agents', 'skills', EXPECTED_SKILL_NAME],
    projectRel: ['.agents', 'skills', EXPECTED_SKILL_NAME],
  },
});

export const TARGET_ALIASES = Object.freeze({
  'claude-code': 'claude',
  gemini: 'antigravity',
});

export const LF_NORMALIZE_EXTS = new Set([
  '.md',
  '.mjs',
  '.json',
  '.txt',
  '.csv',
  '.srt',
]);
export const LF_NORMALIZE_BASENAMES = new Set(['license']);

export function resolveTargetDest({ target = null, project = null, homeDir = os.homedir() } = {}) {
  let canonicalTarget = null;
  if (target !== null && target !== undefined) {
    const raw = String(target).trim().toLowerCase();
    canonicalTarget = TARGET_ALIASES[raw] ?? raw;
    if (!Object.hasOwn(TARGET_PRESETS, canonicalTarget)) {
      const supported = Object.keys(TARGET_PRESETS).join(', ');
      return {
        error: `Unknown --target "${target}". Supported targets: ${supported}`,
      };
    }
  }

  if (project !== null && project !== undefined) {
    const baseDir = path.resolve(project);
    const presetKey = canonicalTarget ?? 'agents';
    return {
      target: presetKey,
      scope: 'project',
      dest: path.join(baseDir, ...TARGET_PRESETS[presetKey].projectRel),
      error: null,
    };
  }

  if (canonicalTarget) {
    return {
      target: canonicalTarget,
      scope: 'global',
      dest: path.join(homeDir, ...TARGET_PRESETS[canonicalTarget].globalRel),
      error: null,
    };
  }

  return {
    target: 'antigravity',
    scope: 'global',
    dest: DEFAULT_DEST,
    error: null,
  };
}

function listTargetsInfo(homeDir = os.homedir()) {
  return Object.entries(TARGET_PRESETS).map(([name, cfg]) => ({
    target: name,
    label: cfg.label,
    global_dest: path.join(homeDir, ...cfg.globalRel),
    project_rel: cfg.projectRel.join('/'),
  }));
}

function usageText() {
  const targetNames = Object.keys(TARGET_PRESETS).join('|');
  return [
    'Usage: node scripts/sync-skill.mjs [options]',
    '',
    'Options:',
    `  --target <name>  Install preset (${targetNames})`,
    '  --project <dir>  Install into a project directory instead of user global skills',
    '  --list-targets   Show all supported --target presets and resolved paths',
    `  --src <dir>      Source skill directory (default: ${DEFAULT_SRC})`,
    `  --dest <dir>     Explicit target install directory (default: ${DEFAULT_DEST})`,
    '  --check          Verify zero drift without writing (byte-for-byte vs LF-normalized src)',
    '  --no-backup      Remove swap backup after atomic replacement succeeds (default keeps latest backup)',
    '  --json           Emit machine-readable JSON result to stdout',
    '  -h, --help       Show this help text and exit 0',
    '',
    'Exit codes:',
    '  0  Sync succeeded or --check matched with zero drift',
    '  1  Safety guard blocked operation or --check detected drift',
    '  2  Bad CLI arguments or unexpected filesystem error',
  ].join('\n');
}

export function parseArgs(argv) {
  let src = DEFAULT_SRC;
  let dest = DEFAULT_DEST;
  let explicitDest = false;
  let target = null;
  let project = null;
  let listTargets = false;
  let check = false;
  let noBackup = false;
  let json = argv.includes('--json');
  let help = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--check') {
      check = true;
    } else if (arg === '--no-backup') {
      noBackup = true;
    } else if (arg === '--list-targets') {
      listTargets = true;
    } else if (arg === '--json') {
      json = true;
    } else if (arg === '--help' || arg === '-h') {
      help = true;
    } else if (arg === '--src') {
      if (i + 1 >= argv.length || !argv[i + 1] || argv[i + 1].startsWith('--')) {
        return { error: 'Missing value for --src', json };
      }
      src = path.resolve(argv[i + 1]);
      i += 1;
    } else if (arg.startsWith('--src=')) {
      const value = arg.slice('--src='.length);
      if (!value) {
        return { error: 'Empty value for --src', json };
      }
      src = path.resolve(value);
    } else if (arg === '--dest') {
      if (i + 1 >= argv.length || !argv[i + 1] || argv[i + 1].startsWith('--')) {
        return { error: 'Missing value for --dest', json };
      }
      dest = path.resolve(argv[i + 1]);
      explicitDest = true;
      i += 1;
    } else if (arg.startsWith('--dest=')) {
      const value = arg.slice('--dest='.length);
      if (!value) {
        return { error: 'Empty value for --dest', json };
      }
      dest = path.resolve(value);
      explicitDest = true;
    } else if (arg === '--target') {
      if (i + 1 >= argv.length || !argv[i + 1] || argv[i + 1].startsWith('--')) {
        return { error: 'Missing value for --target', json };
      }
      target = argv[i + 1];
      i += 1;
    } else if (arg.startsWith('--target=')) {
      const value = arg.slice('--target='.length);
      if (!value) {
        return { error: 'Empty value for --target', json };
      }
      target = value;
    } else if (arg === '--project') {
      if (i + 1 >= argv.length || !argv[i + 1] || argv[i + 1].startsWith('--')) {
        return { error: 'Missing value for --project', json };
      }
      project = path.resolve(argv[i + 1]);
      i += 1;
    } else if (arg.startsWith('--project=')) {
      const value = arg.slice('--project='.length);
      if (!value) {
        return { error: 'Empty value for --project', json };
      }
      project = path.resolve(value);
    } else {
      return { error: `Unknown or unexpected argument: ${arg}`, json };
    }
  }

  if (explicitDest && (target !== null || project !== null)) {
    return { error: 'Cannot combine --dest with --target or --project', json };
  }

  if (!explicitDest && !help && !listTargets) {
    const resolved = resolveTargetDest({ target, project });
    if (resolved.error) {
      return { error: resolved.error, json };
    }
    dest = resolved.dest;
  }

  return { src, dest, target, project, listTargets, check, noBackup, json, help, error: null };
}

function isSymlinkOrReparse(targetPath) {
  let st;
  try {
    st = fs.lstatSync(targetPath);
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      return { exists: false, isLink: false, kind: null, stat: null };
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
      // Keep lstat determination if realpath fails.
    }
  }

  return { exists: true, isLink: false, kind: null, stat: st };
}

function resolveCanonicalMaybeMissing(targetPath) {
  const abs = path.resolve(targetPath);
  const pending = [];
  let cursor = abs;

  while (true) {
    try {
      fs.lstatSync(cursor);
      const realBase = fs.realpathSync.native(cursor);
      return pending.length > 0 ? path.join(realBase, ...pending.reverse()) : realBase;
    } catch (err) {
      if (!err || err.code !== 'ENOENT') {
        throw err;
      }
      const parent = path.dirname(cursor);
      if (parent === cursor) {
        return abs;
      }
      pending.push(path.basename(cursor));
      cursor = parent;
    }
  }
}

function normalizeForComparison(absPath) {
  let p = path.normalize(absPath);
  const root = path.parse(p).root;
  while (p.length > root.length && (p.endsWith('\\') || p.endsWith('/'))) {
    p = p.slice(0, -1);
  }
  return process.platform === 'win32' ? p.toLowerCase() : p;
}

function isSubPath(parentNorm, childNorm) {
  if (parentNorm === childNorm) {
    return false;
  }
  const sep = path.sep;
  if (parentNorm.endsWith(sep)) {
    return childNorm.startsWith(parentNorm);
  }
  return childNorm.startsWith(parentNorm + sep);
}

function checkOverlap(srcPath, destPath) {
  const canonSrc = resolveCanonicalMaybeMissing(srcPath);
  const canonDest = resolveCanonicalMaybeMissing(destPath);
  const normSrc = normalizeForComparison(canonSrc);
  const normDest = normalizeForComparison(canonDest);
  const destRoot = normalizeForComparison(path.parse(canonDest).root);

  if (normDest === destRoot) {
    return {
      code: 'TARGET_IS_ROOT',
      message: `Refusing to use filesystem root as target directory: ${destPath}`,
    };
  }
  if (normSrc === normDest) {
    return {
      code: 'PATH_OVERLAP',
      message: `Source and destination resolve to the same directory: ${canonSrc}`,
    };
  }
  if (isSubPath(normSrc, normDest)) {
    return {
      code: 'PATH_OVERLAP',
      message: `Destination directory (${canonDest}) is inside source directory (${canonSrc}).`,
    };
  }
  if (isSubPath(normDest, normSrc)) {
    return {
      code: 'PATH_OVERLAP',
      message: `Source directory (${canonSrc}) is inside destination directory (${canonDest}).`,
    };
  }
  return null;
}

function findNearestExistingAncestor(dirPath) {
  let cursor = path.resolve(dirPath);
  while (true) {
    const info = isSymlinkOrReparse(cursor);
    if (info.exists) {
      return { path: cursor, info };
    }
    const parent = path.dirname(cursor);
    if (parent === cursor) {
      return { path: cursor, info };
    }
    cursor = parent;
  }
}

function isRecognizedTurboStudioTarget(destDir, topEntries) {
  // Check exact-case SKILL.md with frontmatter `name: turbo-studio`
  if (topEntries.includes('SKILL.md')) {
    const skillMdPath = path.join(destDir, 'SKILL.md');
    const info = isSymlinkOrReparse(skillMdPath);
    if (info.exists && !info.isLink && info.stat.isFile()) {
      try {
        const text = fs
          .readFileSync(skillMdPath, 'utf8')
          .replace(/^\uFEFF/, '')
          .replace(/\r\n/g, '\n')
          .replace(/\r/g, '\n');
        const lines = text.split('\n');
        if (lines[0] === '---') {
          for (let i = 1; i < lines.length; i += 1) {
            if (lines[i] === '---') {
              break;
            }
            const m = /^name\s*:\s*(.+?)\s*$/.exec(lines[i]);
            if (m) {
              const cleaned = m[1]
                .replace(/\s+#.*$/, '')
                .trim()
                .replace(/^["']|["']$/g, '');
              if (cleaned === EXPECTED_SKILL_NAME) {
                return true;
              }
            }
          }
        }
      } catch {
        // Treat unreadable SKILL.md as unrecognized.
      }
    }
  }

  // Optional fallback managed marker file
  if (topEntries.includes(MANAGED_MARKER_FILENAME)) {
    const markerPath = path.join(destDir, MANAGED_MARKER_FILENAME);
    const info = isSymlinkOrReparse(markerPath);
    if (info.exists && !info.isLink && info.stat.isFile()) {
      return true;
    }
  }

  return false;
}

function scanTreeNoSymlinks(rootDir, label) {
  const files = new Map();
  const dirs = new Set();

  function walk(absDir, relPrefix) {
    const entries = fs.readdirSync(absDir).sort();
    if (relPrefix && entries.length === 0) {
      dirs.add(relPrefix);
    }
    for (const name of entries) {
      const absPath = path.join(absDir, name);
      const relPath = relPrefix ? `${relPrefix}/${name}` : name;
      const info = isSymlinkOrReparse(absPath);
      if (info.isLink) {
        return {
          error: {
            code: 'SYMLINK_FORBIDDEN',
            message: `Refusing operation: ${label} contains a ${info.kind} at "${relPath}".`,
          },
        };
      }
      if (info.stat.isDirectory()) {
        dirs.add(relPath);
        const sub = walk(absPath, relPath);
        if (sub?.error) {
          return sub;
        }
      } else if (info.stat.isFile()) {
        files.set(relPath, absPath);
      } else {
        return {
          error: {
            code: 'UNSUPPORTED_ENTRY_TYPE',
            message: `Unsupported filesystem entry type in ${label} at "${relPath}".`,
          },
        };
      }
    }
    return null;
  }

  const err = walk(rootDir, '');
  if (err?.error) {
    return { error: err.error };
  }
  return { files, dirs, error: null };
}

export function normalizeTextIfApplicable(rawBuffer, relPath) {
  const ext = path.extname(relPath).toLowerCase();
  const base = path.basename(relPath).toLowerCase();
  if (!LF_NORMALIZE_EXTS.has(ext) && !LF_NORMALIZE_BASENAMES.has(base)) {
    return { buffer: rawBuffer, normalized: false, isText: false };
  }
  const rawStr = rawBuffer.toString('utf8');
  const lfStr = rawStr.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const outBuf = Buffer.from(lfStr, 'utf8');
  return {
    buffer: outBuf,
    normalized: !rawBuffer.equals(outBuf),
    isText: true,
  };
}

function timestampSlug() {
  const now = new Date();
  const pad = (n, len = 2) => String(n).padStart(len, '0');
  return [
    now.getUTCFullYear(),
    pad(now.getUTCMonth() + 1),
    pad(now.getUTCDate()),
    '-',
    pad(now.getUTCHours()),
    pad(now.getUTCMinutes()),
    pad(now.getUTCSeconds()),
    pad(now.getUTCMilliseconds(), 3),
  ].join('');
}

function renameWithBusyRetry(fromPath, toPath) {
  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      fs.renameSync(fromPath, toPath);
      return;
    } catch (err) {
      if (err && err.code === 'EBUSY' && attempt < maxAttempts) {
        const until = Date.now() + 50 * attempt;
        while (Date.now() < until) {
          // Brief synchronous pause only for transient Windows EBUSY
        }
        continue;
      }
      throw err;
    }
  }
}

function guardFailure(mode, src, dest, code, message, extra = {}) {
  return {
    ok: false,
    exit_code: 1,
    mode,
    src,
    dest,
    code,
    error: message,
    ...extra,
  };
}

export function syncSkill(options = {}) {
  const src = path.resolve(options.src ?? DEFAULT_SRC);
  const dest = path.resolve(options.dest ?? DEFAULT_DEST);
  const check = Boolean(options.check);
  const noBackup = Boolean(options.noBackup);
  const mode = check ? 'check' : 'sync';

  // Guard 1: Source must exist, not be a symlink/reparse point, and be a directory
  const srcInfo = isSymlinkOrReparse(src);
  if (!srcInfo.exists) {
    return guardFailure(mode, src, dest, 'SRC_MISSING', `Source directory does not exist: ${src}`);
  }
  if (srcInfo.isLink) {
    return guardFailure(
      mode,
      src,
      dest,
      'SYMLINK_FORBIDDEN',
      `Source directory is a ${srcInfo.kind}: ${src}`,
    );
  }
  if (!srcInfo.stat.isDirectory()) {
    return guardFailure(
      mode,
      src,
      dest,
      'SRC_NOT_DIRECTORY',
      `Source path is not a directory: ${src}`,
    );
  }

  // Guard 2: Target's immediate parent (or nearest existing ancestor) must not be a symlink/reparse point
  const destParent = path.dirname(dest);
  const parentCheck = isSymlinkOrReparse(destParent);
  if (parentCheck.exists) {
    if (parentCheck.isLink) {
      return guardFailure(
        mode,
        src,
        dest,
        'SYMLINK_FORBIDDEN',
        `Target parent directory is a ${parentCheck.kind}: ${destParent}`,
      );
    }
    if (!parentCheck.stat.isDirectory()) {
      return guardFailure(
        mode,
        src,
        dest,
        'TARGET_PARENT_NOT_DIRECTORY',
        `Target parent path is not a directory: ${destParent}`,
      );
    }
  } else {
    const ancestor = findNearestExistingAncestor(destParent);
    if (ancestor.info.exists && ancestor.info.isLink) {
      return guardFailure(
        mode,
        src,
        dest,
        'SYMLINK_FORBIDDEN',
        `Existing ancestor of target directory is a ${ancestor.info.kind}: ${ancestor.path}`,
      );
    }
    if (ancestor.info.exists && !ancestor.info.stat.isDirectory()) {
      return guardFailure(
        mode,
        src,
        dest,
        'TARGET_PARENT_NOT_DIRECTORY',
        `Existing ancestor of target path is not a directory: ${ancestor.path}`,
      );
    }
  }

  // Guard 3: Target itself must not be a symlink/reparse point (catches dangling symlinks too)
  const destInfo = isSymlinkOrReparse(dest);
  if (destInfo.exists && destInfo.isLink) {
    return guardFailure(
      mode,
      src,
      dest,
      'SYMLINK_FORBIDDEN',
      `Target path is a ${destInfo.kind}: ${dest}`,
    );
  }
  if (destInfo.exists && !destInfo.stat.isDirectory()) {
    return guardFailure(
      mode,
      src,
      dest,
      'TARGET_NOT_DIRECTORY',
      `Target path exists and is not a directory: ${dest}`,
    );
  }

  // Guard 4: Reject overlapping paths or filesystem root target
  const overlapErr = checkOverlap(src, dest);
  if (overlapErr) {
    return guardFailure(mode, src, dest, overlapErr.code, overlapErr.message);
  }

  // Guard 5: Scan source tree recursively, rejecting any symlinks inside source
  const srcTree = scanTreeNoSymlinks(src, 'source directory');
  if (srcTree.error) {
    return guardFailure(mode, src, dest, srcTree.error.code, srcTree.error.message);
  }

  // Guard 6: If target exists, scan target tree for symlinks too
  let destTree = null;
  let destTopEntries = [];
  if (destInfo.exists) {
    destTopEntries = fs.readdirSync(dest).sort();
    destTree = scanTreeNoSymlinks(dest, 'target directory');
    if (destTree.error) {
      return guardFailure(mode, src, dest, destTree.error.code, destTree.error.message);
    }
  }

  // Mode A: --check (read-only byte-for-byte drift verification against LF-normalized source)
  if (check) {
    const expectedKeys = [...srcTree.files.keys()].sort();
    if (!destInfo.exists) {
      return {
        ok: false,
        exit_code: 1,
        mode: 'check',
        in_sync: false,
        target_exists: false,
        src,
        dest,
        missing: expectedKeys,
        extra: [],
        modified: [],
        missing_dirs: [...srcTree.dirs].sort(),
        extra_dirs: [],
      };
    }

    const missing = [];
    const extra = [];
    const modified = [];

    for (const relPath of expectedKeys) {
      const destAbs = destTree.files.get(relPath);
      if (!destAbs) {
        missing.push(relPath);
        continue;
      }
      const srcRaw = fs.readFileSync(srcTree.files.get(relPath));
      const { buffer: expectedBuf } = normalizeTextIfApplicable(srcRaw, relPath);
      const actualBuf = fs.readFileSync(destAbs);
      if (!expectedBuf.equals(actualBuf)) {
        modified.push(relPath);
      }
    }

    for (const relPath of [...destTree.files.keys()].sort()) {
      if (!srcTree.files.has(relPath)) {
        extra.push(relPath);
      }
    }

    const missingDirs = [...srcTree.dirs].filter((d) => !destTree.dirs.has(d)).sort();
    const extraDirs = [...destTree.dirs].filter((d) => !srcTree.dirs.has(d)).sort();

    const inSync =
      missing.length === 0 &&
      extra.length === 0 &&
      modified.length === 0 &&
      missingDirs.length === 0 &&
      extraDirs.length === 0;

    return {
      ok: inSync,
      exit_code: inSync ? 0 : 1,
      mode: 'check',
      in_sync: inSync,
      target_exists: true,
      src,
      dest,
      files_checked: expectedKeys.length,
      missing,
      extra,
      modified,
      missing_dirs: missingDirs,
      extra_dirs: extraDirs,
    };
  }

  // Guard 7 (write mode): Refuse unknown non-empty target directory
  const destWasNonEmpty = destInfo.exists && destTopEntries.length > 0;
  if (destWasNonEmpty && !isRecognizedTurboStudioTarget(dest, destTopEntries)) {
    return guardFailure(
      mode,
      src,
      dest,
      'TARGET_UNKNOWN_NON_EMPTY',
      `Refusing to overwrite unrecognized non-empty target directory "${dest}": expected SKILL.md with frontmatter "name: ${EXPECTED_SKILL_NAME}" or "${MANAGED_MARKER_FILENAME}" marker.`,
    );
  }

  // Guard 8: Backup root safety (same volume -> atomic rename; keep outside skills/ discovery root when parent is skills/)
  const destBase = path.basename(dest);
  const destGrandParent = path.dirname(destParent);
  const useOuterBackupContainer =
    path.basename(destParent).toLowerCase() === 'skills' && destGrandParent !== destParent;
  const outerBackupContainer = useOuterBackupContainer
    ? path.join(destGrandParent, '.skill-backups')
    : null;
  const backupRoot = useOuterBackupContainer
    ? path.join(outerBackupContainer, destBase)
    : path.join(destParent, `.${destBase}.backup`);

  if (outerBackupContainer) {
    const containerInfo = isSymlinkOrReparse(outerBackupContainer);
    if (containerInfo.exists) {
      if (containerInfo.isLink) {
        return guardFailure(
          mode,
          src,
          dest,
          'SYMLINK_FORBIDDEN',
          `Backup outer container path is a ${containerInfo.kind}: ${outerBackupContainer}`,
        );
      }
      if (!containerInfo.stat.isDirectory()) {
        return guardFailure(
          mode,
          src,
          dest,
          'BACKUP_ROOT_NOT_DIRECTORY',
          `Backup outer container path exists and is not a directory: ${outerBackupContainer}`,
        );
      }
    }
  }

  const backupRootInfo = isSymlinkOrReparse(backupRoot);
  if (backupRootInfo.exists) {
    if (backupRootInfo.isLink) {
      return guardFailure(
        mode,
        src,
        dest,
        'SYMLINK_FORBIDDEN',
        `Backup container path is a ${backupRootInfo.kind}: ${backupRoot}`,
      );
    }
    if (!backupRootInfo.stat.isDirectory()) {
      return guardFailure(
        mode,
        src,
        dest,
        'BACKUP_ROOT_NOT_DIRECTORY',
        `Backup container path exists and is not a directory: ${backupRoot}`,
      );
    }
  }

  const backupOverlap = checkOverlap(src, backupRoot);
  if (backupOverlap) {
    return guardFailure(mode, src, dest, backupOverlap.code, backupOverlap.message);
  }

  // Stage mirror into sibling temp directory
  fs.mkdirSync(destParent, { recursive: true });
  const token = `${process.pid}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const stagingDir = path.join(destParent, `.${destBase}.staging-${token}`);

  let filesSynced = 0;
  let filesLfNormalized = 0;
  let bytesWritten = 0;
  let backupPath = null;
  let emptyOldDir = null;

  try {
    fs.mkdirSync(stagingDir, { recursive: false });

    for (const relDir of [...srcTree.dirs].sort()) {
      fs.mkdirSync(path.join(stagingDir, ...relDir.split('/')), { recursive: true });
    }

    for (const relPath of [...srcTree.files.keys()].sort()) {
      const srcAbs = srcTree.files.get(relPath);
      const dstAbs = path.join(stagingDir, ...relPath.split('/'));
      fs.mkdirSync(path.dirname(dstAbs), { recursive: true });

      const rawBuf = fs.readFileSync(srcAbs);
      const { buffer: outBuf, normalized } = normalizeTextIfApplicable(rawBuf, relPath);
      fs.writeFileSync(dstAbs, outBuf);

      filesSynced += 1;
      if (normalized) {
        filesLfNormalized += 1;
      }
      bytesWritten += outBuf.length;
    }

    // Atomic swap with rollback on failure
    if (!destInfo.exists) {
      renameWithBusyRetry(stagingDir, dest);
    } else if (!destWasNonEmpty) {
      emptyOldDir = path.join(destParent, `.${destBase}.empty-old-${token}`);
      renameWithBusyRetry(dest, emptyOldDir);
      try {
        renameWithBusyRetry(stagingDir, dest);
      } catch (swapErr) {
        try {
          renameWithBusyRetry(emptyOldDir, dest);
        } catch {
          // Best-effort rollback for empty directory
        }
        throw swapErr;
      }
      fs.rmSync(emptyOldDir, { recursive: true, force: true });
      emptyOldDir = null;
    } else {
      fs.mkdirSync(backupRoot, { recursive: true });
      const backupName = `prev-${timestampSlug()}-${crypto.randomBytes(3).toString('hex')}`;
      backupPath = path.join(backupRoot, backupName);

      renameWithBusyRetry(dest, backupPath);
      try {
        renameWithBusyRetry(stagingDir, dest);
      } catch (swapErr) {
        let rolledBack = false;
        try {
          renameWithBusyRetry(backupPath, dest);
          rolledBack = true;
        } catch {
          rolledBack = false;
        }
        swapErr.rolledBack = rolledBack;
        throw swapErr;
      }

      if (noBackup) {
        fs.rmSync(backupPath, { recursive: true, force: true });
        backupPath = null;
        try {
          if (fs.readdirSync(backupRoot).length === 0) {
            fs.rmdirSync(backupRoot);
          }
          if (outerBackupContainer && fs.readdirSync(outerBackupContainer).length === 0) {
            fs.rmdirSync(outerBackupContainer);
          }
        } catch {
          // Ignore non-empty backupRoot cleanup failure.
        }
      } else {
        // Keep only the latest previous-version backup inside backupRoot
        for (const existing of fs.readdirSync(backupRoot)) {
          if (existing !== backupName) {
            fs.rmSync(path.join(backupRoot, existing), { recursive: true, force: true });
          }
        }
      }
    }

    return {
      ok: true,
      exit_code: 0,
      mode: 'sync',
      src,
      dest,
      files_synced: filesSynced,
      files_lf_normalized: filesLfNormalized,
      bytes_written: bytesWritten,
      backup_path: backupPath,
    };
  } catch (err) {
    try {
      if (fs.existsSync(stagingDir)) {
        fs.rmSync(stagingDir, { recursive: true, force: true });
      }
    } catch {
      // Ignore staging cleanup errors.
    }
    return {
      ok: false,
      exit_code: 2,
      mode: 'sync',
      src,
      dest,
      code: 'SYNC_IO_ERROR',
      rolled_back: Boolean(err?.rolledBack),
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

function formatHumanOutput(result) {
  if (result.mode === 'check') {
    if (result.ok) {
      return `[PASS] Target is in sync with source (${result.files_checked} files, zero drift)\n  src=${result.src}\n  dest=${result.dest}`;
    }
    if (result.code) {
      return `[FAIL] Sync check blocked [${result.code}]: ${result.error}`;
    }
    const lines = [
      `[FAIL] Drift detected between source and target`,
      `  src=${result.src}`,
      `  dest=${result.dest}`,
    ];
    if (!result.target_exists) {
      lines.push(`  target does not exist (${result.missing.length} file(s) missing)`);
    } else {
      if (result.missing.length) {
        lines.push(`  missing (${result.missing.length}): ${result.missing.join(', ')}`);
      }
      if (result.extra.length) {
        lines.push(`  extra (${result.extra.length}): ${result.extra.join(', ')}`);
      }
      if (result.modified.length) {
        lines.push(`  modified (${result.modified.length}): ${result.modified.join(', ')}`);
      }
      if (result.missing_dirs.length) {
        lines.push(`  missing_dirs (${result.missing_dirs.length}): ${result.missing_dirs.join(', ')}`);
      }
      if (result.extra_dirs.length) {
        lines.push(`  extra_dirs (${result.extra_dirs.length}): ${result.extra_dirs.join(', ')}`);
      }
    }
    return lines.join('\n');
  }

  if (result.ok) {
    const lines = [
      `[PASS] Synced turbo-studio skill atomically`,
      `  src=${result.src}`,
      `  dest=${result.dest}`,
      `  files=${result.files_synced} lf_normalized=${result.files_lf_normalized} bytes=${result.bytes_written}`,
    ];
    if (result.backup_path) {
      lines.push(`  backup=${result.backup_path}`);
    }
    return lines.join('\n');
  }

  const suffix = result.rolled_back ? ' (previous target rolled back)' : '';
  return `[FAIL] Sync aborted [${result.code || 'ERROR'}]${suffix}: ${result.error}`;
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

  if (parsed.listTargets) {
    const targets = listTargetsInfo();
    if (parsed.json) {
      process.stdout.write(
        `${JSON.stringify({ ok: true, exit_code: 0, mode: 'list-targets', targets }, null, 2)}\n`,
      );
    } else {
      const lines = ['Supported --target presets:'];
      for (const item of targets) {
        lines.push(`  ${item.target.padEnd(12)} ${item.label}`);
        lines.push(`               global:  ${item.global_dest}`);
        lines.push(`               project: <project>/${item.project_rel}`);
      }
      process.stdout.write(`${lines.join('\n')}\n`);
    }
    return 0;
  }

  const result = syncSkill({
    src: parsed.src,
    dest: parsed.dest,
    check: parsed.check,
    noBackup: parsed.noBackup,
  });

  if (parsed.json) {
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } else {
    process.stdout.write(`${formatHumanOutput(result)}\n`);
  }
  return result.exit_code;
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
