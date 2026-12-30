import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { ingestContent } from "../skills/turbo-studio/scripts/lib/ingest.mjs";
import { lockHash } from "../skills/turbo-studio/scripts/lib/hashes.mjs";
import { validateSpec } from "../skills/turbo-studio/scripts/lib/validate.mjs";

const fixture = name => JSON.parse(fs.readFileSync(new URL("./fixtures/" + name + ".json", import.meta.url)));
const has = (items, id) => items.some(f => f.rule_id === id);
const cli = fileURLToPath(new URL("../skills/turbo-studio/scripts/turbo-studio.mjs", import.meta.url));
function run(t) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "turbo 工作区 "));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const write = (name, value) => fs.writeFileSync(path.join(cwd, name), typeof value === "string" ? value : JSON.stringify(value));
  const read = name => JSON.parse(fs.readFileSync(path.join(cwd, name)));
  const call = (status, ...args) => {
    const r = spawnSync(process.execPath, [cli, ...args, "--json"], { cwd, encoding: "utf8" });
    assert.equal(r.status, status, r.stdout + r.stderr);
    return JSON.parse(r.stdout);
  };
  return { write, read, call };
}

test("table durations remain relative, unknown populated columns are reported", t => {
  const { write, call } = run(t);
  write("甲.csv", "稿,画面参考,预计时长（秒）,美术意见\n甲,晴天,3-5s,补云\n乙,雨天,约5秒,");
  const result = call(0, "ingest", "甲.csv", "--vo-col", "稿");
  assert.match(result.warnings.join(" "), /美术意见/);
  assert.deepEqual(result.locked_source.rows.map(r => [r.visual_note, r.duration_sec, r.start_sec]),
    [["晴天", 4, undefined], ["雨天", 5, undefined]]);
  for (const label of ["中文口播", "口播定稿"]) {
    const { locked_source } = ingestContent("|" + label + "|时间码|\n|---|---|\n|晴|3-5s|");
    assert.equal(locked_source.rows[0].start_sec, 3);
  }
  write("乙.csv", "中文口播,预计时长\r\n🪁甲\u200b,5s");
  assert.match(call(2, "ingest", "乙.csv").error.message, /line 2, column 3.*U\+200B/);
  assert.throws(() => ingestContent('[{"text":"\\u200b"}]', { format: "rows-json" }), /rows\[0\].text/);
  for (const d of ["5-3s", "-5", "NaN", "约零秒"])
    assert.throws(() => ingestContent("口播,时长\n甲," + d, {format:"csv"}));
});

test("duration policy and dialogue carve-out leave TOTAL, timestamps and new dialogue binding", async () => {
  const spec = fixture("04-from-script-csv");
  spec.shots[0].duration_sec += 0.5;
  spec.shots[1].duration_sec -= 0.5;
  spec.shots[0].end_sec = spec.shots[1].start_sec = spec.shots[1].voiceover.start_sec = 4.5;
  const line = { speaker: spec.asset_bible.characters[0].id, text: "哎呀", delivery_cues: "远处", is_off_frame: true, mouth_visible: false };
  spec.shots[0].dialogue.push(line);
  let r = await validateSpec(spec);
  assert.ok(r.ok, JSON.stringify(r.hardErrors));
  assert.ok(has(r.advisories, "PACE"));
  assert.ok(!has(r.advisories, "SOURCE_TIME"));
  spec.locked_source.duration_policy = "strict";
  assert.ok(has((await validateSpec(spec)).hardErrors, "SOURCE_TIME"));
  spec.locked_source.duration_policy = "guess";
  assert.ok(has((await validateSpec(spec)).hardErrors, "SCHEMA"));
  spec.locked_source.duration_policy = "reference";
  line.text = "哎呀".repeat(30);
  spec.shots[0].duration_sec += 1;
  r = await validateSpec(spec);
  assert.ok(has(r.hardErrors, "SPEECH") && has(r.hardErrors, "TOTAL") && has(r.advisories, "SOURCE_TIME"));
  const timed = fixture("06-from-script-srt");
  timed.shots[0].duration_sec -= 0.5;
  assert.ok(has((await validateSpec(timed)).hardErrors, "SOURCE_TIME"));
});

