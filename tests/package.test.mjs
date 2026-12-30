import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const VALIDATE_SCRIPT = path.join(REPO_ROOT, 'scripts', 'validate-package.mjs');
const SYNC_SCRIPT = path.join(REPO_ROOT, 'scripts', 'sync-skill.mjs');
const LIVE_SKILL_DIR = path.join(REPO_ROOT, 'skills', 'turbo-studio');

const tempDirs = [];

function makeTempDir(prefix = 'ts-pkg-') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

after(() => {
  for (const dir of tempDirs) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // best-effort cleanup
    }
  }
});

function runNodeScript(scriptPath, args = []) {
  try {
    const stdout = execFileSync(process.execPath, [scriptPath, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    return { status: 0, stdout, stderr: '' };
  } catch (err) {
    return {
      status: typeof err.status === 'number' ? err.status : 1,
      stdout: typeof err.stdout === 'string' ? err.stdout : '',
      stderr: typeof err.stderr === 'string' ? err.stderr : '',
    };
  }
}

const REQUIRED_SKILL_FILES = [
  'SKILL.md',
  'LICENSE',
  'references/workflow-shift-left.md',
  'references/creative-elevation.md',
  'references/craft-and-aigc-pitfalls.md',
  'references/de-ai-slop-zh-en.md',
  'references/critic-rubric.md',
  'references/spec-schema.md',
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
  'templates/CONTRACT.md',
  'templates/_example.mjs',
];

function createValidSyntheticSkill(baseDir, overrides = {}) {
  const skillDir = path.join(baseDir, 'skill');
  fs.mkdirSync(skillDir, { recursive: true });

  const defaultSkillMd = [
    '---',
    'name: turbo-studio',
    'description: "全能短视频与中视频剧本、分镜及 AIGC 制片优先 Spec 生成器；适用于从零共创创意全案或围绕现成旁白与表格脚本设计视觉方案。"',
    'metadata:',
    '  version: "1.0.0"',
    '---',
    '',
    '# turbo-studio',
    '',
    '- [双入口手册](references/workflow-shift-left.md)',
    '- [创意拉升](references/creative-elevation.md)',
    '- [视听排雷](references/craft-and-aigc-pitfalls.md)',
    '- [数据契约](references/spec-schema.md)',
    '- [盲审标尺](references/critic-rubric.md)',
    '',
    '示例代码块中假链接不误报：',
    '```markdown',
    '[fake](references/NonExistent-File.md)',
    '```',
    '行内代码 `[inline-fake](references/Missing.md)` 也不误报。',
    '',
  ].join('\n');

  for (const rel of REQUIRED_SKILL_FILES) {
    const full = path.join(skillDir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    if (overrides[rel] !== undefined) {
      if (overrides[rel] === null) {
        continue; // omit file intentionally
      }
      fs.writeFileSync(full, overrides[rel], 'utf8');
    } else if (rel === 'SKILL.md') {
      fs.writeFileSync(full, defaultSkillMd, 'utf8');
    } else if (rel === 'LICENSE') {
      fs.writeFileSync(full, 'MIT License\n\nCopyright (c) 2026 turbo-studio contributors\n', 'utf8');
    } else if (rel.endsWith('.md')) {
      fs.writeFileSync(full, `# ${path.basename(rel)}\n\n回看 [SKILL.md](../SKILL.md)。\n`, 'utf8');
    } else {
      fs.writeFileSync(full, `// stub ${rel}\nexport const ok = true;\n`, 'utf8');
    }
  }

  return skillDir;
}

describe('validate-package.mjs static package health checks', () => {
  it('passes on the real repository skills/turbo-studio/ package with zero errors', () => {
    const res = runNodeScript(VALIDATE_SCRIPT, ['--skill-dir', LIVE_SKILL_DIR, '--json']);
    const data = JSON.parse(res.stdout);
    assert.equal(res.status, 0, `Expected real skills/turbo-studio/ to pass check-pkg, got errors: ${JSON.stringify(data.errors)}`);
    assert.equal(data.ok, true);
    assert.equal(data.exit_code, 0);
    assert.equal(data.errors.length, 0);
    assert.equal(data.frontmatter?.name, 'turbo-studio');
    assert.equal(data.frontmatter?.license, 'MIT');
    assert.equal(data.frontmatter?.disable_model_invocation, true);
    assert.ok(data.summary.skill_md_lines <= 300, `SKILL.md lines (${data.summary.skill_md_lines}) must be <= 300`);
  });

  it('passes on a valid synthetic 300-line skill package and ignores code-block links', () => {
    const tmp = makeTempDir('ts-pkg-valid-');
    const padLines = Array.from({ length: 282 }, (_, idx) => `第 ${idx + 1} 行说明文本。`);
    const skillMd300 = [
      '---',
      'name: turbo-studio',
      'description: "全能中短视频剧本与 AIGC 制片优先制作方案生成器；用于从零激发创意或围绕定稿旁白表格做视觉设计。"',
      'metadata:',
      '  version: "1.0.0"',
      '---',
      '# 路由',
      '[契约](references/spec-schema.md)',
      '```md',
      '[ignored](references/DoesNotExist.md)',
      '```',
      '行内 `[ignored](references/AlsoMissing.md)`',
      ...padLines,
      // total = 12 + 282 = 294 lines; add 6 more for exact 300 lines
      'line-295',
      'line-296',
      'line-297',
      'line-298',
      'line-299',
      'line-300',
    ].join('\n') + '\n';

    const skillDir = createValidSyntheticSkill(tmp, { 'SKILL.md': skillMd300 });
    const res = runNodeScript(VALIDATE_SCRIPT, ['--skill-dir', skillDir, '--json']);
    const data = JSON.parse(res.stdout);
    assert.equal(res.status, 0, JSON.stringify(data.errors));
    assert.equal(data.ok, true);
    assert.equal(data.summary.skill_md_lines, 300);
  });

  it('rejects SKILL.md exceeding 300 lines (SKILL_LINE_LIMIT)', () => {
    const tmp = makeTempDir('ts-pkg-301-');
    const body = Array.from({ length: 295 }, (_, idx) => `行 ${idx + 1}`).join('\n');
    const skillMd301 = [
      '---',
      'name: turbo-studio',
      'description: "适用于中短视频剧本与制片方案生成的技能。"',
      'metadata:',
      '  version: "1.0.0"',
      '---',
      body,
    ].join('\n') + '\n'; // 6 + 295 = 301 lines

    const skillDir = createValidSyntheticSkill(tmp, { 'SKILL.md': skillMd301 });
    const res = runNodeScript(VALIDATE_SCRIPT, ['--skill-dir', skillDir, '--json']);
    const data = JSON.parse(res.stdout);
    assert.equal(res.status, 1);
    assert.equal(data.ok, false);
    assert.ok(data.errors.some((e) => e.code === 'SKILL_LINE_LIMIT'));
  });

  it('rejects invalid or missing YAML frontmatter fields', () => {
    const tmp1 = makeTempDir('ts-pkg-fm1-');
    const noFmDir = createValidSyntheticSkill(tmp1, { 'SKILL.md': '# No Frontmatter\n' });
    const r1 = runNodeScript(VALIDATE_SCRIPT, ['--skill-dir', noFmDir, '--json']);
    assert.equal(r1.status, 1);
    assert.ok(JSON.parse(r1.stdout).errors.some((e) => e.code === 'FRONTMATTER_MISSING'));

    const tmp2 = makeTempDir('ts-pkg-fm2-');
    const badNameDir = createValidSyntheticSkill(tmp2, {
      'SKILL.md': [
        '---',
        'name: wrong-skill',
        'description: "用于生成视频制作方案。"',
        'metadata:',
        '  version: ""',
        '---',
        '# Wrong',
        '',
      ].join('\n'),
    });
    const r2 = runNodeScript(VALIDATE_SCRIPT, ['--skill-dir', badNameDir, '--json']);
    const d2 = JSON.parse(r2.stdout);
    assert.equal(r2.status, 1);
    assert.ok(d2.errors.some((e) => e.code === 'FRONTMATTER_NAME_INVALID'));
    assert.ok(d2.errors.some((e) => e.code === 'FRONTMATTER_VERSION_INVALID'));
  });

  it('enforces W012: rejects multiline descriptions and workflow-spoiler descriptions', () => {
    const multilineCases = [
      [
        '---',
        'name: turbo-studio',
        'description: |',
        '  多行块标量描述。',
        'metadata:',
        '  version: "1.0.0"',
        '---',
        '# Body',
      ].join('\n') + '\n',
      [
        '---',
        'name: turbo-studio',
        'description: "第一行\\n第二行"',
        'metadata:',
        '  version: "1.0.0"',
        '---',
        '# Body',
      ].join('\n') + '\n',
    ];

    for (const content of multilineCases) {
      const tmp = makeTempDir('ts-pkg-w012-ml-');
      const skillDir = createValidSyntheticSkill(tmp, { 'SKILL.md': content });
      const res = runNodeScript(VALIDATE_SCRIPT, ['--skill-dir', skillDir, '--json']);
      const data = JSON.parse(res.stdout);
      assert.equal(res.status, 1);
      assert.ok(
        data.errors.some((e) => e.code === 'W012_MULTILINE_DESCRIPTION'),
        `Expected W012_MULTILINE_DESCRIPTION, got: ${JSON.stringify(data.errors)}`,
      );
    }

    const spoilerDescriptions = [
      '先做 Gate 1 定调，再做 Gate 2 资产圣经的剧本生成器。',
      '视频剧本工具：先起草初稿，再执行校验最后渲染交付。',
      '通过 validate -> render 流程输出制作手册。',
      '内置 L1/L2/L3 三层防线的视频方案工具。',
      '支持使用 --refresh-lock 刷新锁稿的脚本生成器。',
    ];

    for (const desc of spoilerDescriptions) {
      const tmp = makeTempDir('ts-pkg-w012-sp-');
      const skillDir = createValidSyntheticSkill(tmp, {
        'SKILL.md': [
          '---',
          'name: turbo-studio',
          `description: "${desc}"`,
          'metadata:',
          '  version: "1.0.0"',
          '---',
          '# Body',
          '',
        ].join('\n'),
      });
      const res = runNodeScript(VALIDATE_SCRIPT, ['--skill-dir', skillDir, '--json']);
      const data = JSON.parse(res.stdout);
      assert.equal(res.status, 1, `Expected W012 spoiler rejection for: ${desc}`);
      assert.ok(
        data.errors.some((e) => e.code === 'W012_WORKFLOW_SPOILER'),
        `Expected W012_WORKFLOW_SPOILER for "${desc}", got: ${JSON.stringify(data.errors)}`,
      );
    }
  });

  it('detects case-sensitive link mismatches, broken links, escaping links, and backslashes even on Windows', () => {
    const tmp = makeTempDir('ts-pkg-links-');
    const skillDir = createValidSyntheticSkill(tmp, {
      'SKILL.md': [
        '---',
        'name: turbo-studio',
        'description: "中短视频剧本与分镜制作方案生成器。"',
        'metadata:',
        '  version: "1.0.0"',
        '---',
        '# 链接测试',
        '- [大小写错](references/Spec-Schema.md)',
        '- [断链](references/does-not-exist.md)',
        '- [越界](../README.md)',
        '- [反斜杠](references\\critic-rubric.md)',
        '',
      ].join('\n'),
    });

    const res = runNodeScript(VALIDATE_SCRIPT, ['--skill-dir', skillDir, '--json']);
    const data = JSON.parse(res.stdout);
    assert.equal(res.status, 1);
    const codes = new Set(data.errors.map((e) => e.code));
    assert.ok(codes.has('LINK_CASE_MISMATCH'), `Missing LINK_CASE_MISMATCH in ${JSON.stringify(data.errors)}`);
    assert.ok(codes.has('LINK_BROKEN'), `Missing LINK_BROKEN in ${JSON.stringify(data.errors)}`);
    assert.ok(codes.has('LINK_ESCAPES_SKILL'), `Missing LINK_ESCAPES_SKILL in ${JSON.stringify(data.errors)}`);
    assert.ok(codes.has('LINK_BACKSLASH'), `Missing LINK_BACKSLASH in ${JSON.stringify(data.errors)}`);
  });

  it('rejects CRLF line endings, UTF-8 BOM, missing required modules, node_modules, and junk files', () => {
    const tmp = makeTempDir('ts-pkg-hygiene-');
    const skillDir = createValidSyntheticSkill(tmp, {
      'references/spec-schema.md': '# Spec Schema\r\nCRLF line\r\n',
      'scripts/lib/hashes.mjs': '\uFEFFexport const x = 1;\n',
      'scripts/lib/selftest.mjs': null,
    });
    fs.mkdirSync(path.join(skillDir, 'node_modules', 'fake-pkg'), { recursive: true });
    fs.writeFileSync(path.join(skillDir, '.DS_Store'), 'junk', 'utf8');

    const res = runNodeScript(VALIDATE_SCRIPT, ['--skill-dir', skillDir, '--json']);
    const data = JSON.parse(res.stdout);
    assert.equal(res.status, 1);
    const codes = new Set(data.errors.map((e) => e.code));
    assert.ok(codes.has('LINE_ENDING_NOT_LF'));
    assert.ok(codes.has('UTF8_BOM_FORBIDDEN'));
    assert.ok(codes.has('REQUIRED_FILE_MISSING'));
    assert.ok(codes.has('NODE_MODULES_FORBIDDEN'));
    assert.ok(codes.has('UNEXPECTED_JUNK_FILE'));
  });

  it('returns exit code 2 with JSON error envelope on unknown CLI flag', () => {
    const res = runNodeScript(VALIDATE_SCRIPT, ['--unknown-flag', '--json']);
    assert.equal(res.status, 2);
    const data = JSON.parse(res.stdout);
    assert.equal(data.ok, false);
    assert.equal(data.exit_code, 2);
  });
});

describe('sync-skill.mjs atomic mirror sync & safety guards', () => {
  it('syncs cleanly with LF normalization, passes --check, detects drift, and retains previous backup on re-sync', () => {
    const tmp = makeTempDir('ts-sync-ok-');
    const srcDir = createValidSyntheticSkill(tmp, {
      'references/spec-schema.md': '# Schema v1\r\nLine two\r\n',
    });
    // Add a small binary payload to confirm non-text files stay byte-exact
    const binBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff]);
    fs.writeFileSync(path.join(srcDir, 'sample.png'), binBytes);

    // Target directory with Chinese characters and spaces
    const destDir = path.join(tmp, '目标 技能目录', 'turbo-studio');

    // 1. Initial sync
    const sync1 = runNodeScript(SYNC_SCRIPT, ['--src', srcDir, '--dest', destDir, '--json']);
    const d1 = JSON.parse(sync1.stdout);
    assert.equal(sync1.status, 0, sync1.stdout + sync1.stderr);
    assert.equal(d1.ok, true);
    assert.equal(d1.mode, 'sync');
    assert.ok(d1.files_lf_normalized >= 1);

    // Text file normalized to LF; binary file kept byte-exact
    const syncedMd = fs.readFileSync(path.join(destDir, 'references', 'spec-schema.md'));
    assert.equal(syncedMd.includes(Buffer.from('\r\n')), false);
    assert.equal(syncedMd.toString('utf8'), '# Schema v1\nLine two\n');
    const syncedBin = fs.readFileSync(path.join(destDir, 'sample.png'));
    assert.deepEqual(syncedBin, binBytes);

    // 2. --check passes immediately after sync
    const chkOk = runNodeScript(SYNC_SCRIPT, ['--src', srcDir, '--dest', destDir, '--check', '--json']);
    const dChkOk = JSON.parse(chkOk.stdout);
    assert.equal(chkOk.status, 0);
    assert.equal(dChkOk.in_sync, true);

    // 3. Introduce CRLF drift + extra file + missing file in dest -> --check fails with exit 1
    fs.writeFileSync(path.join(destDir, 'references', 'spec-schema.md'), '# Schema v1\r\nLine two\r\n', 'utf8');
    fs.writeFileSync(path.join(destDir, 'extra-rogue.txt'), 'rogue\n', 'utf8');
    fs.unlinkSync(path.join(destDir, 'references', 'critic-rubric.md'));
    const chkDrift = runNodeScript(SYNC_SCRIPT, ['--src', srcDir, '--dest', destDir, '--check', '--json']);
    const dDrift = JSON.parse(chkDrift.stdout);
    assert.equal(chkDrift.status, 1);
    assert.equal(dDrift.in_sync, false);
    assert.ok(dDrift.modified.includes('references/spec-schema.md'));
    assert.ok(dDrift.extra.includes('extra-rogue.txt'));
    assert.ok(dDrift.missing.includes('references/critic-rubric.md'));

    // 4. Update source & re-sync -> swaps atomically and preserves previous backup
    fs.writeFileSync(path.join(srcDir, 'references', 'spec-schema.md'), '# Schema v2\nUpdated\n', 'utf8');
    const sync2 = runNodeScript(SYNC_SCRIPT, ['--src', srcDir, '--dest', destDir, '--json']);
    const d2 = JSON.parse(sync2.stdout);
    assert.equal(sync2.status, 0, sync2.stdout + sync2.stderr);
    assert.equal(d2.ok, true);
    assert.ok(typeof d2.backup_path === 'string' && fs.existsSync(d2.backup_path));
    assert.equal(fs.existsSync(path.join(d2.backup_path, 'extra-rogue.txt')), true);
    assert.equal(fs.existsSync(path.join(destDir, 'extra-rogue.txt')), false);
    assert.equal(fs.readFileSync(path.join(destDir, 'references', 'spec-schema.md'), 'utf8'), '# Schema v2\nUpdated\n');

    // Final --check is back in sync
    const chkAfter = runNodeScript(SYNC_SCRIPT, ['--src', srcDir, '--dest', destDir, '--check', '--json']);
    assert.equal(chkAfter.status, 0);

    // 5. When dest lives inside a "skills" parent directory, backup must be placed OUTSIDE skills/ discovery root
    const globalRootSim = path.join(tmp, 'sim-config');
    const skillsRootSim = path.join(globalRootSim, 'skills');
    const skillDestSim = path.join(skillsRootSim, 'turbo-studio');
    assert.equal(runNodeScript(SYNC_SCRIPT, ['--src', srcDir, '--dest', skillDestSim, '--json']).status, 0);
    fs.writeFileSync(path.join(srcDir, 'references', 'spec-schema.md'), '# Schema v3\n', 'utf8');
    const syncSkillsParent = runNodeScript(SYNC_SCRIPT, ['--src', srcDir, '--dest', skillDestSim, '--json']);
    const dSkillsParent = JSON.parse(syncSkillsParent.stdout);
    assert.equal(syncSkillsParent.status, 0);
    assert.deepEqual(fs.readdirSync(skillsRootSim), ['turbo-studio'], 'skills/ discovery root must not contain backup directories');
    assert.ok(dSkillsParent.backup_path.startsWith(path.join(globalRootSim, '.skill-backups')));
  });

  it('refuses to overwrite an unknown non-empty target directory', () => {
    const tmp = makeTempDir('ts-sync-unknown-');
    const srcDir = createValidSyntheticSkill(tmp);
    const destDir = path.join(tmp, 'some-existing-folder');
    fs.mkdirSync(destDir, { recursive: true });
    fs.writeFileSync(path.join(destDir, 'important-user-file.txt'), 'do not touch\n', 'utf8');

    const res = runNodeScript(SYNC_SCRIPT, ['--src', srcDir, '--dest', destDir, '--json']);
    const data = JSON.parse(res.stdout);
    assert.equal(res.status, 1);
    assert.equal(data.ok, false);
    assert.equal(data.code, 'TARGET_UNKNOWN_NON_EMPTY');
    assert.equal(fs.readFileSync(path.join(destDir, 'important-user-file.txt'), 'utf8'), 'do not touch\n');
  });

  it('rejects overlapping src and dest paths (identical, nested child, ancestor)', () => {
    const tmp = makeTempDir('ts-sync-overlap-');
    const srcDir = createValidSyntheticSkill(tmp);

    const cases = [
      [srcDir, srcDir],
      [srcDir, path.join(srcDir, 'nested-dest')],
      [path.join(srcDir, 'references'), srcDir],
    ];

    for (const [s, d] of cases) {
      const res = runNodeScript(SYNC_SCRIPT, ['--src', s, '--dest', d, '--json']);
      const data = JSON.parse(res.stdout);
      assert.equal(res.status, 1, `Expected overlap rejection for src=${s}, dest=${d}`);
      assert.equal(data.code, 'PATH_OVERLAP');
    }
  });

  it('rejects symlinks / NTFS junctions in src, dest, and dest immediate parent', () => {
    const tmp = makeTempDir('ts-sync-link-');
    const srcDir = createValidSyntheticSkill(tmp);
    const decoyTarget = path.join(tmp, 'decoy-dir');
    fs.mkdirSync(decoyTarget, { recursive: true });

    const linkType = process.platform === 'win32' ? 'junction' : 'dir';

    // Case 1: dest itself is a junction/symlink
    const destJunction = path.join(tmp, 'dest-link');
    fs.symlinkSync(decoyTarget, destJunction, linkType);
    const r1 = runNodeScript(SYNC_SCRIPT, ['--src', srcDir, '--dest', destJunction, '--json']);
    assert.equal(r1.status, 1);
    assert.equal(JSON.parse(r1.stdout).code, 'SYMLINK_FORBIDDEN');

    // Case 2: dest immediate parent is a junction/symlink
    const parentJunction = path.join(tmp, 'parent-link');
    fs.symlinkSync(decoyTarget, parentJunction, linkType);
    const destUnderParentLink = path.join(parentJunction, 'turbo-studio');
    const r2 = runNodeScript(SYNC_SCRIPT, ['--src', srcDir, '--dest', destUnderParentLink, '--json']);
    assert.equal(r2.status, 1);
    assert.equal(JSON.parse(r2.stdout).code, 'SYMLINK_FORBIDDEN');

    // Case 3: a junction/symlink exists inside src
    const srcInsideLink = path.join(srcDir, 'linked-sub');
    fs.symlinkSync(decoyTarget, srcInsideLink, linkType);
    const freshDest = path.join(tmp, 'clean-dest');
    const r3 = runNodeScript(SYNC_SCRIPT, ['--src', srcDir, '--dest', freshDest, '--json']);
    assert.equal(r3.status, 1);
    assert.equal(JSON.parse(r3.stdout).code, 'SYMLINK_FORBIDDEN');
  });

  it('supports --list-targets, --target, --project, and rejects conflicting flags', () => {
    const listRes = runNodeScript(SYNC_SCRIPT, ['--list-targets', '--json']);
    assert.equal(listRes.status, 0, listRes.stdout + listRes.stderr);
    const listData = JSON.parse(listRes.stdout);
    assert.equal(listData.ok, true);
    const targetNames = new Set(listData.targets.map((t) => t.target));
    for (const expected of ['claude', 'codex', 'cursor', 'antigravity', 'gemini-cli', 'opencode', 'windsurf', 'agents']) {
      assert.ok(targetNames.has(expected), `Missing preset target: ${expected}`);
    }

    const tmp = makeTempDir('ts-sync-presets-');
    const srcDir = createValidSyntheticSkill(tmp);
    const projDir = path.join(tmp, 'demo-repo');
    fs.mkdirSync(projDir, { recursive: true });

    // --project alone defaults to .agents/skills/turbo-studio
    const rProj = runNodeScript(SYNC_SCRIPT, ['--src', srcDir, '--project', projDir, '--json']);
    const dProj = JSON.parse(rProj.stdout);
    assert.equal(rProj.status, 0, rProj.stdout + rProj.stderr);
    assert.equal(dProj.dest, path.join(projDir, '.agents', 'skills', 'turbo-studio'));
    assert.equal(runNodeScript(SYNC_SCRIPT, ['--src', srcDir, '--project', projDir, '--check', '--json']).status, 0);

    // --target claude --project <dir> installs to .claude/skills/turbo-studio
    const rClaudeProj = runNodeScript(SYNC_SCRIPT, [
      '--src',
      srcDir,
      '--target',
      'claude',
      '--project',
      projDir,
      '--json',
    ]);
    const dClaudeProj = JSON.parse(rClaudeProj.stdout);
    assert.equal(rClaudeProj.status, 0, rClaudeProj.stdout + rClaudeProj.stderr);
    assert.equal(dClaudeProj.dest, path.join(projDir, '.claude', 'skills', 'turbo-studio'));
    assert.equal(
      runNodeScript(SYNC_SCRIPT, ['--src', srcDir, '--target', 'claude', '--project', projDir, '--check', '--json']).status,
      0,
    );

    // Unknown target and conflicting --dest + --target return exit code 2
    const rBadTarget = runNodeScript(SYNC_SCRIPT, ['--target', 'nonexistent-agent', '--json']);
    assert.equal(rBadTarget.status, 2);
    assert.equal(JSON.parse(rBadTarget.stdout).exit_code, 2);

    const rConflict = runNodeScript(SYNC_SCRIPT, [
      '--target',
      'claude',
      '--dest',
      path.join(tmp, 'custom'),
      '--json',
    ]);
    assert.equal(rConflict.status, 2);
    assert.equal(JSON.parse(rConflict.stdout).exit_code, 2);
  });
});

describe('distribution repository layout, license, and plugin manifests', () => {
  it('provides matching MIT LICENSE files, LF .gitattributes, and consistent .claude-plugin manifests', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
    assert.equal(pkg.license, 'MIT');
    assert.equal(pkg.bin['turbo-studio'], './skills/turbo-studio/scripts/turbo-studio.mjs');

    const rootLicense = fs.readFileSync(path.join(REPO_ROOT, 'LICENSE'), 'utf8');
    const skillLicense = fs.readFileSync(path.join(LIVE_SKILL_DIR, 'LICENSE'), 'utf8');
    assert.match(rootLicense, /MIT License/);
    assert.equal(rootLicense, skillLicense);
    assert.equal(rootLicense.includes('\r\n'), false);

    const gitattributes = fs.readFileSync(path.join(REPO_ROOT, '.gitattributes'), 'utf8');
    assert.match(gitattributes, /\* text=auto eol=lf/);

    const pluginRaw = fs.readFileSync(path.join(REPO_ROOT, '.claude-plugin', 'plugin.json'), 'utf8');
    const marketplaceRaw = fs.readFileSync(path.join(REPO_ROOT, '.claude-plugin', 'marketplace.json'), 'utf8');
    assert.equal(pluginRaw.includes('\r\n'), false);
    assert.equal(marketplaceRaw.includes('\r\n'), false);

    const pluginJson = JSON.parse(pluginRaw);
    const marketplaceJson = JSON.parse(marketplaceRaw);
    assert.equal(pluginJson.name, 'turbo-studio');
    assert.equal(pluginJson.version, pkg.version);
    assert.equal(pluginJson.license, 'MIT');

    assert.equal(typeof marketplaceJson.name, 'string');
    assert.ok(marketplaceJson.owner && typeof marketplaceJson.owner.name === 'string');
    assert.ok(Array.isArray(marketplaceJson.plugins) && marketplaceJson.plugins.length >= 1);
    const entry = marketplaceJson.plugins.find((p) => p.name === 'turbo-studio');
    assert.ok(entry, 'marketplace.json must register turbo-studio plugin');
    assert.equal(entry.source, './');
    assert.equal(entry.version, pkg.version);
  });
});
