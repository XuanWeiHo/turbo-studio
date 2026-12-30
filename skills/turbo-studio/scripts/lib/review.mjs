const NEGATIVE_EN_RE = /\b(?:no|without|avoid|don't|do not|never)\s+(?:any\s+|camera\s+)?(?:zoom(?:ing)?|pan(?:ning)?|cut(?:s|ting)?|movement|camera(?:\s+move(?:ment)?)?|shake|shaking|blur(?:ring)?|people|light(?:ing)?|motion)\b/i;
const NEGATIVE_ZH_RE = /(?:不要|禁止|避免|不得)(?:出现|使用|有|做)?(?:推拉|摇移|运镜|镜头运动|切镜|抖动|模糊|人物|人影|灯光|运动|动作)|无推拉|无运镜|无抖动|无人物/i;

const META_DIRECT_RE = /\b(?:composition|axis)\b|构图|画框|轴线/i;
const MECHANICAL_AXIS_COMPOUND_RE = /\b(?:hinge|pivot|rotational|rotation|spindle|axle|wheel|lathe|gimbal|optical|lens|mechanical|gear|shaft|valve|x|y|z)[\s-]+axis\b|(?:旋转|机械|铰链|转轴|轴承|车轮|主轴|光学|镜头|阀门)轴线/gi;
const PHYSICAL_FRAME_COMPOUND_RE = /\b(?:door|window|picture|bed|bike|bicycle|glass(?:es)?|eyeglass(?:es)?|spectacle|photo|steel|aluminum|aluminium|titanium|carbon(?:\s+fiber)?|iron|brass|copper|alloy|timber|wood(?:en)?|bamboo|plastic|acrylic|resin|metal|wire|luggage|suitcase|bag|backpack|tent|umbrella|canopy|chair|seat|table|desk|shelf|rack|cabinet|portal|kiln|loom|machine|chassis|car|truck|vehicle|hull|in|into|out\s+of|within|inside|outside|off|on)[\s-]+frames?\b/gi;
const BARE_FRAME_RE = /\bframes?\b/i;

const ZH_DOOR_NOUN = "(?:门洞|门框|房门|木门|玻璃门|铁门|大门|店门|院门|侧门|后门|正门|门(?!禁|牌|店|口|前|外|面|票|诊|把手|锁|铃|帘|卫|派|徒|类))";
const DOOR_ZH_RE = new RegExp(
  `(?:穿过|穿越|走过|迈过|跨过|冲过)[^，。！？；,\\n]{0,6}${ZH_DOOR_NOUN}(?!前|外|旁|边|口)|` +
  `推开[^，。！？；,\\n]{0,6}${ZH_DOOR_NOUN}[^，。！？；,\\n]{0,6}(?:走进|走出|步入|迈入|进去|出来)|` +
  `推开[^，。！？；,\\n]{0,6}(?:走进|走出)[^，。！？；,\\n]{0,6}${ZH_DOOR_NOUN}|` +
  `(?:走进|走出|迈进|迈出|步入)[^，。！？；,\\n]{0,6}${ZH_DOOR_NOUN}(?!口|前|外)`,
);
const DOOR_EN_RE = /\b(?:through|across)\s+(?:[a-z'-]+\s+){0,3}door(?:way)?s?\b/i;

const HANDOFF_ZH_RE = /手递手|递给|递到.{0,8}手|交到.{0,8}手(?:里|中)?|从.{0,6}手中接过/;
const HANDOFF_EN_COMPOUND_RE = /\bhand-to-hand\b/i;
const HANDOFF_EN_STRICT_RE = /\b(?:passes|hands|passing|handing)\s+(?:the|a|an|her|his|their|its|it|one|this|that)(?:\s+[a-z0-9'-]+){0,5}\s+to\b/i;

const OFFSCREEN_ZH_RE = /隔门|隔着门|门后(?:动作|传来|发生|走动|敲打|争吵|说话|有人)|关着的门后|紧闭的门后/;
const OFFSCREEN_EN_RE = /\bbehind\s+(?:a|the)\s+closed\s+doors?\b/i;

const PSEUDO_ACTION_ZH_RE = /看都没看|连看都没看|非但没(?:有)?[\u4E00-\u9FFF]{1,4}|没有看|没看(?:一眼)?|并不(?:看|动|跪|回头|说话)|并未(?:看|动|跪|回头|停下)/;
const PSEUDO_ACTION_EN_RE = /\b(?:never|doesn't|does not|didn't|did not)\s+(?:even\s+)?(?:look|looks|kneel|kneels|move|moves|turn|turns|blink|blinks|speak|speaks|flinch|flinches|react|reacts|touch|touches)\b/i;

const BOOSTER_RE = /\b(?:4K|8K|masterpiece|cinematic|ultra[- ]?detailed|photorealistic|hyper[- ]?realistic|award[- ]?winning|trending on artstation)\b|电影级|超高清|大片感|极致画质|史诗级画质/i;

const ABSTRACT_VOCAB_RE = /(?:未来|愿景|价值|理念|梦想|生态|格局|赋能|革新|突破|升级|体验|品质|卓越|无限可能|美学|精神|力量|智慧|趋势|时代|境界|潜能|核心竞争力|品牌力量)|\b(?:future|vision|value|values|innovation|excellence|potential|experience|lifestyle|ecosystem|paradigm|journey|transformation|empowerment|synergy|possibilities|greatness|quality|freedom|legacy|impact|purpose|elevation|inspiration)\b/i;

// Evidence must occur in the shot, not merely in its asset list. Bare counts
// ("3 big ideas") and generic motion of an abstract background prove nothing.
const MEASUREMENT = /(?:\d+(?:\.\d+)?|[一二两三四五六七八九十百千万]+)\s*(?:秒|分钟|小时|毫米|厘米|米|公里|毫克|克|公斤|毫升|升|度|元|瓦|伏|帧|[%℃°]|(?:ms|sec(?:onds?)?|minutes?|hours?|mm|cm|km|m|mg|kg|g|ml|w|v|hz|fps|db)\b)/i;
const OBSERVABLE = /(?:[一两二三四五六七八九十\d]+[根枚扇盏张把颗块支片滴辆台只瓶条朵座盒]|[挂摆放夹压贴卡落停立靠插浸堆蹲站坐躺嵌]在|沾着|握住|捏住|握着|弯曲|裂开|折断|弹起|渗出|滴落|磨损|生锈|木质|金属|玻璃|陶瓷|织物|[\p{Script=Han}]{2,8}(?:表面|边缘|下方|旁边)|\b(?:rests? on|lies? on|leans? against|grips?|drips?|cracks?|rusted|wooden|metal|ceramic|glass)\b)/iu;
function grounded(text, shot, names) {
  return MEASUREMENT.test(text) || OBSERVABLE.test(text) ||
    (Array.isArray(shot?.in_frame_assets) && shot.in_frame_assets.some(id =>
      names.get(id)?.some(name => text.toLowerCase().includes(name))));
}

const SEQUENCE = /紧接着|随后|然后|接着|随即|继而|紧跟着|转眼间|下一秒|先.{1,24}再|(?:并将|并把).{1,18}(?:放入|倒入|倾入|塞入|装上|取出)|(?:逐渐|渐渐|缓缓|慢慢)(?:走|移|抬|转|打开|关|落|升|推|拉|滑|变)|\b(?:then|afterwards?|subsequently|next second|gradually|slowly (?:opens?|walks?|moves?|turns?|raises?))\b/i;
const MAJOR_ACTION = /拿起|抓起|放下|取下|取出|抽出|拆(?:下|卸|开|掉)|卸下|装(?:上|入|回|好|配)|组装|安装|换上|插入|拔出|旋开|拧(?:开|紧|进|松)|打开|关上|盖上|合上|倒入|搬(?:到|起|走)|移到|走向|走到|走进|跑到|转身|起身|坐下|蹲下|按压|按下|拨动|拉开|推开|抬起|端起|放回|扔进|戴上|脱下|穿上|塞进|折叠|展开|\b(?:pick(?:s)? up|put(?:s)? (?:down|on)|take(?:s)? off|removes?|opens?|closes?|unscrews?|tightens?|installs?|assembles?|disassembles?|reattaches?|carries|walks?|runs?|turns? around|sits? down|stands? up|lifts?|inserts?|mounts?|unclips?|replaces?|attaches?)\b/gi;
function checkMotion(shot, index, findings) {
  const prefix = "shots[" + index + "]";
  const still = String(shot.keyframe_spec ?? "");
  const count = value => (String(value ?? "").match(MAJOR_ACTION) ?? []).length;
  if (SEQUENCE.test(still) || count(still.replace(/(?:已经|已)(?:打开|关上|戴上|展开|放下|装好)/g, "")) >= 2) {
    findings.push({ rule_id: "KEYFRAME_MOTION", target: prefix + ".keyframe_spec",
      message: "Opening image describes progression. Freeze the initial pose and move changes into action_delta." });
  }
}

const REVERSAL_ZH_RE = /(?:不是|并非)[^。！？\n]{1,24}而是/;
const REVERSAL_EN_RE = /\bnot\s+(?:just\s+|only\s+|merely\s+|simply\s+)?[^.!?\n]{1,45},\s*but\b|\b(?:not|(?:is|are|was|were)n't|(?:is|are|was|were)\s+not|(?:it|he|she|that|this|there)'s\s+not)\s+(?:just|only|merely|simply)\s+[^.!?\n]{1,55}(?:[,;]\s*|\s*(?:—|–|--)\s*)(?:(?:it|he|she|that|this)(?:'s|\s+is)|(?:they|we|you)(?:'re|\s+are)|but)\b/i;

const TECH_ANTI_BLACKLIST_RE = /闭环控制|反馈闭环|控制闭环|伺服闭环|闭环系统|闭环电路|闭环伺服|闭环调节|闭环水路|闭环冷却|末端气动抓手|气动机械抓手|机械抓手|气动抓手|电动抓手|柔性抓手|夹爪抓手|机器人抓手|工业抓手|\bseamless\s+(?:(?:stainless|carbon|alloy)\s+)?(?:steel|pipe|pipes|tube|tubes|tubing|loop|loops|welding|weld|knitting|knit|gutter|flooring|tile|tiles|texture|textures)\b|\bclosed[- ]loop\s+(?:control|feedback|system|cooling|circuit)\b/gi;
const BUZZWORD_RE = /赋能|抓手|闭环|高级感拉满|颠覆性革新|颠覆性创新|降维打击|全链路赋能|\b(?:game[- ]?changing|seamless|synergy|synergies|revolutionary|empower(?:s|ed|ing)?)\b/i;

const HEDGING_RE = /换言之|某种程度上|从某种意义上(?:来说|讲|看)?|不可否认的是|不可否认|与其说[^。！？\n]{1,30}不如说|\b(?:in other words|to some extent|to a certain extent|arguably|in a sense)\b/gi;

export function stripPhysicalFrameCompounds(text) {
  return String(text ?? "").replace(PHYSICAL_FRAME_COMPOUND_RE, " ");
}

export function stripTechAntiBlacklist(text) {
  return String(text ?? "").replace(TECH_ANTI_BLACKLIST_RE, " ");
}

const EMPTY_MOTIF_RE = /^(?:none|null|nil|n\/a|na|no|false|无|没有|未设置|无母题|空|略|-+|—+|_+)$/i;

export function isValidMotif(motif) {
  if (typeof motif !== "string") return false;
  const trimmed = motif.trim();
  if (!trimmed || EMPTY_MOTIF_RE.test(trimmed)) return false;
  if (/^motif\s*[:：]/i.test(trimmed)) {
    const inner = trimmed.replace(/^motif\s*[:：]\s*/i, "").trim();
    return inner.length > 0 && !EMPTY_MOTIF_RE.test(inner);
  }
  return true;
}

function matchMeta(text) {
  const withoutMechAxis = String(text ?? "").replace(MECHANICAL_AXIS_COMPOUND_RE, " ");
  const direct = META_DIRECT_RE.exec(withoutMechAxis.replace(/(?:木质|木制|实木|木雕|金属|镀金|塑料|相片|油画|雕花)(?:的)?画框/g, " "));
  if (direct) return direct[0];
  const stripped = stripPhysicalFrameCompounds(withoutMechAxis);
  const bare = BARE_FRAME_RE.exec(stripped);
  return bare ? bare[0] : null;
}

function matchVisualHazards(text) {
  const hits = [];
  const neg = NEGATIVE_EN_RE.exec(text) || NEGATIVE_ZH_RE.exec(text);
  if (neg) {
    hits.push({
      rule_id: "NEGATIVE",
      message: `Negative visual directive "${neg[0]}" is unreliable in AIGC video/image generation; rewrite as positive physical state/action.`,
    });
  }
  const meta = matchMeta(text);
  if (meta) {
    hits.push({
      rule_id: "META",
      message: `Compositional meta-jargon "${meta}" detected in visual field; describe physical subject placement and camera optics instead.`,
    });
  }
  const door = DOOR_ZH_RE.exec(text.replace(/(?:已(?:经)?|刚)?(?:走出|迈出|出)(?:玻璃|木|铁|大|房|店)?门(?:后|之后|的|了|，|,)(?=[^。！？]{0,14}(?:门外|站在|停在|站定|停下))/g, " ")) || DOOR_EN_RE.exec(text);
  if (door) {
    hits.push({
      rule_id: "DOOR",
      message: `Doorway traversal "${door[0]}" risks spatial/lighting morphing across rooms; split into pre-door and post-door shots, or ack when anchored by multi-keyframe/reference control.`,
    });
  }
  const handoff = HANDOFF_ZH_RE.exec(text) || HANDOFF_EN_COMPOUND_RE.exec(text) || HANDOFF_EN_STRICT_RE.exec(text);
  if (handoff) {
    hits.push({
      rule_id: "HANDOFF",
      message: `Direct hand-to-hand transfer "${handoff[0]}" risks finger/prop clipping on contact; relay via a surface cut (e.g. tray/counter), or ack for live-action / reference-controlled shots.`,
    });
  }
  const offscreen = OFFSCREEN_ZH_RE.exec(text) || OFFSCREEN_EN_RE.exec(text);
  if (offscreen) {
    hits.push({
      rule_id: "OFFSCREEN",
      message: `Off-screen action behind closed door "${offscreen[0]}" does not belong in visual field; move to sfx_ambience/dialogue.`,
    });
  }
  const pseudo = PSEUDO_ACTION_ZH_RE.exec(text) || PSEUDO_ACTION_EN_RE.exec(text);
  if (pseudo) {
    hits.push({
      rule_id: "PSEUDO_ACTION",
      message: `Unfilmable negative pseudo-action "${pseudo[0]}" cannot be rendered directly; describe what the subject visibly holds or does instead.`,
    });
  }
  const booster = BOOSTER_RE.exec(text);
  if (booster) {
    hits.push({
      rule_id: "BOOSTER",
      message: `Empty visual quality booster "${booster[0]}" adds prompt noise (keep resolution/HDR/FPS in pipeline parameters, not visual prose); replace with tangible lighting/material detail.`,
    });
  }
  return hits;
}

function collectReviewedCopyEntries(spec) {
  const entries = [];
  const exemptLockedVo = spec?.entry_mode === "from_script" && spec?.locked_source?.check_locked_copy !== true;

  const shots = Array.isArray(spec?.shots) ? spec.shots : [];
  for (let i = 0; i < shots.length; i++) {
    const shot = shots[i];
    if (!shot || typeof shot !== "object") continue;

    if (Array.isArray(shot.dialogue)) {
      shot.dialogue.forEach((line, j) => {
        if (typeof line?.text === "string" && line.text.trim()) {
          entries.push({ target: `shots[${i}].dialogue[${j}].text`, text: line.text });
        }
        if (typeof line?.translation === "string" && line.translation.trim()) {
          entries.push({ target: `shots[${i}].dialogue[${j}].translation`, text: line.translation });
        }
      });
    }

    if (!exemptLockedVo && shot.voiceover && typeof shot.voiceover === "object") {
      if (typeof shot.voiceover.text === "string" && shot.voiceover.text.trim()) {
        entries.push({ target: `shots[${i}].voiceover.text`, text: shot.voiceover.text });
      }
      if (typeof shot.voiceover.translation === "string" && shot.voiceover.translation.trim()) {
        entries.push({ target: `shots[${i}].voiceover.translation`, text: shot.voiceover.translation });
      }
    }

    if (Array.isArray(shot.overlays)) {
      shot.overlays.forEach((ov, j) => {
        if (typeof ov?.text === "string" && ov.text.trim()) {
          entries.push({ target: `shots[${i}].overlays[${j}].text`, text: ov.text });
        }
        if (typeof ov?.translation === "string" && ov.translation.trim()) {
          entries.push({ target: `shots[${i}].overlays[${j}].translation`, text: ov.translation });
        }
      });
    }
  }

  if (Array.isArray(spec?.hook_variants)) {
    spec.hook_variants.forEach((hv, k) => {
      if (typeof hv?.opening_line === "string" && hv.opening_line.trim()) {
        entries.push({ target: `hook_variants[${k}].opening_line`, text: hv.opening_line });
      }
      if (typeof hv?.translation === "string" && hv.translation.trim()) {
        entries.push({ target: `hook_variants[${k}].translation`, text: hv.translation });
      }
    });
  }

  return entries;
}

export function scanReviewRules(spec) {
  const reviewRequired = [];
  const advisories = [];
  const shots = Array.isArray(spec?.shots) ? spec.shots : [];

  // 1. AIGC physical hazard and multi-speaker visible-lip scan
  for (let i = 0; i < shots.length; i++) {
    const shot = shots[i];
    if (!shot || typeof shot !== "object") continue;

    checkMotion(shot, i, reviewRequired);

    const dlg = Array.isArray(shot.dialogue) ? shot.dialogue : [];
    const visLipLines = dlg.filter(
      (d) =>
        d &&
        typeof d === "object" &&
        d.is_off_frame === false &&
        d.mouth_visible === true &&
        typeof d.speaker === "string" &&
        d.speaker.trim() !== "",
    );
    if (visLipLines.length >= 2) {
      const timedVisLip = visLipLines
        .filter(
          (d) =>
            typeof d.start_sec === "number" &&
            Number.isFinite(d.start_sec) &&
            typeof d.end_sec === "number" &&
            Number.isFinite(d.end_sec) &&
            d.end_sec > d.start_sec,
        )
        .sort((a, b) => a.start_sec - b.start_sec);
      let hasOverlap = false;
      for (let k = 1; k < timedVisLip.length; k++) {
        if (timedVisLip[k].start_sec < timedVisLip[k - 1].end_sec - 1e-6) {
          hasOverlap = true;
          break;
        }
      }
      if (hasOverlap) {
        reviewRequired.push({
          rule_id: "MULTI_SPEAKER_LIP",
          target: `shots[${i}].dialogue`,
          message: "Overlapping on-frame visible-mouth dialogue windows in the same shot risk voice bleed and lip-sync collision; stagger start_sec/end_sec, split into reaction cuts, or ack intentional cross-talk.",
        });
      } else {
        const distinctLipSpeakers = [...new Set(visLipLines.map((d) => d.speaker.trim()))];
        const allVisTimed = timedVisLip.length === visLipLines.length;
        if (distinctLipSpeakers.length >= 2 && !allVisTimed) {
          reviewRequired.push({
            rule_id: "MULTI_SPEAKER_LIP",
            target: `shots[${i}].dialogue`,
            message: `Multiple on-frame visible-mouth speakers (${distinctLipSpeakers.join(", ")}) share one shot without explicit non-overlapping start_sec/end_sec turn windows; split into shot/reverse-shot, switch listener to mouth_visible: false, add disjoint timestamps, or ack.`,
          });
        }
      }
    }

    const visualFields = [
      ["keyframe_spec", shot.keyframe_spec],
      ["staging", shot.staging],
      ["motion_spec.action_delta", shot.motion_spec?.action_delta],
      ["motion_spec.camera_move", shot.motion_spec?.camera_move],
      ["motion_spec.entry_state", shot.motion_spec?.entry_state],
      ["motion_spec.end_state", shot.motion_spec?.end_state],
    ];

    for (const [relPath, val] of visualFields) {
      if (typeof val !== "string" || !val.trim()) continue;
      const target = `shots[${i}].${relPath}`;
      for (const hit of matchVisualHazards(val)) {
        reviewRequired.push({ rule_id: hit.rule_id, target, message: hit.message });
      }
    }
  }

  // 2. MONOTONY: shots.length >= 3 & population CV < 0.25 unless ALL shots have valid motif
  let durationCv = null;
  const durations = shots
    .map((s) => s?.duration_sec)
    .filter((d) => typeof d === "number" && Number.isFinite(d) && d > 0);
  if (shots.length >= 3 && durations.length === shots.length) {
    const mean = durations.reduce((a, b) => a + b, 0) / durations.length;
    const variance = durations.reduce((acc, d) => acc + (d - mean) ** 2, 0) / durations.length;
    const rawCv = mean > 0 ? Math.sqrt(variance) / mean : 0;
    durationCv = Math.round(rawCv * 10000) / 10000;
    const allHaveMotif = shots.every((s) => isValidMotif(s?.motif));
    const shortContrast = shots.length <= 5 && Math.max(...durations) >= 1.8 * Math.min(...durations);
    if (rawCv < 0.25 && !shortContrast && !allHaveMotif) {
      const lockedRows = Array.isArray(spec?.locked_source?.rows) ? spec.locked_source.rows : [];
      const allSourceRowsTimeLocked =
        spec?.entry_mode === "from_script" &&
        lockedRows.length > 0 &&
        lockedRows.every(
          (r) =>
            typeof r?.duration_sec === "number" ||
            (typeof r?.start_sec === "number" && typeof r?.end_sec === "number"),
        );
      if (allSourceRowsTimeLocked) {
        advisories.push({
          rule_id: "MONOTONY",
          target: "shots",
          message: `Shot duration population CV is ${durationCv.toFixed(4)} (< 0.25) across ${shots.length} shots under locked source row timings (non-blocking advisory; rebalance sub-shot splits if pacing feels uniform).`,
        });
      } else {
        reviewRequired.push({
          rule_id: "MONOTONY",
          target: "shots",
          message: `Shot duration population CV is ${durationCv.toFixed(4)} (< 0.25) across ${shots.length} shots without full-film motif tagging; vary shot lengths or tag intentional motif on every shot.`,
        });
      }
    }
  }

  // 3. TRANSITION: run of >= 3 consecutive identical continuation_mode (once per run, exempt if all in run carry motif)
  let runStart = 0;
  while (runStart < shots.length) {
    const rawMode = shots[runStart]?.motion_spec?.continuation_mode;
    const normMode = typeof rawMode === "string" ? rawMode.trim().toLowerCase() : "";
    let runEnd = runStart;
    if (normMode) {
      while (runEnd + 1 < shots.length) {
        const nextRaw = shots[runEnd + 1]?.motion_spec?.continuation_mode;
        const nextNorm = typeof nextRaw === "string" ? nextRaw.trim().toLowerCase() : "";
        if (nextNorm === normMode) {
          runEnd++;
        } else {
          break;
        }
      }
    }
    const runLen = runEnd - runStart + 1;
    if (normMode && runLen >= 3) {
      const slice = shots.slice(runStart, runEnd + 1);
      const allMotif = slice.every((s) => isValidMotif(s?.motif));
      if (!allMotif) {
        reviewRequired.push({
          rule_id: "TRANSITION",
          target: `shots[${runStart + 2}].motion_spec.continuation_mode`,
          message: `${runLen} consecutive shots (${shots[runStart]?.shot_id ?? runStart}..${shots[runEnd]?.shot_id ?? runEnd}) repeat continuation_mode "${rawMode.trim()}" without motif exemption.`,
        });
      }
    }
    runStart = runEnd + 1;
  }

  // 4. DRY_DIALOGUE: > 6 consecutive dialogue lines with action_beats === 0
  let dryCount = 0;
  let dryTriggerIdx = -1;
  for (let i = 0; i < shots.length; i++) {
    const shot = shots[i];
    const beats = shot?.motion_spec?.action_beats;
    const dLen = Array.isArray(shot?.dialogue) ? shot.dialogue.length : 0;
    if (beats === 0 && dLen > 0) {
      const prev = dryCount;
      dryCount += dLen;
      if (prev <= 6 && dryCount > 6) {
        dryTriggerIdx = i;
      }
    } else {
      if (dryCount > 6 && dryTriggerIdx >= 0) {
        reviewRequired.push({
          rule_id: "DRY_DIALOGUE",
          target: `shots[${dryTriggerIdx}].dialogue`,
          message: `${dryCount} consecutive dialogue lines occur without action_beats (> 6); break up talking heads with physical business.`,
        });
      }
      dryCount = 0;
      dryTriggerIdx = -1;
    }
  }
  if (dryCount > 6 && dryTriggerIdx >= 0) {
    reviewRequired.push({
      rule_id: "DRY_DIALOGUE",
      target: `shots[${dryTriggerIdx}].dialogue`,
      message: `${dryCount} consecutive dialogue lines occur without action_beats (> 6); break up talking heads with physical business.`,
    });
  }

  // 5. ABSTRACT_RUN: >= 3 consecutive shots hitting abstract vocab without concrete/numeric anchor
  const names = new Map();
  for (const key of ["characters", "locations", "props"]) {
    const assets = spec?.asset_bible?.[key];
    if (Array.isArray(assets)) for (const asset of assets) {
      if (typeof asset?.name === "string") names.set(asset.id,
        asset.name.toLowerCase().split(/[\s（(、/）)]+/).filter(name => name.length >= 2));
    }
  }
  let absStart = -1;
  const flushAbstractRun = (endIdx) => {
    if (absStart === -1) return;
    const len = endIdx - absStart + 1;
    if (len >= 3) {
      reviewRequired.push({
        rule_id: "ABSTRACT_RUN",
        target: `shots[${absStart + 2}]`,
        message: `${len} consecutive shots (${shots[absStart]?.shot_id ?? absStart}..${shots[endIdx]?.shot_id ?? endIdx}) rely on abstract concepts without a visible named asset, physical cue or measured quantity.`,
      });
    }
    absStart = -1;
  };
  for (let i = 0; i < shots.length; i++) {
    const shot = shots[i];
    const parts = [
      shot?.shot_intent ?? "",
      shot?.keyframe_spec ?? "",
      shot?.motion_spec?.action_delta ?? "",
      shot?.voiceover?.text ?? "",
      ...(Array.isArray(shot?.dialogue) ? shot.dialogue.map((d) => d?.text ?? "") : []),
      ...(Array.isArray(shot?.overlays) ? shot.overlays.map((o) => o?.text ?? "") : []),
    ];
    const combined = parts.join(" ");
    const isAbstract = ABSTRACT_VOCAB_RE.test(combined) && !grounded(combined, shot, names);
    if (isAbstract) {
      if (absStart === -1) absStart = i;
    } else {
      flushAbstractRun(i - 1);
    }
  }
  flushAbstractRun(shots.length - 1);

  // 6. High-confidence ZH/EN AI-slop rules on reviewed copy (locked VO exempt unless check_locked_copy: true)
  const copyEntries = collectReviewedCopyEntries(spec);
  let hedgingCount = 0;
  const hedgingMatches = [];

  for (const entry of copyEntries) {
    const rev = REVERSAL_ZH_RE.exec(entry.text) || REVERSAL_EN_RE.exec(entry.text);
    if (rev) {
      reviewRequired.push({
        rule_id: "REVERSAL",
        target: entry.target,
        message: `High-confidence reversal cliché "${rev[0]}" detected; state the concrete claim directly.`,
      });
    }

    const strippedTech = stripTechAntiBlacklist(entry.text);
    const buzz = BUZZWORD_RE.exec(strippedTech);
    if (buzz) {
      reviewRequired.push({
        rule_id: "BUZZWORD",
        target: entry.target,
        message: `Empty commercial buzzword "${buzz[0]}" detected; replace with verifiable physical/functional proof.`,
      });
    }

    const hedgeHits = entry.text.match(HEDGING_RE);
    if (hedgeHits && hedgeHits.length > 0) {
      hedgingCount += hedgeHits.length;
      hedgingMatches.push(...hedgeHits);
    }
  }

  if (hedgingCount >= 2) {
    reviewRequired.push({
      rule_id: "HEDGING",
      target: "project",
      message: `Cumulative hedging phrases reached ${hedgingCount} (>= 2) across reviewed copy (${hedgingMatches.slice(0, 4).join(", ")}); commit to direct phrasing.`,
    });
  }

  return {
    reviewRequired,
    advisories,
    metrics: {
      duration_cv: durationCv,
    },
  };
}