test("bilingual stitch protects translation, numbers, punctuation and Latin token boundaries", async () => {
  const s = fixture("04-from-script-csv");
  s.language = "bilingual";
  const row = s.locked_source.rows[1];
  row.translation = "A part, worth 3.5 dollars.";
  for (const shot of s.shots) if (shot.voiceover) shot.voiceover.translation = "Free.";
  const [a, b] = s.shots.slice(1, 3).map(sh => sh.voiceover);
  a.translation = "A part.";
  b.translation = "worth 3.5 dollars.";
  s.locked_source.baseline_hash = lockHash(s.locked_source);
  assert.ok((await validateSpec(s)).ok);
  for (const edit of ["Apart.", "A PART.", "A port."]) {
    a.translation = edit;
    assert.ok(has((await validateSpec(s)).hardErrors, "VERBATIM"));
  }
  a.translation = "A part";
  for (const edit of ["worth 35 dollars.", "worth 3.5 dollars!", "worth 3.5 dol lars."]) {
    b.translation = edit;
    assert.ok(has((await validateSpec(s)).hardErrors, "VERBATIM"));
  }
  row.translation = "A part worth 3.5 dol lars.";
  assert.ok(has((await validateSpec(s)).hardErrors, "BASELINE"));
});

test("legacy ack migration groups visual paths, follows ID on insert and rejects stale or duplicate consent", async t => {
  const { write, read, call } = run(t);
  const s = fixture("01-zh-commercial");
  const shot = s.shots[1];
  shot.keyframe_spec += "三分法构图";
  shot.staging = "中心构图";
  s.acks = ["keyframe_spec", "staging"].map(field => ({
    rule_id: "META", target: "shots[1]." + field, reason: "保留导播台现场术语" + field
  }));
  write("spec.json", s);
  call(0, "stamp", "spec.json", "--migrate-acks");
  s.acks = read("spec.json").acks;
  assert.equal(s.acks.length, 1);
  assert.equal(s.acks[0].target, "shot:S02");
  const extra = structuredClone(s.shots[0]);
  extra.shot_id = "S09";
  s.shots.unshift(extra);
  s.target_duration_sec += extra.duration_sec;
  for (const sh of s.shots) {
    delete sh.start_sec; delete sh.end_sec;
    if (sh.voiceover) { delete sh.voiceover.start_sec; delete sh.voiceover.end_sec; }
  }
  let report = await validateSpec(s);
  assert.ok(report.ok, JSON.stringify(report.hardErrors));
  assert.equal(report.acknowledged[0].paths.length, 2);
  extra.staging = "中心构图";
  shot.staging += "不要推拉";
  report = await validateSpec(s);
  assert.ok(report.reviewRequired.some(r => r.target === "shot:S09" && r.rule_id === "META"));
  assert.ok(has(report.reviewRequired, "NEGATIVE"));
  s.acks.push(s.acks[0]);
  assert.ok(has((await validateSpec(s)).hardErrors, "ACK"));
  s.acks.pop();
  s.shots.splice(2, 1);
  assert.ok(has((await validateSpec(s)).hardErrors, "ACK"));
});

test("freeze first image, detect under-declared relocation, permit a single fast beat and check alternate read", async () => {
  const s = fixture("01-zh-commercial");
  const sh = s.shots[0];
  sh.duration_sec = 1.2;
  sh.keyframe_spec = "木质画框挂在门外，他走出门后站在门外。";
  sh.motion_spec.action_delta = "指尖轻敲木边。";
  let report = await validateSpec(s);
  assert.ok(!has(report.hardErrors, "BEATS") && !has(report.advisories, "HOOK_PACE"));
  for (const rule of ["META", "DOOR", "KEYFRAME_MOTION", "ACTION_LOAD"]) assert.ok(!has(report.reviewRequired, rule));
  sh.motion_spec.action_beats = 2;
  assert.ok(has((await validateSpec(s)).reviewRequired, "BEATS"));
  sh.motion_spec.action_beats = 1;
  sh.keyframe_spec = "他打开锁扣，然后抽出扳手。";
  sh.motion_spec.action_delta = "手指划过钢丝，抽出黄铜扳手拧进四分之一圈，随后双手按压铝圈，再拨动校圆台上的铝圈。";
  s.hook_variants[0].translation = "A very long alternate opening line that could never fit in the available three seconds.";
  report = await validateSpec(s);
  assert.ok(has(report.reviewRequired, "KEYFRAME_MOTION") && has(report.reviewRequired, "ACTION_LOAD"));
  assert.ok(has(report.advisories, "HOOK_PACE"));
});

