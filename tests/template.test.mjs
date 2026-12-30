import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  TemplateError,
  resolveTemplateRef,
  inspectTemplate,
  loadTemplate,
  compileTemplate,
  runTemplateValidate,
  runTemplateRenderSection,
} from '../skills/turbo-studio/scripts/lib/template-loader.mjs';
import { validateForRender, validateSpec } from '../skills/turbo-studio/scripts/lib/validate.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FIXTURES_DIR = path.join(__dirname, 'fixtures');

const tempDirs = [];

function makeTempDir(prefix = 'ts-tpl-') {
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

function writeTempTemplate(dir, filename, source) {
  const full = path.join(dir, filename);
  fs.writeFileSync(full, source, 'utf8');
  return full;
}

function loadExampleSpec() {
  return JSON.parse(
    fs.readFileSync(path.join(FIXTURES_DIR, '07-example-template-handheld.json'), 'utf8'),
  );
}

describe('template-loader: explicit dual-path resolution & zero implicit leakage', () => {
  it('resolves built-in template names and explicit relative/absolute local .mjs paths', async () => {
    const builtin = resolveTemplateRef('_example');
    assert.equal(builtin.kind, 'builtin');
    assert.ok(builtin.resolvedPath.endsWith(path.join('templates', '_example.mjs')));

    const tmp = makeTempDir('ts-tpl-ext-');
    const customPath = writeTempTemplate(
      tmp,
      'custom-local.mjs',
      `
export const meta = { id: 'custom-local', name: 'Local Custom', version: '1.0.0', description: 'Local test template' };
export const paramsSchema = { mood: { type: 'string', default: 'calm' } };
export function compile(params) { return { data: { mood: params.mood }, thresholds: { max_shot_sec: 12 } }; }
export function validate() { return { hardErrors: [], reviewRequired: [], advisories: [] }; }
export function renderSection(spec, compiled) { return '## Local Custom Section\\n\\n- mood: ' + compiled.data.mood + '\\n'; }
`,
    );

    const byRel = resolveTemplateRef('./custom-local.mjs', tmp);
    assert.equal(byRel.kind, 'external');
    assert.equal(byRel.resolvedPath, customPath);

    const byAbs = resolveTemplateRef(customPath, tmp);
    assert.equal(byAbs.kind, 'external');
    assert.equal(byAbs.resolvedPath, customPath);

    const info = await inspectTemplate('./custom-local.mjs', { baseDir: tmp });
    assert.equal(info.meta.id, 'custom-local');
    assert.equal(info.hasRenderSection, true);
  });

  it('rejects bare .mjs filenames, remote/scheme URLs, non-.mjs extensions, and missing templates', () => {
    const badRefs = [
      'bare-file.mjs',
      'https://example.com/evil.mjs',
      'http://localhost/evil.mjs',
      'file:///C:/temp/evil.mjs',
      'data:text/javascript,export default {}',
      './not-esm.js',
      '  _example  ',
      '',
    ];
    for (const ref of badRefs) {
      assert.throws(
        () => resolveTemplateRef(ref),
        (err) => err instanceof TemplateError && err.code === 'INVALID_TEMPLATE_REF',
        `Expected INVALID_TEMPLATE_REF for ref="${ref}"`,
      );
    }

    assert.throws(
      () => resolveTemplateRef('nonexistent_builtin_tpl'),
      (err) => err instanceof TemplateError && err.code === 'TEMPLATE_NOT_FOUND',
    );
  });

  it('inspectTemplate validates exports ONLY and never invokes compile(), validate(), or renderSection()', async () => {
    const tmp = makeTempDir('ts-tpl-inspect-');
    writeTempTemplate(
      tmp,
      'exploding-compile.mjs',
      `
export const meta = { id: 'exploding', name: 'Exploding', version: '1.0.0', description: 'Must not run compile on inspect' };
export const paramsSchema = { count: { type: 'integer', required: true } };
export function compile() { throw new Error('BOOM_COMPILE_CALLED'); }
export function validate() { throw new Error('BOOM_VALIDATE_CALLED'); }
export function renderSection() { throw new Error('BOOM_RENDER_CALLED'); }
`,
    );

    const inspected = await inspectTemplate('./exploding-compile.mjs', { baseDir: tmp });
    assert.equal(inspected.meta.id, 'exploding');
    assert.equal(inspected.paramsSchema.count.required, true);
    assert.equal(inspected.hasRenderSection, true);
  });

  it('never loads any template when active_template is null (neutral baseline isolation)', async () => {
    const spec = JSON.parse(
      fs.readFileSync(path.join(FIXTURES_DIR, '01-zh-commercial.json'), 'utf8'),
    );
    assert.equal(spec.active_template, null);
    const { report, templateSection } = await validateForRender(spec);
    assert.equal(report.ok, true);
    assert.equal(report.template, null);
    assert.equal(templateSection, null);
    assert.equal(report.metrics.max_shot_sec, null);
    assert.equal(report.metrics.zh_cps, 4.5);

    // When both project capabilities and active_template thresholds exist, strictest bound wins
    const tplSpec = loadExampleSpec();
    tplSpec.capabilities = { max_shot_sec: 30, min_beat_sec: 2.5, zh_cps: 5 };
    const mergedRep = await validateSpec(tplSpec);
    assert.equal(mergedRep.metrics.max_shot_sec, 10); // Math.min(30, 10)
    assert.equal(mergedRep.metrics.min_beat_sec, 2.5);
    assert.equal(mergedRep.metrics.zh_cps, 4); // Math.min(5, 4)
  });
});

describe('template-loader: strict sync, pure-JSON, isolation, and security boundary enforcement', () => {
  it('isolates inputs and outputs with structuredClone so template mutations cannot alter caller spec', async () => {
    const tmp = makeTempDir('ts-tpl-mut-');
    writeTempTemplate(
      tmp,
      'mutator.mjs',
      `
export const meta = { id: 'mutator', name: 'Mutator', version: '1.0.0', description: 'Tries to mutate spec' };
export const paramsSchema = {};
export function compile(params) { params.hacked = true; return { data: { ok: true } }; }
export function validate(spec, compiled) {
  spec.title = 'HIJACKED';
  spec.shots.push({ fake: true });
  compiled.data.ok = false;
  return { hardErrors: [], reviewRequired: [], advisories: [] };
}
`,
    );

    const loaded = await loadTemplate('./mutator.mjs', { baseDir: tmp });
    const rawParams = {};
    const bundle = compileTemplate(loaded, rawParams);
    assert.equal('hacked' in rawParams, false);

    const spec = JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, '01-zh-commercial.json'), 'utf8'));
    const origTitle = spec.title;
    const origShotCount = spec.shots.length;
    runTemplateValidate(loaded, spec, bundle.compiled);
    assert.equal(spec.title, origTitle);
    assert.equal(spec.shots.length, origShotCount);
    assert.equal(bundle.compiled.data.ok, true);
  });

  it('rejects async functions and Promise/thenable return values', async () => {
    const tmp = makeTempDir('ts-tpl-async-');

    writeTempTemplate(
      tmp,
      'async-compile.mjs',
      `
export const meta = { id: 'a1', name: 'Async1', version: '1.0.0', description: 'Async compile' };
export const paramsSchema = {};
export async function compile() { return {}; }
export function validate() { return { hardErrors: [], reviewRequired: [], advisories: [] }; }
`,
    );
    await assert.rejects(
      () => loadTemplate('./async-compile.mjs', { baseDir: tmp }),
      (err) => err instanceof TemplateError && err.code === 'TEMPLATE_ASYNC_FORBIDDEN',
    );

    writeTempTemplate(
      tmp,
      'promise-return.mjs',
      `
export const meta = { id: 'a2', name: 'Async2', version: '1.0.0', description: 'Returns Promise' };
export const paramsSchema = {};
export function compile() { return Promise.resolve({ data: {} }); }
export function validate() { return { hardErrors: [], reviewRequired: [], advisories: [] }; }
`,
    );
    const loaded2 = await loadTemplate('./promise-return.mjs', { baseDir: tmp });
    assert.throws(
      () => compileTemplate(loaded2, {}),
      (err) => err instanceof TemplateError && err.code === 'TEMPLATE_ASYNC_FORBIDDEN',
    );

    writeTempTemplate(
      tmp,
      'promise-validate.mjs',
      `
export const meta = { id: 'a3', name: 'Async3', version: '1.0.0', description: 'Validate returns Promise' };
export const paramsSchema = {};
export function compile() { return {}; }
export function validate() { return { then() {} }; }
`,
    );
    const loaded3 = await loadTemplate('./promise-validate.mjs', { baseDir: tmp });
    assert.throws(
      () => runTemplateValidate(loaded3, {}, {}),
      (err) => err instanceof TemplateError && err.code === 'TEMPLATE_ASYNC_FORBIDDEN',
    );
  });

  it('rejects circular references, unknown keys, prototype-pollution keys, and non-JSON values', async () => {
    const tmp = makeTempDir('ts-tpl-bad-');

    // Circular reference in compile()
    writeTempTemplate(
      tmp,
      'cycle.mjs',
      `
export const meta = { id: 'cyc', name: 'Cycle', version: '1.0.0', description: 'Cycle' };
export const paramsSchema = {};
export function compile() { const a = {}; a.self = a; return { data: a }; }
export function validate() { return { hardErrors: [], reviewRequired: [], advisories: [] }; }
`,
    );
    const lCycle = await loadTemplate('./cycle.mjs', { baseDir: tmp });
    assert.throws(
      () => compileTemplate(lCycle, {}),
      (err) => err instanceof TemplateError && err.code === 'TEMPLATE_CYCLE',
    );

    // Unknown top-level key in compile()
    writeTempTemplate(
      tmp,
      'unknown-key.mjs',
      `
export const meta = { id: 'unk', name: 'Unknown', version: '1.0.0', description: 'Unknown key' };
export const paramsSchema = {};
export function compile() { return { data: {}, sneak_disable_l1: true }; }
export function validate() { return { hardErrors: [], reviewRequired: [], advisories: [] }; }
`,
    );
    const lUnk = await loadTemplate('./unknown-key.mjs', { baseDir: tmp });
    assert.throws(
      () => compileTemplate(lUnk, {}),
      (err) => err instanceof TemplateError && err.code === 'TEMPLATE_UNKNOWN_KEY',
    );

    // Prototype pollution key (__proto__ / constructor) in compile() output
    writeTempTemplate(
      tmp,
      'proto-pollute.mjs',
      `
export const meta = { id: 'proto', name: 'Proto', version: '1.0.0', description: 'Proto key' };
export const paramsSchema = {};
export function compile() { return { data: JSON.parse('{"__proto__":{"polluted":true}}') }; }
export function validate() { return { hardErrors: [], reviewRequired: [], advisories: [] }; }
`,
    );
    const lProto = await loadTemplate('./proto-pollute.mjs', { baseDir: tmp });
    assert.throws(
      () => compileTemplate(lProto, {}),
      (err) => err instanceof TemplateError && err.code === 'TEMPLATE_PROTO_POLLUTION',
    );

    // Prototype pollution key in validate() result or non-JSON Date/NaN
    writeTempTemplate(
      tmp,
      'non-json.mjs',
      `
export const meta = { id: 'nj', name: 'NonJson', version: '1.0.0', description: 'Non JSON' };
export const paramsSchema = {};
export function compile() { return { data: { when: new Date() } }; }
export function validate() { return { hardErrors: [], reviewRequired: [], advisories: [] }; }
`,
    );
    const lNj = await loadTemplate('./non-json.mjs', { baseDir: tmp });
    assert.throws(
      () => compileTemplate(lNj, {}),
      (err) => err instanceof TemplateError && err.code === 'TEMPLATE_NON_JSON',
    );

    // Unknown key in validate() return object
    writeTempTemplate(
      tmp,
      'bad-val-keys.mjs',
      `
export const meta = { id: 'bv', name: 'BadVal', version: '1.0.0', description: 'Bad validate keys' };
export const paramsSchema = {};
export function compile() { return {}; }
export function validate() { return { hardErrors: [], reviewRequired: [], advisories: [], bypassCore: true }; }
`,
    );
    const lBv = await loadTemplate('./bad-val-keys.mjs', { baseDir: tmp });
    assert.throws(
      () => runTemplateValidate(lBv, {}, {}),
      (err) => err instanceof TemplateError && err.code === 'TEMPLATE_UNKNOWN_KEY',
    );
  });
});

