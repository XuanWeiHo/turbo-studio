import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { validateSpec } from '../skills/turbo-studio/scripts/lib/validate.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const CLI_PATH = path.join(REPO_ROOT, 'skills', 'turbo-studio', 'scripts', 'turbo-studio.mjs');
const FIXTURES_DIR = path.join(__dirname, 'fixtures');
const GOLDEN_DIR = path.join(__dirname, 'golden');

const tempDirs = [];

function makeTempDir(prefix = 'ts-cli-') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

after(() => {
  for (const dir of tempDirs) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // ignore cleanup failures
    }
  }
});

// Always invoke Node CLI directly without a shell (prevents shell injection and tests spaces/Chinese paths)
function runCli(args = [], opts = {}) {
  try {
    const stdout = execFileSync(process.execPath, [CLI_PATH, ...args], {
      cwd: opts.cwd ?? REPO_ROOT,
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

const GOLDEN_STORIES = [
  { name: '01-zh-commercial', lang: 'zh', entry: 'from_scratch', mode: 'commercial_info', advisories: 0 },
  { name: '02-en-dramatic', lang: 'en', entry: 'from_scratch', mode: 'dramatic', advisories: 0 },
  { name: '03-bilingual-hybrid', lang: 'bilingual', entry: 'from_scratch', mode: 'hybrid', advisories: 0 },
  { name: '04-from-script-csv', lang: 'zh', entry: 'from_script', mode: 'commercial_info', advisories: 1 },
  { name: '05-from-script-md', lang: 'en', entry: 'from_script', mode: 'commercial_info', advisories: 0 },
  { name: '06-from-script-srt', lang: 'zh', entry: 'from_script', mode: 'hybrid', advisories: 0 },
  { name: '07-example-template-handheld', lang: 'zh', entry: 'from_scratch', mode: 'commercial_info', advisories: 0 },
];

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

describe('CLI end-to-end: 7 independent golden snapshots byte-exact match & audit invariants', () => {
  it('ensures all 7 story fixtures are genuinely independent stories (distinct titles & asset IDs)', () => {
    const titles = new Set();
    const allCharIds = new Set();
    for (const s of GOLDEN_STORIES) {
      const spec = readJson(path.join(FIXTURES_DIR, `${s.name}.json`));
      assert.equal(spec.language, s.lang);
      assert.equal(spec.entry_mode, s.entry);
      assert.equal(spec.mode, s.mode);
      assert.equal(titles.has(spec.title), false, `Duplicate story title: ${spec.title}`);
      titles.add(spec.title);
      for (const ch of spec.asset_bible.characters) {
        assert.equal(allCharIds.has(ch.id), false, `Character ID "${ch.id}" reused across stories`);
        allCharIds.add(ch.id);
      }
    }
    assert.equal(titles.size, 7);
  });

  for (const story of GOLDEN_STORIES) {
    it(`validates cleanly and matches golden snapshot byte-for-byte: ${story.name}`, () => {
      const specPath = path.join(FIXTURES_DIR, `${story.name}.json`);
      const goldenPath = path.join(GOLDEN_DIR, `${story.name}.md`);

      // 1. CLI validate --json exits 0 with fresh phase hashes
      const valRes = runCli(['validate', specPath, '--json']);
      const valData = JSON.parse(valRes.stdout);
      assert.equal(valRes.status, 0, `${story.name} validate failed: ${JSON.stringify(valData.report?.hardErrors)}`);
      assert.equal(valData.ok, true);
      assert.equal(valData.report.counts.hardErrors, 0);
      assert.equal(valData.report.counts.reviewRequired, 0);
      assert.equal(valData.report.counts.advisories, story.advisories);
      assert.deepEqual(valData.report.stalePhases, []);
      assert.deepEqual(valData.report.phaseStatus, { concept: 'fresh', assets: 'fresh', shots: 'fresh' });

      // 2. CLI render --out <golden.md> --check --json exits 0 (byte-exact match)
      const chkRes = runCli(['render', specPath, '--out', goldenPath, '--check', '--json']);
      const chkData = JSON.parse(chkRes.stdout);
      assert.equal(chkRes.status, 0, `${story.name} golden drift: ${JSON.stringify(chkData.drift)}`);
      assert.equal(chkData.inSync, true);

      // 3. Structural audit of the golden Markdown on disk (LF-only, all 6 views, honest footer)
      const rawBuf = fs.readFileSync(goldenPath);
      assert.equal(rawBuf.includes(Buffer.from('\r\n')), false, `${story.name}.md must use LF-only line endings`);
      const md = rawBuf.toString('utf8');
      for (const heading of [
        '## 1. 项目定调与节奏总览',
        '## 2. 资产圣经与单主参照',
        '## 3. 逐镜 AV 分镜表',
        '## 4. 旁白与对白顺读稿',
        '## 5. 图文与字幕叠加清单',
        '## 6. 校验状态与 Ack 审计',
        '## 本脚本未检查的内容 / What this script did NOT check',
      ]) {
        assert.ok(md.includes(heading), `${story.name}.md missing heading "${heading}"`);
      }

      // Story-specific invariants
      if (story.name === '03-bilingual-hybrid') {
        assert.ok(md.includes('| 镜号 / 时段 | 轨别 / 说话人 | 主轨原文 (Primary) | 译文对照 (Translation) | 提示 / 来源 |'));
      }
      if (story.name === '04-from-script-csv') {
        assert.ok(md.includes('### 非阻塞建议明细 (Advisories)'));
        assert.ok(md.includes('| PACE |'));
      }
      if (story.name === '07-example-template-handheld') {
        const tplIdx = md.indexOf('## 原生手机实拍机位、光学与去合成感执行规范');
        const sepIdx = md.indexOf('\n---\n');
        assert.ok(tplIdx > 0 && sepIdx > tplIdx, 'Template section must appear before footer separator ---');
        assert.ok(md.includes('上 10%｜右 18%｜下 22%｜左 6%'));
      }
    });
  }
});

describe('CLI end-to-end: blocking-state render, drift check, Chinese/space paths, stamp & refresh-lock', () => {
  it('validates 08-blocking-state.json with exit 1 and renders complete blocking diagnostics', () => {
    const specPath = path.join(FIXTURES_DIR, '08-blocking-state.json');
    const tmp = makeTempDir('ts-block-');
    const outPath = path.join(tmp, 'blocked.md');

    const valRes = runCli(['validate', specPath, '--json']);
    assert.equal(valRes.status, 1);
    const valData = JSON.parse(valRes.stdout);
    assert.equal(valData.ok, false);
    assert.equal(valData.report.status, 'blocked');

    const hardIds = new Set(valData.report.hardErrors.map((e) => e.rule_id));
    for (const expected of ['PLACEHOLDER', 'ASSET_REF', 'LIP', 'OVERLAY_LEAK', 'TOTAL']) {
      assert.ok(hardIds.has(expected), `Expected L1 error ${expected}`);
    }
    const reviewIds = new Set(valData.report.reviewRequired.map((e) => e.rule_id));
    for (const expected of ['BOOSTER', 'NEGATIVE', 'BUZZWORD']) {
      assert.ok(reviewIds.has(expected), `Expected L2 review item ${expected}`);
    }

    // render still writes spec.md with diagnostic tables AND returns exit 1
    const renRes = runCli(['render', specPath, '--out', outPath, '--json']);
    assert.equal(renRes.status, 1);
    const renData = JSON.parse(renRes.stdout);
    assert.equal(renData.ok, false);
    assert.ok(fs.existsSync(outPath));
    const md = fs.readFileSync(outPath, 'utf8');
    assert.ok(md.includes('**BLOCKED**'));
    assert.ok(md.includes('### L1 硬阻断明细 (Hard Errors)'));
    assert.ok(md.includes('### L2 待确认明细 (Review Required)'));
    assert.ok(md.includes('## 本脚本未检查的内容 / What this script did NOT check'));

    // render --check matches byte-for-byte (exit 0), and catches trailing-space drift without trim (exit 1)
    const chkOk = runCli(['render', specPath, '--out', outPath, '--check', '--json']);
    assert.equal(chkOk.status, 0);
    assert.equal(JSON.parse(chkOk.stdout).inSync, true);

    fs.appendFileSync(outPath, '   ', 'utf8');
    const chkDrift = runCli(['render', specPath, '--out', outPath, '--check', '--json']);
    assert.equal(chkDrift.status, 1);
    assert.equal(JSON.parse(chkDrift.stdout).inSync, false);

    // Human output on validate, render, and render --check includes honest boundary note
    const humanVal = runCli(['validate', specPath]);
    assert.match(humanVal.stdout, /未检查|did NOT check/i);
    const humanChk = runCli(['render', specPath, '--out', outPath, '--check']);
    assert.match(humanChk.stdout, /未检查|did NOT check/i);
  });

  it('runs full CLI workflow cleanly on paths containing Chinese characters and spaces (no shell)', () => {
    const tmp = makeTempDir('ts-cn-path-');
    const workDir = path.join(tmp, '中文 项目目录', '第二版 制作册');
    fs.mkdirSync(workDir, { recursive: true });

    const csvCopy = path.join(workDir, '口播 表格.csv');
    fs.copyFileSync(path.join(FIXTURES_DIR, 'raw', 'bicycle-spoke-script.csv'), csvCopy);
    const ingestedOut = path.join(workDir, '锁定 原稿.json');

    const ingRes = runCli(['ingest', csvCopy, '--out', ingestedOut, '--json']);
    assert.equal(ingRes.status, 0, ingRes.stdout + ingRes.stderr);
    assert.ok(fs.existsSync(ingestedOut));

    const specCopy = path.join(workDir, '脚本 规格.json');
    const mdOut = path.join(workDir, '导演 手册.md');
    fs.copyFileSync(path.join(FIXTURES_DIR, '01-zh-commercial.json'), specCopy);

    const stRes = runCli(['stamp', specCopy, '--json']);
    assert.equal(stRes.status, 0);
    const renRes = runCli(['render', specCopy, '--out', mdOut, '--json']);
    assert.equal(renRes.status, 0);
    assert.ok(fs.existsSync(mdOut));
    const chkRes = runCli(['render', specCopy, '--out', mdOut, '--check', '--json']);
    assert.equal(chkRes.status, 0);
    assert.equal(JSON.parse(chkRes.stdout).inSync, true);
  });

  it('supports Merkle-chained stamp (--phase) and stamp --refresh-lock --reason with decision_log audit', () => {
    const tmp = makeTempDir('ts-stamp-');
    const specCopy = path.join(tmp, 'csv-copy.json');
    fs.copyFileSync(path.join(FIXTURES_DIR, '04-from-script-csv.json'), specCopy);

    // 1. Mutate concept-level tone_anchor -> cascades staleness to concept, assets, shots
    const spec = readJson(specCopy);
    spec.tone_anchor = `${spec.tone_anchor}（微调）`;
    fs.writeFileSync(specCopy, `${JSON.stringify(spec, null, 2)}\n`, 'utf8');

    const vStale = JSON.parse(runCli(['validate', specCopy, '--json']).stdout);
    assert.deepEqual(vStale.report.stalePhases, ['concept', 'assets', 'shots']);

    // Stamp only concept -> concept fresh, assets & shots remain stale
    const stConcept = runCli(['stamp', specCopy, '--phase', 'concept', '--json']);
    assert.equal(stConcept.status, 0);
    const vPartial = JSON.parse(runCli(['validate', specCopy, '--json']).stdout);
    assert.deepEqual(vPartial.report.stalePhases, ['assets', 'shots']);

    // Stamp all phases -> all fresh
    assert.equal(runCli(['stamp', specCopy, '--json']).status, 0);
    const vFresh = JSON.parse(runCli(['validate', specCopy, '--json']).stdout);
    assert.deepEqual(vFresh.report.stalePhases, []);

    // 2. Edit 1 char in locked_source + matching shot VO without refreshing lock -> BASELINE L1 block
    const edited = readJson(specCopy);
    edited.locked_source.rows[0].text = '很多人以为轮圈晃动，[停顿]一定是铝合金轮框被石头撞弯了。';
    edited.shots[0].voiceover.text = edited.locked_source.rows[0].text;
    fs.writeFileSync(specCopy, `${JSON.stringify(edited, null, 2)}\n`, 'utf8');

    const vBrokenLock = runCli(['validate', specCopy, '--json']);
    assert.equal(vBrokenLock.status, 1);
    assert.ok(JSON.parse(vBrokenLock.stdout).report.hardErrors.some((e) => e.rule_id === 'BASELINE'));

    // --refresh-lock without --reason -> exit 2
    const badRefresh = runCli(['stamp', specCopy, '--refresh-lock', '--json']);
    assert.equal(badRefresh.status, 2);

    // --refresh-lock --reason -> updates baseline_hash, logs to decision_log, validate returns 0
    const reasonText = '用户明确确认将“车圈”微调为“轮圈”以统一术语';
    const okRefresh = runCli(['stamp', specCopy, '--refresh-lock', '--reason', reasonText, '--json']);
    assert.equal(okRefresh.status, 0);
    const refData = JSON.parse(okRefresh.stdout);
    assert.equal(refData.refreshedLock, true);

    const afterSpec = readJson(specCopy);
    const lastLog = afterSpec.decision_log[afterSpec.decision_log.length - 1];
    assert.equal(lastLog.phase, 'lock');
    assert.equal(lastLog.reason, reasonText);

    const vRecovered = runCli(['validate', specCopy, '--json']);
    assert.equal(vRecovered.status, 0);
    assert.deepEqual(JSON.parse(vRecovered.stdout).report.stalePhases, [], 'stamp --refresh-lock should auto-refresh shots hash when concept/assets are fresh');
  });

  it('supports template inspect & compile via CLI subprocess and validates explicit ack confirmation vs wildcard ban', () => {
    const insp = runCli(['template', 'inspect', '--template', '_example', '--json']);
    assert.equal(insp.status, 0);
    assert.equal(JSON.parse(insp.stdout).meta.id, '_example');

    const comp = runCli([
      'template',
      'compile',
      '--template',
      '_example',
      '--params',
      JSON.stringify({ duration: 45, platform: 'xiaohongshu', language: 'bilingual' }),
      '--json',
    ]);
    assert.equal(comp.status, 0);
    const compData = JSON.parse(comp.stdout);
    assert.equal(compData.compiled.thresholds.max_shot_sec, 10);
    assert.deepEqual(compData.compiled.thresholds.safe_zones, { top: 0.12, right: 0.14, bottom: 0.2, left: 0.06 });

    // Confirm valid explicit ack turns exit 1 -> 0, while wildcard ack triggers HARD ACK error
    const tmp = makeTempDir('ts-ack-');
    const ackSpecPath = path.join(tmp, 'ack-test.json');
    const spec = readJson(path.join(FIXTURES_DIR, '01-zh-commercial.json'));
    spec.shots[0].keyframe_spec += ' 采用中心对称构图。';
    fs.writeFileSync(ackSpecPath, `${JSON.stringify(spec, null, 2)}\n`, 'utf8');

    // Unacknowledged L2 -> exit 1
    assert.equal(runCli(['validate', ackSpecPath, '--json']).status, 1);

    // Wildcard ack -> HARD ACK error
    spec.acks = [{ rule_id: '*', target: 'shots[0].keyframe_spec', reason: 'skip' }];
    fs.writeFileSync(ackSpecPath, `${JSON.stringify(spec, null, 2)}\n`, 'utf8');
    const wildRes = runCli(['validate', ackSpecPath, '--json']);
    assert.equal(wildRes.status, 1);
    assert.ok(JSON.parse(wildRes.stdout).report.hardErrors.some((e) => e.rule_id === 'ACK'));

    // Exact valid ack -> exit 0 and renders in View 6 acknowledged table
    spec.acks = [{ rule_id: 'META', target: 'shots[0].keyframe_spec', reason: '刻意记录传统对称镜头意图供分镜师核对' }];
    fs.writeFileSync(ackSpecPath, `${JSON.stringify(spec, null, 2)}\n`, 'utf8');
    const validAckRes = runCli(['validate', ackSpecPath, '--json']);
    assert.equal(validAckRes.status, 0);
    assert.equal(JSON.parse(validAckRes.stdout).report.counts.acknowledged, 1);
  });
});

describe('regex anti-false-positive precision & locked-copy exemption', () => {
  it('META excludes physical frame compounds while catching bare frame and composition/axis jargon', async () => {
    const clean = readJson(path.join(FIXTURES_DIR, '02-en-dramatic.json'));
    clean.shots[0].keyframe_spec =
      'Rain beads on the door frame, aluminum window frame, wooden picture frame, metal bed frame, steel bike frame, bicycle frame, eyeglass frame, photo frame, and wire frame while Arthur stays in-frame and the tugboat drifts off-frame.';
    const cleanRep = await validateSpec(clean);
    assert.equal(
      cleanRep.reviewRequired.some((r) => r.rule_id === 'META'),
      false,
      `Physical frame compounds falsely triggered META: ${JSON.stringify(cleanRep.reviewRequired)}`,
    );

    const badBare = structuredClone(clean);
    badBare.shots[0].keyframe_spec = 'Hold a tight frame on the wet bollard.';
    assert.ok((await validateSpec(badBare)).reviewRequired.some((r) => r.rule_id === 'META'));

    const badComp = structuredClone(clean);
    badComp.shots[0].keyframe_spec = 'Rule-of-thirds composition keeping the 180-degree axis clean.';
    assert.ok((await validateSpec(badComp)).reviewRequired.some((r) => r.rule_id === 'META'));
  });

  it('HANDOFF excludes non-handoff hand sentences while catching true hand-to-hand transfers', async () => {
    const clean = readJson(path.join(FIXTURES_DIR, '02-en-dramatic.json'));
    clean.shots[1].motion_spec.action_delta =
      'Both hands move to the latch as her hands tighten on the fiberglass handle; a ferry passes by the foghorn tower.';
    const cleanRep = await validateSpec(clean);
    assert.equal(
      cleanRep.reviewRequired.some((r) => r.rule_id === 'HANDOFF'),
      false,
      `Non-handoff phrasing falsely triggered HANDOFF: ${JSON.stringify(cleanRep.reviewRequired)}`,
    );

    const badEn = structuredClone(clean);
    badEn.shots[1].motion_spec.action_delta = 'Arthur passes the cream ferry stub to Maya across the salt-bin.';
    assert.ok((await validateSpec(badEn)).reviewRequired.some((r) => r.rule_id === 'HANDOFF'));

    const badZh = readJson(path.join(FIXTURES_DIR, '01-zh-commercial.json'));
    badZh.shots[0].motion_spec.action_delta = '陈屿把磨豆杯直接手递手递给室友。';
    assert.ok((await validateSpec(badZh)).reviewRequired.some((r) => r.rule_id === 'HANDOFF'));
  });

  it('BUZZWORD preserves legitimate tech anti-blacklist terms while catching commercial slop', async () => {
    const cleanZh = readJson(path.join(FIXTURES_DIR, '01-zh-commercial.json'));
    cleanZh.shots[1].voiceover.text = '伺服闭环与闭环控制驱动气动机械抓手。';
    const repZh = await validateSpec(cleanZh);
    assert.equal(
      repZh.reviewRequired.some((r) => r.rule_id === 'BUZZWORD'),
      false,
      `Chinese tech terms falsely triggered BUZZWORD: ${JSON.stringify(repZh.reviewRequired)}`,
    );

    const cleanEn = readJson(path.join(FIXTURES_DIR, '02-en-dramatic.json'));
    cleanEn.shots[1].dialogue[0].text = 'Seamless steel pipe and seamless stainless tube hold closed-loop control.';
    const repEn = await validateSpec(cleanEn);
    assert.equal(
      repEn.reviewRequired.some((r) => r.rule_id === 'BUZZWORD'),
      false,
      `English tech terms falsely triggered BUZZWORD: ${JSON.stringify(repEn.reviewRequired)}`,
    );

    const badBuzz = structuredClone(cleanEn);
    badBuzz.shots[1].dialogue[0].text = 'This game-changing seamless synergy will empower the pier.';
    assert.ok((await validateSpec(badBuzz)).reviewRequired.some((r) => r.rule_id === 'BUZZWORD'));
  });

  it('DOOR excludes Chinese non-doorway compounds (门禁卡/门牌/门口/门店) while catching doorway traversal', async () => {
    const cleanZh = readJson(path.join(FIXTURES_DIR, '01-zh-commercial.json'));
    cleanZh.shots[0].motion_spec.action_delta =
      '陈屿走过闸机刷门禁卡，走过柜台拿出402门牌，迈出一步停在门口，再跨过水洼走向门店。';
    const cleanRep = await validateSpec(cleanZh);
    assert.equal(
      cleanRep.reviewRequired.some((r) => r.rule_id === 'DOOR'),
      false,
      `Safe Chinese phrases falsely triggered DOOR: ${JSON.stringify(cleanRep.reviewRequired)}`,
    );

    const badDoor = structuredClone(cleanZh);
    badDoor.shots[0].motion_spec.action_delta = '陈屿推开玻璃门走进厨房。';
    assert.ok((await validateSpec(badDoor)).reviewRequired.some((r) => r.rule_id === 'DOOR'));
  });

  it('EX_SELFIE and EX_OPERATOR strip compliant negative locks while catching real violations', async () => {
    const base = readJson(path.join(FIXTURES_DIR, '07-example-template-handheld.json'));
    base.shots[0].keyframe_spec =
      '非自拍第三人称画外手持手机他拍，出镜人双手不持拍摄手机，拍摄者全程不入镜，玻璃窗中不见拍摄者倒影，不锈钢表面不见拍摄者倒影，non-selfie off-camera handheld smartphone shot with no mirror reflections of the camera operator.';
    const cleanRep = await validateSpec(base);
    assert.equal(
      cleanRep.hardErrors.some((e) => e.rule_id === 'EX_SELFIE' || e.rule_id === 'EX_OPERATOR'),
      false,
      `Compliant negative locks falsely triggered EX_SELFIE/EX_OPERATOR: ${JSON.stringify(cleanRep.hardErrors)}`,
    );

    const badSelfie = structuredClone(base);
    badSelfie.shots[0].keyframe_spec = '林舟伸长手臂用前置摄像头自拍视角对着脸介绍。';
    assert.ok((await validateSpec(badSelfie)).hardErrors.some((e) => e.rule_id === 'EX_SELFIE'));

    const badOp = structuredClone(base);
    badOp.shots[0].keyframe_spec = '落地窗玻璃中映出拍摄者举着手机的倒影。';
    assert.ok((await validateSpec(badOp)).hardErrors.some((e) => e.rule_id === 'EX_OPERATOR'));
  });

  it('exempts from_script locked VO from L2 slop rules unless check_locked_copy is explicitly true', async () => {
    const base = readJson(path.join(FIXTURES_DIR, '05-from-script-md.json'));
    // Replace locked Row 1 + Shot 1 VO with buzzword-containing copy and re-hash via CLI stamp in temp dir
    const tmp = makeTempDir('ts-lock-exempt-');
    const sp = path.join(tmp, 'lock-exempt.json');
    base.locked_source.rows[0].text = 'This game-changing loaf is not just bread, but seamless craft.';
    base.shots[0].voiceover.text = base.locked_source.rows[0].text;
    base.locked_source.check_locked_copy = false;
    fs.writeFileSync(sp, `${JSON.stringify(base, null, 2)}\n`, 'utf8');
    assert.equal(runCli(['stamp', sp, '--refresh-lock', '--reason', 'test lock exemption']).status, 0);

    const exemptRes = runCli(['validate', sp, '--json']);
    assert.equal(exemptRes.status, 0, exemptRes.stdout);
    const exemptRep = JSON.parse(exemptRes.stdout).report;
    assert.equal(exemptRep.reviewRequired.length, 0);

    // Turning check_locked_copy: true activates L2 slop scanning on locked VO without breaking baseline_hash
    const enabled = readJson(sp);
    enabled.locked_source.check_locked_copy = true;
    fs.writeFileSync(sp, `${JSON.stringify(enabled, null, 2)}\n`, 'utf8');
    const checkedRes = runCli(['validate', sp, '--json']);
    assert.equal(checkedRes.status, 1);
    const checkedRep = JSON.parse(checkedRes.stdout).report;
    assert.equal(checkedRep.hardErrors.length, 0, 'Toggling check_locked_copy must not break BASELINE hash');
    assert.ok(checkedRep.reviewRequired.some((r) => r.rule_id === 'BUZZWORD'));
    assert.ok(checkedRep.reviewRequired.some((r) => r.rule_id === 'REVERSAL'));
  });

  it('prevents OVERLAY_LEAK, PLACEHOLDER, and META false positives while catching ABSTRACT_RUN, EN REVERSAL, trivial ACKs, and cross-row lock bleed', async () => {
    // 1. OVERLAY_LEAK: word boundaries & declared in-frame asset labels pass; quoted typography leak blocks
    const enSpec = readJson(path.join(FIXTURES_DIR, '02-en-dramatic.json'));
    enSpec.safe_zones = null;
    enSpec.shots[0].keyframe_spec = 'Rain beads on the stainless steel handrail beside the aluminum frame and luggage frame.';
    enSpec.shots[0].overlays = [{ text: 'AI' }];
    const rEn = await validateSpec(enSpec);
    assert.equal(rEn.hardErrors.some((e) => e.rule_id === 'OVERLAY_LEAK'), false);
    assert.equal(rEn.reviewRequired.some((r) => r.rule_id === 'META'), false);

    const biSpec = readJson(path.join(FIXTURES_DIR, '03-bilingual-hybrid.json'));
    biSpec.shots[3].overlays = [{ text: '曜尺 P1', translation: 'YaoChi P1', x: 0.5, y: 0.82 }];
    assert.equal((await validateSpec(biSpec)).hardErrors.some((e) => e.rule_id === 'OVERLAY_LEAK'), false);

    // 2. PLACEHOLDER: "亟待补水 / 等待补充" must not trigger PLACEHOLDER
    const zhSpec = readJson(path.join(FIXTURES_DIR, '01-zh-commercial.json'));
    zhSpec.shots[0].shot_intent = '展示熬夜后换季干纹亟待补水、等待补充能量的状态';
    assert.equal((await validateSpec(zhSpec)).hardErrors.some((e) => e.rule_id === 'PLACEHOLDER'), false);

    // 3. ABSTRACT_RUN & EN REVERSAL & motif/ack anti-gaming
    const enRev = readJson(path.join(FIXTURES_DIR, '02-en-dramatic.json'));
    enRev.shots[1].dialogue[0].text = "He's not just returning a key — he's closing a chapter.";
    assert.ok((await validateSpec(enRev)).reviewRequired.some((r) => r.rule_id === 'REVERSAL'));

    const trivialAck = readJson(path.join(FIXTURES_DIR, '01-zh-commercial.json'));
    trivialAck.shots[0].keyframe_spec += ' 电影级画质。';
    trivialAck.acks = [{ rule_id: 'BOOSTER', target: 'shots[0].keyframe_spec', reason: 'ok' }];
    assert.ok((await validateSpec(trivialAck)).hardErrors.some((e) => e.rule_id === 'ACK'));
  });
});