test("short contrast, named assets and measurements count, slogan numbers do not", async () => {
  const s = fixture("01-zh-commercial");
  s.shots.forEach((sh, i) => {
    sh.duration_sec = [3, 5, 5, 6][i];
    sh.shot_intent = sh.keyframe_spec = sh.motion_spec.action_delta = "3大生态赋能未来";
    sh.dialogue = []; sh.overlays = []; sh.voiceover = null;
  });
  let report = await validateSpec(s);
  assert.ok(!has(report.reviewRequired, "MONOTONY") && has(report.reviewRequired, "ABSTRACT_RUN"));
  const sh = s.shots[1];
  s.asset_bible.props.push({ id: "N", name: "昆曲髯口", invariants: ["灰白"], reference_authority: {}, voice_id: null, state_timeline: [] });
  sh.in_frame_assets.push("N");
  for (const evidence of ["昆曲髯口", "一盏走马灯", "滑过12毫米", "门闩折断"]) {
    sh.keyframe_spec = evidence;
    assert.ok(!has((await validateSpec(s)).reviewRequired, "ABSTRACT_RUN"), evidence);
  }
  s.shots.forEach(sh => sh.duration_sec = 4);
  assert.ok(has((await validateSpec(s)).reviewRequired, "MONOTONY"));
});

test("camera gear as visible hero vs use as filming equipment", async () => {
  const s = fixture("07-example-template-handheld");
  const product = s.asset_bible.props.find(p => p.id === s.template_data.product_continuity_anchors.asset_id);
  const sh = s.shots.find(sh => sh.in_frame_assets.includes(product.id));
  product.name = "稳定器套装与环形补光灯";
  sh.keyframe_spec = "稳定器和环形补光灯平放在布垫上。";
  const clean = await validateSpec(s);
  assert.ok(!has(clean.reviewRequired, "EX_RIG") && !has(clean.reviewRequired, "EX_LIGHTING"));
  sh.motion_spec.camera_move = "稳定器跟拍，环形补光灯布光";
  const dirty = await validateSpec(s);
  assert.ok(has(dirty.reviewRequired, "EX_RIG") && has(dirty.reviewRequired, "EX_LIGHTING"));
});

test("init creates schema-shaped blocked drafts from scratch, raw text, saved locks and timed sources", t => {
  const { write, read, call } = run(t);
  call(0, "init", "--title", "回声", "--mode", "dramatic", "--duration", "12", "--out", "a.json");
  const a = read("a.json");
  assert.equal(a.shots.length, 3);
  assert.equal(a.entry_mode, "from_scratch");
  assert.equal("locked_source" in a, false);
  const blocked = call(1, "validate", "a.json").report;
  assert.ok(has(blocked.hardErrors, "PLACEHOLDER") && !has(blocked.hardErrors, "SCHEMA"));
  call(2, "init", "--out", "a.json");
  call(2, "init", "--language", "fr", "--out", "bad.json");
  write("source.csv", "原话,英文口播,画面参考,预计时长\n欢迎,Hello,沿岸,约5秒\n,,岸边,3-5s");
  call(0, "init", "--from", "source.csv", "--vo-col", "原话", "--out", "b.json");
  const b = read("b.json");
  assert.equal(b.shots[1].voiceover, null);
  assert.equal(b.shots[0].voiceover.translation, "Hello");
  assert.equal(b.language, "bilingual");
  assert.equal(b.target_duration_sec, 9);
  write("locked.json", b.locked_source);
  call(0, "init", "--from", "locked.json", "--out", "copy.json");
  assert.deepEqual(read("copy.json"), b);
  b.locked_source.rows[0].text = "篡改";
  write("tamper.json", b.locked_source);
  call(2, "init", "--from", "tamper.json", "--out", "bad.json");
  call(0, "init", "--title", "长镜", "--duration", "30", "--shot-sec", "15", "--out", "long.json");
  assert.equal(read("long.json").shots.length, 2);
  call(2, "init", "--from", "source.csv", "--vo-col", "原话", "--shot-sec", "5", "--out", "bad-shotsec.json");
  const srt = fileURLToPath(new URL("./fixtures/raw/lighthouse-lens-timed.srt", import.meta.url));
  call(0, "init", "--from", srt, "--out", "timed.json");
  const timed = read("timed.json");
  assert.equal(timed.target_duration_sec, 26.5);
  assert.deepEqual(timed.shots[0].source_row_ids, []);
  assert.ok(call(1, "validate", "timed.json").report.hardErrors.every(e => e.rule_id === "PLACEHOLDER"));
  call(1, "critic", "pack", "timed.json", "--brief", srt, "--out", "review.json");
});