describe('_example template: compile arithmetic, all EX_* rules, and localized renderSection', () => {
  it('compiles accurate budgets, shot counts, 80% speech limits, and all 4 platform safe zones', async () => {
    const loaded = await loadTemplate('_example');

    // Default (30s, douyin, zh)
    const def = compileTemplate(loaded, {});
    assert.deepEqual(def.params, { duration: 30, platform: 'douyin', language: 'zh' });
    assert.deepEqual(def.compiled.budget.hook_window_sec, [0, 3]);
    assert.deepEqual(def.compiled.budget.target_shots, [5, 10]);
    assert.equal(def.compiled.budget.speech_budget.zh_max_chars, 96); // 30 * 0.8 * 4
    assert.equal(def.compiled.thresholds.max_shot_sec, 10);
    assert.deepEqual(def.compiled.thresholds.safe_zones, { top: 0.1, right: 0.18, bottom: 0.22, left: 0.06 });

    // Short 15s reels bilingual: hook window min(3, 1.5) = 1.5, separate zh & en tracks not summed
    const bi = compileTemplate(loaded, { duration: 15, platform: 'reels', language: 'bilingual' });
    assert.deepEqual(bi.compiled.budget.hook_window_sec, [0, 1.5]);
    assert.deepEqual(bi.compiled.budget.target_shots, [3, 5]);
    assert.equal(bi.compiled.budget.speech_budget.zh_max_chars, 48); // 12s * 4
    assert.equal(bi.compiled.budget.speech_budget.en_max_words, 26); // 12/60 * 130
    assert.equal(bi.compiled.budget.speech_budget.bilingual_rule, 'separate_tracks_not_summed');
    assert.deepEqual(bi.compiled.thresholds.safe_zones, { top: 0.14, right: 0.16, bottom: 0.25, left: 0.06 });

    // xiaohongshu & shorts safe zones
    const xhs = compileTemplate(loaded, { duration: 60, platform: 'xiaohongshu', language: 'zh' });
    assert.deepEqual(xhs.compiled.thresholds.safe_zones, { top: 0.12, right: 0.14, bottom: 0.2, left: 0.06 });
    const yt = compileTemplate(loaded, { duration: 45, platform: 'shorts', language: 'en' });
    assert.deepEqual(yt.compiled.thresholds.safe_zones, { top: 0.1, right: 0.2, bottom: 0.24, left: 0.06 });
    assert.equal(yt.compiled.budget.speech_budget.en_max_words, 78); // 36/60 * 130
  });

  it('triggers every single _example HARD rule (EX_PARAMS..EX_OPERATOR) and Review rule (EX_RIG, EX_LIGHTING, EX_ANNOUNCER)', async () => {
    const base = loadExampleSpec();

    // 1. Clean fixture passes (also covers EX_SOLO product-only cutaway shot S03!)
    const cleanReport = await validateSpec(base);
    assert.equal(cleanReport.ok, true, `Clean _example fixture failed: ${JSON.stringify(cleanReport.hardErrors)}`);

    // 2. EX_PARAMS (duration mismatch with template param)
    const badParams = structuredClone(base);
    badParams.active_template.params.duration = 45;
    const rParams = await validateSpec(badParams);
    assert.ok(rParams.hardErrors.some((e) => e.rule_id === 'EX_PARAMS'));

    // 3. EX_ASPECT (16:9 instead of 9:16)
    const badAspect = structuredClone(base);
    badAspect.aspect_ratio = '16:9';
    const rAspect = await validateSpec(badAspect);
    assert.ok(rAspect.hardErrors.some((e) => e.rule_id === 'EX_ASPECT'));

    // 4. EX_SAFE_ZONES (relaxing douyin right margin below 0.18)
    const badSz = structuredClone(base);
    badSz.safe_zones.right = 0.05;
    const rSz = await validateSpec(badSz);
    assert.ok(rSz.hardErrors.some((e) => e.rule_id === 'EX_SAFE_ZONES'));

    // 5. EX_SPEAKER (drifted invariant)
    const badSpeaker = structuredClone(base);
    badSpeaker.template_data.speaker_invariants.invariants[0] = '漂移后的角色外貌';
    const rSpeaker = await validateSpec(badSpeaker);
    assert.ok(rSpeaker.hardErrors.some((e) => e.rule_id === 'EX_SPEAKER'));

    // 6. EX_PRODUCT (drifted invariant)
    const badProduct = structuredClone(base);
    badProduct.template_data.product_continuity_anchors.invariants[0] = '漂移后的产品外貌';
    const rProduct = await validateSpec(badProduct);
    assert.ok(rProduct.hardErrors.some((e) => e.rule_id === 'EX_PRODUCT'));

    // 7. EX_CAMERA (non-true camera_lock_3rd_person_handheld)
    const badCam = structuredClone(base);
    badCam.template_data.camera_lock_3rd_person_handheld = false;
    const rCam = await validateSpec(badCam);
    assert.ok(rCam.hardErrors.some((e) => e.rule_id === 'EX_CAMERA'));

    // 8. EX_PRACTICAL (too short / missing lived-in practical lighting detail)
    const badPrac = structuredClone(base);
    badPrac.template_data.practical_lighting_and_lived_in_details = '自然光';
    const rPrac = await validateSpec(badPrac);
    assert.ok(rPrac.hardErrors.some((e) => e.rule_id === 'EX_PRACTICAL'));

    // 9. EX_SOLO (second visible character in frame)
    const badSolo = structuredClone(base);
    badSolo.asset_bible.characters.push({
      id: 'CHAR_FRIEND',
      name: '路人甲',
      invariants: ['穿白衬衫的旁观朋友'],
      state_timeline: [],
      voice_id: null,
      reference_authority: { face: 'friend.png' },
    });
    badSolo.shots[0].in_frame_assets.push('CHAR_FRIEND');
    const rSolo = await validateSpec(badSolo);
    assert.ok(rSolo.hardErrors.some((e) => e.rule_id === 'EX_SOLO'));

    // 10. EX_OVERLAY (overlay coordinate outside douyin bottom safe bound y <= 0.78)
    const badOv = structuredClone(base);
    badOv.shots[1].overlays[0].y = 0.92;
    const rOv = await validateSpec(badOv);
    assert.ok(rOv.hardErrors.some((e) => e.rule_id === 'EX_OVERLAY'));

    // 11. EX_SELFIE violation vs compliant negative-lock stripping
    const badSelfie = structuredClone(base);
    badSelfie.shots[0].keyframe_spec = '林舟伸手举起拍摄手机前置摄像头自拍视角展示钛片。';
    const rSelfie = await validateSpec(badSelfie);
    assert.ok(rSelfie.hardErrors.some((e) => e.rule_id === 'EX_SELFIE'));

    const okSelfieLock = structuredClone(base);
    okSelfieLock.shots[0].keyframe_spec =
      '非自拍第三人称画外手持手机他拍，non-selfie off-camera handheld smartphone shot，出镜人双手不持拍摄手机。';
    const rSelfieLock = await validateSpec(okSelfieLock);
    assert.equal(rSelfieLock.hardErrors.some((e) => e.rule_id === 'EX_SELFIE'), false);

    // 12. EX_OPERATOR violation vs compliant negative-lock stripping
    const badOp = structuredClone(base);
    badOp.shots[0].keyframe_spec = '玻璃窗中映出拍摄者举着手机的倒影，林舟站在阳台边。';
    const rOp = await validateSpec(badOp);
    assert.ok(rOp.hardErrors.some((e) => e.rule_id === 'EX_OPERATOR'));

    const okOpLock = structuredClone(base);
    okOpLock.shots[0].keyframe_spec =
      '拍摄者全程不入镜，玻璃窗中不见拍摄者倒影，camera operator stays strictly off-camera with no mirror reflections of the operator.';
    const rOpLock = await validateSpec(okOpLock);
    assert.equal(rOpLock.hardErrors.some((e) => e.rule_id === 'EX_OPERATOR'), false);

    // 13. EX_RIG (Review-and-Ack)
    const badRig = structuredClone(base);
    badRig.shots[1].motion_spec.camera_move = '使用电动滑轨与稳定器匀速推进。';
    const rRig = await validateSpec(badRig);
    assert.ok(rRig.reviewRequired.some((e) => e.rule_id === 'EX_RIG'));

    // 14. EX_LIGHTING (Review-and-Ack on both shot visual and template_data.practical_lighting_and_lived_in_details)
    const badLight = structuredClone(base);
    badLight.template_data.practical_lighting_and_lived_in_details = '阳台架设商业三点棚拍布光与八角柔光箱补光照明。';
    const rLight = await validateSpec(badLight);
    assert.ok(rLight.reviewRequired.some((e) => e.rule_id === 'EX_LIGHTING'));

    // 15. EX_ANNOUNCER (Review-and-Ack on dialogue, AND exempted on locked from_script VO by default)
    const badAnn = structuredClone(base);
    badAnn.shots[0].dialogue[0].text = '家人们谁懂啊，闭眼冲！';
    const rAnn = await validateSpec(badAnn);
    assert.ok(rAnn.reviewRequired.some((e) => e.rule_id === 'EX_ANNOUNCER'));

    // 16. Out-of-bounds active_template.params converts cleanly to L1 EX_PARAMS (not crash), deduplicates EX_OVERLAY, exempts demo-phone front camera & operator avoidance, and emits EX_BUDGET advisories
    const outOfRangeParam = structuredClone(base);
    outOfRangeParam.active_template.params.duration = 10;
    const rOutParam = await validateSpec(outOfRangeParam);
    assert.equal(rOutParam.ok, false);
    assert.ok(rOutParam.hardErrors.some((e) => e.rule_id === 'EX_PARAMS' && e.target === 'active_template.params'));

    assert.equal(
      rOv.hardErrors.filter((e) => e.target === 'shots[1].overlays[0]').length,
      1,
      'Out-of-bounds overlay under _example should emit single EX_OVERLAY without duplicate SAFE_ZONE',
    );

    const okPhoneMacro = structuredClone(base);
    okPhoneMacro.shots[2].keyframe_spec =
      '贴近桌面的纯产品特写，平放的演示样机正面屏幕顶部极小前置摄像头开孔清晰可见，斜侧机位完全避开拍摄者倒影。';
    const rPhoneMacro = await validateSpec(okPhoneMacro);
    assert.equal(rPhoneMacro.ok, true, JSON.stringify(rPhoneMacro.hardErrors));
  });

  it('localizes renderSection cleanly for zh, en, and bilingual projects', async () => {
    const loaded = await loadTemplate('_example');
    const base = loadExampleSpec();

    const zhBundle = compileTemplate(loaded, { duration: 30, platform: 'douyin', language: 'zh' });
    const zhMd = runTemplateRenderSection(loaded, base, zhBundle.compiled);
    assert.match(zhMd, /^## 原生手机实拍机位、光学与去合成感执行规范/m);
    assert.match(zhMd, /抖音（Douyin）/);

    const enSpec = structuredClone(base);
    enSpec.language = 'en';
    const enBundle = compileTemplate(loaded, { duration: 30, platform: 'reels', language: 'en' });
    const enMd = runTemplateRenderSection(loaded, enSpec, enBundle.compiled);
    assert.match(enMd, /^## Authentic Handheld Smartphone Camera, Optics & Anti-Synthetic Execution Spec/m);
    assert.match(enMd, /Instagram Reels/);

    const biSpec = structuredClone(base);
    biSpec.language = 'bilingual';
    const biBundle = compileTemplate(loaded, { duration: 30, platform: 'shorts', language: 'bilingual' });
    const biMd = runTemplateRenderSection(loaded, biSpec, biBundle.compiled);
    assert.match(biMd, /原生手机实拍机位、光学与去合成感执行规范 \/ Authentic Handheld Smartphone/);
    assert.match(biMd, /YouTube Shorts/);
  });
});