test("blind packet strips author commentary and binds a four-section receipt to the correct version", t => {
  const { write, read, call } = run(t);
  const s = fixture("04-from-script-csv");
  s.decision_log[0].reason = s.shots[0].qa_watch = s.locked_source.source_file = "PRIVATE";
  s.template_data = { notes: "PRIVATE" };
  write("s.json", s);
  write("brief.txt", "用声音解释编轮。");
  const args = ["critic", "pack", "s.json", "--brief", "brief.txt", "--out"];
  call(2, ...args, "brief.txt");
  call(0, ...args, "packet.json");
  const p = read("packet.json");
  assert.equal(p.brief, "用声音解释编轮。");
  assert.doesNotMatch(JSON.stringify(p), /PRIVATE|decision_log|phase_hashes|"acks"|from_scratch|de-ai-slop|范本 A/);
  assert.match(p.rubric, /反 PPT 双猎/);
  assert.deepEqual(p.spec.locked_source.rows, s.locked_source.rows);
  const md = [
    "Read:", "- packet_id: " + p.packet_id, "- 静音看画：铝圈与卡尺的间隙先宽后窄。",
    "- 五句外行复述：调钢丝能校正轮圈。", "- 识别到的赛道/母线与主杠杆：工艺实证与偏摆阴影。",
    "Flat:", "1. [S01 / motion_spec.action_delta] 轮缘晃动太小难看清。",
    "   - 替换改法 A（同预算 drop-in）：让轮缘影子扫过卡尺尖端。", "   - 复核办法：静音比较首尾间隙。",
    "Protected:", "- [S02 / 指针] 保留表针弹起时的停顿。",
    "Deferred:", "- [S03 / 音色] 混音阶段复听两根钢丝音差。",
  ].join("\n");
  function check(status, content) {
    write("r.md", content);
    call(status, "critic", "check", "packet.json", "r.md");
  }
  check(0, md);
  check(0, md.replace(/1\. \[S01[\s\S]*?Protected:/, "- 无：换序会使间隙提前消失，保留现有因果。\nProtected:"));
  for (const bad of [md.replace("S01", "S99"), md.replace("action_delta", "typo"), md.replace(p.packet_id, "old"),
    md.replace("复核办法", "意见"), md.replace("替换改法 A", "重拍"), md.replace("Read:", "Read:\nRead:"),
    md.replace("音差", "音差 8/10"), md.replace("Protected:", "Deferred:"),
    md.replace("复核办法", "替换改法 B（同预算 drop-in）：换个角度拍摄。\n- 替换改法 C（同预算 drop-in）：前景增加模糊。\n- 复核办法")]) check(1, bad);
  p.brief += "篡改";
  write("packet.json", p);
  check(2, md);
});

test("timecode wins over a fuzzy estimate, explicit translation mapping preserves the source", t => {
  const { call, write } = run(t);
  write("mix.csv", "中文口播,客户外语稿,预计时长,时间码\n好,Yes,3～5秒,0-5s");
  const r = call(0, "ingest", "mix.csv", "--translation-col", "客户外语稿");
  assert.deepEqual(r.locked_source.rows[0], { row_id: "R01", text: "好", translation: "Yes", start_sec: 0, end_sec: 5 });
  assert.match(r.warnings.join(" "), /precedence/);
  assert.equal(call(2, "ingest", "mix.csv", "--translation-col", "中文口播", "--vo-col", "中文口播").error.code, "COLUMN_CONFLICT");
});

test("old bilingual hash reads with a warning and upgrades only on explicit refresh", t => {
  const { write, read, call } = run(t);
  const s = fixture("05-from-script-md");
  s.locked_source.rows[0].translation = "冷藏发酵改变风味。";
  s.shots[0].voiceover.translation = s.locked_source.rows[0].translation;
  write("old.json", s);
  assert.ok(has(call(0, "validate", "old.json").report.advisories, "LEGACY_LOCK"));
  call(0, "stamp", "old.json", "--refresh-lock", "--reason", "用户已核对译文");
  const upgraded = read("old.json");
  assert.notEqual(upgraded.locked_source.baseline_hash, s.locked_source.baseline_hash);
  upgraded.locked_source.rows[0].translation += "改";
  write("edit.json", upgraded);
  assert.ok(has(call(1, "validate", "edit.json").report.hardErrors, "BASELINE"));
});

test("published critic examples parse under the live contract and each lens stays isolated", async () => {
  const { criticPacket, checkCritic } = await import("../skills/turbo-studio/scripts/lib/workflow.mjs");
  const doc = fs.readFileSync(new URL("../skills/turbo-studio/references/critic-rubric.md", import.meta.url), "utf8");
  const examples = [...doc.matchAll(/```markdown\n([\s\S]*?)```/g)].slice(1);
  assert.equal(examples.length, 2);
  for (const [i, name] of ["02-en-dramatic", "04-from-script-csv", "03-bilingual-hybrid"].entries()) {
    const s = fixture(name);
    s.asset_bible.props.push({ id: "prop_coffee_cup", invariants: ["白色"], voice_id: null, state_timeline: [], reference_authority: {} });
    const packet = criticPacket(s, "仅核验手册契约");
    for (const mode of ["dramatic", "hybrid", "commercial_info"]) assert.equal(packet.rubric.includes(mode), s.mode === mode);
    if (i < 2) {
      const r = checkCritic(packet, examples[i][1].replace(/<复制包顶层的完整 packet_id>/, packet.packet_id));
      assert.ok(r.ok, JSON.stringify(r.errors));
    }
  }
});

test("model-agnostic capabilities envelope, unpinned neutral shot duration, and Q4-2026 structural hazards", async () => {
  const s = fixture("01-zh-commercial");
  // 1. Neutral unpinned mode allows >15s single-pass takes without hardcoded SHOT_CAP
  s.shots[3].duration_sec = 23;
  s.shots[3].end_sec = 40;
  s.target_duration_sec = 40;
  let r = await validateSpec(s);
  assert.equal(r.ok, true, JSON.stringify(r.hardErrors.concat(r.reviewRequired)));
  assert.equal(r.metrics.max_shot_sec, null);

  // 2. Explicit capabilities.max_shot_sec and warn_shot_sec work without vendor coupling
  s.capabilities = { max_shot_sec: 30, warn_shot_sec: 20, audio_mode: "native" };
  r = await validateSpec(s);
  assert.equal(r.ok, true);
  assert.ok(has(r.advisories, "LONG_SHOT"));
  assert.ok(has(r.advisories, "NATIVE_AUDIO_MIX"));

  s.capabilities = { max_shot_sec: 18 };
  assert.ok(has((await validateSpec(s)).hardErrors, "SHOT_CAP"));
  s.capabilities = null;

  // 3. Anti-ghost-subtitle & unbranded-prop locks pass NEGATIVE & IN_SCENE_TEXT
  s.shots[0].keyframe_spec += " 画面无字幕、无水印，哑光机身无外露标志，no subtitles, no on-screen text, without logos.";
  assert.equal((await validateSpec(s)).ok, true);

  // 4. INTERNAL_CUT, IN_SCENE_TEXT (with empty overlays), MULTI_SPEAKER_LIP, MULTI_SUBJECT_STAGING
  const sCut = fixture("01-zh-commercial");
  sCut.shots[0].motion_spec.action_delta += " 随后镜头切到客厅全景。";
  assert.ok(has((await validateSpec(sCut)).reviewRequired, "INTERNAL_CUT"));

  const sTxt = fixture("01-zh-commercial");
  sTxt.shots[0].overlays = [];
  sTxt.shots[0].keyframe_spec += " 台面立牌写着“静享都市清晨每一刻”并印有二维码。";
  assert.ok(has((await validateSpec(sTxt)).reviewRequired, "IN_SCENE_TEXT"));

  const sMulti = fixture("02-en-dramatic");
  sMulti.shots[1].staging = null;
  sMulti.shots[1].keyframe_spec = "Medium two-shot of Arthur and Maya conversing in the coastal rain.";
  sMulti.shots[1].dialogue.push({
    speaker: "CHAR_MAYA",
    text: "Wait a second.",
    is_off_frame: false,
    mouth_visible: true,
    delivery_cues: "quiet",
  });
  const rMulti = await validateSpec(sMulti);
  assert.ok(has(rMulti.reviewRequired, "MULTI_SUBJECT_STAGING"));
  assert.ok(has(rMulti.reviewRequired, "MULTI_SPEAKER_LIP"));
});
