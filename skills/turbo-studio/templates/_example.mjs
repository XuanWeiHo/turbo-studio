/**
 * Explicit Example Programmable Template for `turbo-studio`
 * 主题：原生纪实感单人出镜产品实拍讲解（9:16 竖屏）
 *
 * 仅在用户显式点名 `--template _example` 或 `selftest` 自证时加载；
 * 遵循零编译纯 ESM、同步纯函数、纯 JSON 隔离契约。
 */

import { estimateBilingualSpeechSec } from '../scripts/lib/hashes.mjs';

export const meta = {
  id: '_example',
  name: '原生纪实感单人出镜产品实拍讲解（9:16）',
  version: '1.0.0',
  description:
    '显式示范模板：9:16 竖屏第三人称画外手持手机实拍讲解（Raw Authentic Smartphone Footage），锁定单人出镜、单主推产品锚点、24–28mm 自然景深、实景可用光与平台 UI 安全区。',
};

export const paramsSchema = {
  duration: {
    type: 'integer',
    required: false,
    default: 30,
    min: 15,
    max: 900,
    description: '目标总时长（秒），支持 15–900 秒，默认 30 秒。',
  },
  platform: {
    type: 'string',
    required: false,
    default: 'douyin',
    enum: ['douyin', 'xiaohongshu', 'reels', 'shorts'],
    description: '目标分发平台，决定 9:16 UI 避让安全边距预设。',
  },
  language: {
    type: 'string',
    required: false,
    default: 'zh',
    enum: ['zh', 'en', 'bilingual'],
    description: '项目语种，驱动口播预算与定制区块本地化渲染。',
  },
};

const PLATFORM_SAFE_ZONES = Object.freeze({
  douyin: Object.freeze({ top: 0.1, right: 0.18, bottom: 0.22, left: 0.06 }),
  xiaohongshu: Object.freeze({ top: 0.12, right: 0.14, bottom: 0.2, left: 0.06 }),
  reels: Object.freeze({ top: 0.14, right: 0.16, bottom: 0.25, left: 0.06 }),
  shorts: Object.freeze({ top: 0.1, right: 0.2, bottom: 0.24, left: 0.06 }),
});

const PLATFORM_LABELS = Object.freeze({
  douyin: { zh: '抖音（Douyin）', en: 'Douyin' },
  xiaohongshu: { zh: '小红书（Xiaohongshu）', en: 'Xiaohongshu' },
  reels: { zh: 'Instagram Reels', en: 'Instagram Reels' },
  shorts: { zh: 'YouTube Shorts', en: 'YouTube Shorts' },
});

const REQUIRED_FIELDS = Object.freeze([
  'speaker_invariants',
  'product_continuity_anchors',
  'camera_lock_3rd_person_handheld',
  'practical_lighting_and_lived_in_details',
]);

const VALID_PLATFORMS = new Set(Object.keys(PLATFORM_SAFE_ZONES));
const VALID_LANGUAGES = new Set(['zh', 'en', 'bilingual']);
const EPS = 1e-6;

function round2(n) {
  return Math.round(n * 100) / 100;
}

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function isFiniteSafeZone(sz) {
  if (!isPlainObject(sz)) return false;
  const edges = ['top', 'right', 'bottom', 'left'];
  for (const edge of edges) {
    const val = sz[edge];
    if (typeof val !== 'number' || !Number.isFinite(val) || val < 0 || val >= 1) {
      return false;
    }
  }
  return sz.left + sz.right < 1 - EPS && sz.top + sz.bottom < 1 - EPS;
}

function normalizeParams(rawParams) {
  const input = isPlainObject(rawParams) ? rawParams : {};
  const duration = input.duration === undefined ? 30 : input.duration;
  const platform = input.platform === undefined ? 'douyin' : input.platform;
  const language = input.language === undefined ? 'zh' : input.language;

  if (
    typeof duration !== 'number' ||
    !Number.isInteger(duration) ||
    duration < 15 ||
    duration > 900
  ) {
    throw new RangeError('duration must be an integer between 15 and 900');
  }
  if (typeof platform !== 'string' || !VALID_PLATFORMS.has(platform)) {
    throw new RangeError(`platform must be one of: ${[...VALID_PLATFORMS].join(', ')}`);
  }
  if (typeof language !== 'string' || !VALID_LANGUAGES.has(language)) {
    throw new RangeError(`language must be one of: ${[...VALID_LANGUAGES].join(', ')}`);
  }

  return { duration, platform, language };
}

export function compile(params) {
  const { duration, platform, language } = normalizeParams(params);
  const safeZones = { ...PLATFORM_SAFE_ZONES[platform] };
  const hookEnd = Math.min(3, round2(duration / 10));
  const targetShots = [Math.ceil(duration / 7), Math.floor(duration / 3)];

  const speakingSec = round2(duration * 0.8);
  const demoAndBreathSec = round2(duration - speakingSec);
  const zhMaxChars = Math.floor(speakingSec * 4);
  const enMaxWords = Math.floor((speakingSec / 60) * 130);

  let speechBudget;
  if (language === 'zh') {
    speechBudget = {
      speaking_ratio: 0.8,
      speaking_window_sec: speakingSec,
      demo_and_breath_sec: demoAndBreathSec,
      zh_cps: 4,
      zh_max_chars: zhMaxChars,
    };
  } else if (language === 'en') {
    speechBudget = {
      speaking_ratio: 0.8,
      speaking_window_sec: speakingSec,
      demo_and_breath_sec: demoAndBreathSec,
      en_wpm: 130,
      en_max_words: enMaxWords,
    };
  } else {
    speechBudget = {
      speaking_ratio: 0.8,
      speaking_window_sec: speakingSec,
      demo_and_breath_sec: demoAndBreathSec,
      zh_cps: 4,
      zh_max_chars: zhMaxChars,
      en_wpm: 130,
      en_max_words: enMaxWords,
      bilingual_rule: 'separate_tracks_not_summed',
    };
  }

  const prompts =
    language === 'en'
      ? [
          'Who is the sole on-camera speaker (everyday wardrobe, hair, natural posture) and what exact invariants lock their look across cuts?',
          'What is the single hero product, which unmistakable physical anchors stay consistent, and what concrete two-hand action proves its value on camera?',
          'What real lived-in space and available/practical light source (window daylight, desk lamp, kitchen overhead) grounds the footage without studio polish?',
          'Which raw everyday detail (subtle handheld breathing, natural room clutter, ambient sound) proves this is real third-person smartphone footage?',
        ]
      : [
          '唯一出镜讲解者是谁？其日常穿着、发型与体态中哪几条不可变锚点（speaker_invariants）须跨镜严格对齐？',
          '唯一主推实物产品是什么？哪些外观/结构锚点（product_continuity_anchors）不可漂移？哪一个双手实操动作能在静音时一秒说清价值？',
          '拍摄发生在哪一处真实生活空间？现场可用光（窗边自然光、桌面台灯、厨房顶灯等）与真实生活陈设（practical_lighting_and_lived_in_details）具体是什么？',
          '如何利用 20% 非口播留白，给双手操作产品、真实停顿和自然呼吸留出可信的手机实拍质感？',
        ];

  const pitfalls =
    language === 'en'
      ? [
          'Strictly third-person off-camera handheld smartphone shot (non-selfie): speaker never holds the filming phone; operator and reflections never enter frame.',
          'Use 24-28mm equivalent smartphone main lens feel with natural small-sensor depth of field; avoid dolly tracks, jib arms, drones, and motorized gimbals.',
          'Rely on available/practical room lighting; avoid commercial three-point studio setups, softboxes, or ring lights.',
          'Speak like a real person showing a friend an object, not an announcer or infomercial voice.',
          'Keep all on-screen text overlays inside the platform 9:16 UI safe margins.',
        ]
      : [
          '机位硬锁第三人称画外手持手机他拍（非自拍）：出镜人双手绝不持拍摄手机（可自然手持演示手机类产品本身），拍摄者及镜面反光倒影全程不入镜。',
          '遵循手机主摄等效 24–28mm 与小底自然景深，保留轻微手持呼吸感；禁止滑轨、摇臂、航拍、稳定器等机械运镜。',
          '仅使用现场可用光与实景光源，拒绝商业三点棚拍布光、柔光箱、环形灯与塑料感磨皮。',
          '口播像面对熟人顺手讲解，杜绝播音腔、电视购物腔与模板化 AI 套话。',
          '所有后期字幕/字卡坐标必须严格落在对应平台的 9:16 UI 安全边距内。',
        ];

  return {
    budget: {
      duration_sec: duration,
      hook_window_sec: [0, hookEnd],
      target_shots: targetShots,
      max_shot_sec: 10,
      speech_budget: speechBudget,
    },
    constraints: {
      aspect_ratio: '9:16',
      platform,
      language,
      max_shot_sec: 10,
      solo_on_camera_speaker: true,
      single_hero_product: true,
      footage_style: 'Raw Authentic Smartphone Footage',
      camera_lock: 'non-selfie, off-camera handheld smartphone shot',
      equivalent_focal_length_mm: '24-28mm',
      lighting_style: 'available_or_practical_lighting',
      safe_zones: { ...safeZones },
    },
    thresholds: {
      zh_cps: 4,
      en_wpm: 130,
      max_shot_sec: 10,
      safe_zones: { ...safeZones },
    },
    required_fields: [...REQUIRED_FIELDS],
    prompts,
    pitfalls,
    data: {
      duration,
      platform,
      language,
      aspect_ratio: '9:16',
      hook_window_sec: [0, hookEnd],
      target_shots: targetShots,
      speech_budget: speechBudget,
      safe_zones: { ...safeZones },
      required_fields: [...REQUIRED_FIELDS],
    },
  };
}

// ---------- Normalization & Stripping Helpers for EX_* Rules ----------

function collectShotVisualFields(shot, shotIdx) {
  const fields = [];
  const prefix = `shots[${shotIdx}]`;
  const pushIfString = (path, val) => {
    if (typeof val === 'string' && val.trim().length > 0) {
      fields.push({ target: path, text: val });
    }
  };
  pushIfString(`${prefix}.keyframe_spec`, shot?.keyframe_spec);
  pushIfString(`${prefix}.staging`, shot?.staging);
  if (isPlainObject(shot?.motion_spec)) {
    pushIfString(`${prefix}.motion_spec.action_delta`, shot.motion_spec.action_delta);
    pushIfString(`${prefix}.motion_spec.camera_move`, shot.motion_spec.camera_move);
    pushIfString(`${prefix}.motion_spec.entry_state`, shot.motion_spec.entry_state);
    pushIfString(`${prefix}.motion_spec.end_state`, shot.motion_spec.end_state);
  }
  return fields;
}

// Normal negative locks stripped BEFORE EX_SELFIE check so compliant locks never self-trigger
const SELFIE_NEGATIVE_LOCKS = [
  /(?:非|不是|禁止|不要|严禁|避免|无|杜绝|不采用|不走|不拍)(?:第一人称)?自拍(?:视角|机位|杆|镜头|画面|模式|构图|拍摄|感)?/g,
  /不自拍/g,
  /(?:非|不是|不用|不使用|不启用|拒绝|禁止|避免|无)前置(?:摄像头|镜头)/g,
  /(?:演示(?:手机|样机|机|设备)|样机|屏幕(?:顶部|上方|正上方|居中)?)(?:[^，。！？；,\n]{0,10})?前置(?:摄像头|镜头)(?:开孔|挖孔|孔径|模组|区域|位置)?/g,
  /前置(?:摄像头|镜头)(?:开孔|挖孔|孔径|模组|传感器|防误触|玻璃)/g,
  /(?:出镜人|主播|讲者|人物|她|他)?(?:双手|单手)?(?:不|未|绝不|严禁|禁止|避免)(?:拿|握|持|手持|举着?|端着?)(?:拍摄|录像|录制|掌机)?手机/g,
  /\b(?:non[-\s]?selfie|not\s+(?:a\s+)?selfie|no\s+selfie(?:\s+(?:stick|cam|camera|angle|view|mode|shot|framing|perspective))?|without\s+(?:a\s+)?selfie(?:\s+stick)?|avoid\s+selfie(?:\s+angles?)?|never\s+selfie)\b/gi,
  /\b(?:no|not|without|non[-\s]?)\s*front(?:[-\s]?facing)?\s+(?:camera|lens|phone)\b/gi,
  /\b(?:demo\s+(?:phone|smartphone|device)|screen|display|top|centered|tiny|small|punch[-\s]?hole)[^.!?,;\n]{0,20}\bfront(?:[-\s]?facing)?\s+(?:camera|lens)(?:\s+(?:punch[-\s]?hole|cutout|sensor|module|hole))?\b/gi,
  /\bfront(?:[-\s]?facing)?\s+(?:camera|lens)\s+(?:punch[-\s]?hole|cutout|sensor|module|bezel)\b/gi,
  /\b(?:not|never|without|do\s+not|does\s+not|don't|doesn't)\s+hold(?:ing)?\s+(?:the\s+|a\s+)?(?:filming|recording|camera|shooting)\s+(?:phone|smartphone|device)\b/gi,
  /\bhands\s+free\s+of\s+(?:the\s+|a\s+)?(?:filming|recording|camera)\s+(?:phone|smartphone|device)\b/gi,
];

const SELFIE_VIOLATION_PATTERNS = [
  /自拍(?:视角|机位|杆|镜头|画面|模式|构图|拍摄)?/,
  /前置(?:摄像头|镜头)/,
  /(?:出镜人|主播|讲者|人物|她|他)(?:单手|双手)?(?:举着?|拿着?|手持|端着?|伸手举起)(?:拍摄|录像|录制)手机/,
  /(?:出镜人|主播|讲者|人物|她|他)(?:单手|双手)?(?:举着?|拿着?|手持|端着?|伸手举起)(?:拍摄|录像|录制)?手机(?:自拍|拍自己|对着自己)/,
  /\bselfie(?:\s+(?:stick|cam|camera|angle|view|mode|shot|framing|perspective|video))?\b/i,
  /\bfront(?:[-\s]?facing)?\s+(?:camera|lens|phone)\b/i,
  /\b(?:host|speaker|presenter|subject|she|he|they)\s+(?:holds?|holding|raises?|raising|lifts?|lifting|points?|pointing)\s+(?:the\s+|a\s+|her\s+|his\s+|their\s+)?(?:filming|recording|camera|shooting)\s+(?:phone|smartphone|device)\b/i,
  /\b(?:films?|recording|shoots?|shooting)\s+(?:herself|himself|themselves)\s+with\s+(?:the\s+|a\s+|her\s+|his\s+|their\s+)?(?:phone|smartphone|camera)\b/i,
  /\barm(?:'s|\s+length)?\s+extended\s+(?:holding|with)\s+(?:the\s+|a\s+)?(?:camera|filming\s+phone|recording\s+phone)\b/i,
];

// Normal negative locks stripped BEFORE EX_OPERATOR check so compliant locks never self-trigger
const OPERATOR_NEGATIVE_LOCKS = [
  /(?:拍摄者|摄影师|掌机(?:人|者)?|跟拍(?:者|人)?|机位操作者|工作人员)(?:(?:与|和|及|或)(?:其)?(?:反光|镜面)?(?:倒影|身影|手部|手臂|影子))?(?:的)?(?:反光|镜面)?(?:倒影|身影|手部|手臂|影子)?(?:全程|始终)?(?:均)?(?:绝不|决不|不会|不|不得|严禁|禁止|避免|不要|未)(?:出现在(?:画面|镜头|镜面|玻璃|反光面?)中?|入镜|入画|出镜|露面|露脸|露出|反射入镜|映出|被拍到)(?:[（(]含[^）)]*[）)])?/g,
  /(?:完全|严格|刻意|自然)?(?:无|没有|不含|不见|看不见|看不到|未见|未出现|不出现|未露出|不露出|不反射|绝不反射|不会反射|不映出|绝不映出|不会映出|不倒映|绝不拍到|不拍到|避免|避开|规避|躲开|遮挡|防住|防止|严禁|禁止|杜绝)(?:任何|一切)?(?:拍摄者|摄影师|掌机(?:人|者)?|拍摄手机|机位|工作人员)(?:[^，。！？；,\n]{0,12})?(?:(?:反光|镜面)?倒影|身影|手臂|手部|影子)?(?:入镜|入画|出镜|出现|露面)?/g,
  /(?:拍摄者|摄影师|掌机(?:人|者)?)(?:[^，。！？；,\n]{0,12})?(?:反光|镜面)?倒影(?:已被)?(?:完全|彻底)?(?:避开|规避|消除|不可见)/g,
  /(?:镜面|镜子|窗玻璃|落地窗|玻璃(?:窗|门|杯|面)?|不锈钢(?:表面|面)?|金属(?:表面|面)?|反光(?:表面|面)?|橱窗|屏幕)(?:中|里|上)?(?:无|没有|不见|看不见|未见|不出现|不反射|绝不映出|不会映出)(?:任何)?(?:反光|镜面)?倒影/g,
  /(?:反光|镜面)?倒影(?:全程|始终)?(?:绝不|不会|不|不得|严禁|禁止|未)(?:入镜|入画|出现)/g,
  /画外(?:手持|拍摄者|摄影师|掌机(?:人|者)?)/g,
  /(?:拍摄者|摄影师|掌机(?:人|者)?)(?:全程|始终)?(?:位于|处于|在)画外/g,
  /\b(?:no|without|avoid|never|zero)\s+(?:camera\s+)?(?:operator|cameraperson|cameraman|filmer|videographer|shooter|crew)(?:'s)?(?:\s+(?:or|and)\s+(?:any\s+|their\s+)?(?:mirror|glass|surface)?\s*(?:reflections?|shadows?|hands?|arms?|silhouettes?))?(?:\s+(?:in\s+frame|visible|in\s+shot|on\s+camera|reflected|in\s+mirrors?))?\b/gi,
  /\b(?:camera\s+)?(?:operator|cameraperson|cameraman|filmer|videographer|shooter|crew)(?:'s)?(?:\s+(?:or|and)\s+(?:any\s+|their\s+)?(?:mirror|glass|surface)?\s*(?:reflections?|shadows?|hands?|arms?|silhouettes?))?(?:\s+(?:reflections?|shadows?|hands?|arms?))?\s+(?:stays?|remains?|kept|is|are|always)?\s*(?:strictly\s+|completely\s+|entirely\s+)?(?:off[-\s]?camera|out\s+of\s+frame|out\s+of\s+shot|not\s+(?:visible|in\s+frame|in\s+shot|reflected)|never\s+(?:visible|in\s+frame|in\s+shot|enters?\s+(?:the\s+)?frame|appears?\s+in\s+(?:frame|shot|mirrors?)|reflected))\b/gi,
  /\boff[-\s]?camera\s+(?:operator|cameraperson|cameraman|filmer|videographer|handheld)\b/gi,
  /\bno\s+(?:mirror|glass|window|metallic|surface)?\s*reflections?\s+of\s+(?:the\s+)?(?:camera\s+)?(?:operator|cameraperson|cameraman|filmer|videographer|camera|filming\s+phone|recording\s+phone|crew)\b/gi,
  /\b(?:reflection|mirror)[-\s]?free\s+of\s+(?:the\s+)?(?:operator|camera|filmer)\b/gi,
];

const OPERATOR_VIOLATION_PATTERNS = [
  /(?:拍摄者|摄影师|掌机(?:人|者)?|跟拍(?:者|人)?|机位操作者|工作人员)(?:的)?(?:手臂|手部|手|半身|身影|脸|倒影|影子)?(?:入镜|入画|出镜|露面|露脸|出现在(?:画面|镜头|镜子|玻璃|反光面?)中?|被拍到|映在)/,
  /(?:镜子|镜面|窗玻璃|落地窗|玻璃(?:窗|门|杯|面)?|橱窗|不锈钢(?:表面|面)?|反光(?:表面|面)?|金属(?:表面|面)?|屏幕|水面|瓷砖)(?:中|里|上)?(?:映出|反射出?|露出|倒映出|出现|可见)(?:了)?(?:拍摄者|摄影师|掌机(?:人|者)?|举着?手机的|拍摄手机|机位|工作人员)/,
  /(?:拍摄者|摄影师|掌机(?:人|者)?)(?:[^，。！？；,\n]{0,12})?(?:反光|镜面)?倒影/,
  /(?:露出|拍到|看见)(?:拍摄者|摄影师|掌机(?:人|者)?|举着手机拍摄的)/,
  /\b(?:camera\s+)?(?:operator|cameraperson|cameraman|filmer|videographer|shooter|crew)(?:'s)?\s+(?:reflection|shadow|hand|hands|arm|silhouette|figure|body)?\s*(?:is\s+|appears?\s+|becomes?\s+|enters?\s+|steps?\s+|caught\s+|seen\s+|shows?\s+up\s+)?(?:visible\s+)?(?:(?:in|into)\s+(?:the\s+)?(?:frame|shot|view|mirror|glass|reflection)|on\s+camera|reflected)\b/i,
  /\b(?:mirror|glass|window|screen|metallic|surface)\s+(?:reflects?|shows?|reveals?|catches?)\s+(?:the\s+)?(?:camera\s+)?(?:operator|cameraperson|cameraman|filmer|videographer|filming\s+phone|camera\s+person)\b/i,
  /\breflection\s+of\s+(?:the\s+)?(?:camera\s+)?(?:operator|cameraperson|cameraman|filmer|videographer|filming\s+phone|camera\s+and\s+operator)\b/i,
  /\b(?:visible|glimpse\s+of)\s+(?:the\s+)?(?:camera\s+)?(?:operator|cameraperson|cameraman|filmer|videographer)\b/i,
];

const RIG_NEGATIVE_LOCKS = [
  /(?:非|无|不用|不使用|未用|未使用|不采用|拒绝|避免|没有|不见)(?:Dolly\s*轨?道?|滑轨|轨道|摇臂|升降臂|航拍|无人机|稳定器|机械云台|斯坦尼康|机械臂|机械运镜)/gi,
  /\b(?:no|without|non[-\s]?|avoid|zero)\s*(?:dolly(?:\s+track)?|jib(?:\s+arm)?|crane|drone|aerial|gimbal|steadicam|slider|motion[-\s]?control|motorized\s+track|robotic\s+arm)\b/gi,
];

const RIG_PATTERNS = [
  /\bdolly(?:\s+(?:track|in|out|zoom|shot|push|pull))?\b/i,
  /\bjib(?:\s+(?:arm|shot))?\b/i,
  /\bcrane(?:\s+shot)?\b/i,
  /\b(?:drone|aerial)\s+(?:shot|footage|camera|sweep|orbit|pullback|flyover)\b/i,
  /\b(?:gimbal|steadicam|technocrane|motion[-\s]?control(?:\s+rig)?|motorized\s+(?:track|slider|head)|robotic\s+arm|orbit(?:ing)?\s+rig)\b/i,
  /\bslider\s+(?:track|shot|move|push|glide)\b/i,
  /(?:Dolly\s*轨?道?|滑轨|轨道(?:推进|横移|运镜|车|拍摄)?|摇臂|升降臂|航拍|无人机(?:镜头|跟拍|航拍)?|稳定器|斯坦尼康|机械臂|电动滑轨|程控运镜|机械云台)/i,
];

const LIGHTING_NEGATIVE_LOCKS = [
  /(?:非|无|不用|不使用|未用|未使用|不打|没有打|不采用|拒绝|避免|没有|去)(?:商业)?(?:三点(?:棚拍)?(?:布光|打光|照明)|棚拍(?:布光|打光|灯光|光效|质感)?|柔光箱|八角柔光箱|环形(?:补光)?灯|商业(?:布光|棚光|打光|影棚)|无影墙)/g,
  /\b(?:no|without|non[-\s]?|avoid|zero)\s*(?:three[-\s]?point\s+lighting|3[-\s]?point\s+lighting|studio\s+(?:lighting|strobe|softbox|setup|backdrop|key\s+light)|softbox(?:es)?|octabox|beauty\s+dish|ring\s+light|commercial\s+lighting(?:\s+rig)?|cyclorama|infinity\s+cove)\b/gi,
];

const LIGHTING_PATTERNS = [
  /\b(?:three[-\s]?point|3[-\s]?point)\s+lighting\b/i,
  /\b(?:studio\s+(?:lighting|strobe|softbox|setup|backdrop|key\s+light)|softbox(?:es)?|octabox|beauty\s+dish|key\s+light\s+and\s+fill\s+light|key\/fill\/rim|rim\s+light\s+rig|hair\s+light\s+rig|ring\s+light|commercial\s+lighting\s+rig|led\s+panel\s+setup|cyclorama|infinity\s+cove)\b/i,
  /(?:三点(?:棚拍)?(?:布光|打光|照明)|棚拍(?:布光|打光|灯光|光效)|商业(?:布光|棚光|打光|影棚)|柔光箱|八角柔光箱|雷达罩|环形(?:补光)?灯|主光[+＋/、与和]辅光|轮廓光灯架|无影墙|布光灯阵)/,
];

const ANNOUNCER_PATTERNS = [
  /(?:播音腔|主持腔|新闻联播腔|广告配音腔|朗诵腔|电视购物腔)/,
  /大家好[，,！!\s]*(?:今天(?:我要|给大家|为大家|带大家)(?:介绍|推荐|分享|种草)|欢迎来到)/,
  /家人们谁懂啊/,
  /随着(?:科技|时代|生活水平)的不断(?:发展|进步|提升)/,
  /在(?:快节奏的|当今这个|现代)社会/,
  /你是否(?:也)?曾经(?:面临|遇到|烦恼)/,
  /今天(?:我要)?给大家(?:隆重)?(?:介绍|推荐)一款/,
  /(?:彻底|完美)解决你的(?:痛点|烦恼)/,
  /(?:让我们|接下来让我们)一起(?:来)?(?:看看|探索|见证|感受)/,
  /(?:简直|真的)?(?:太绝了|封神了|闭眼冲|不买后悔)/,
  /(?:它不仅仅是一[个款件台部]|总而言之|综上所述|还在等什么[？?]?赶紧(?:点击|下单|入手))/,
  /\b(?:announcer\s+(?:voice|tone|cadence)|radio\s+host\s+(?:voice|tone)|infomercial\s+(?:voice|tone)|news\s+anchor\s+tone|voice[-\s]?of[-\s]?god)\b/i,
  /\b(?:hey\s+guys|what(?:'s|\s+is)\s+up\s+everyone|welcome\s+back\s+to\s+my\s+channel)\b/i,
  /\bin\s+today(?:'s)?\s+(?:fast[-\s]?paced|modern|busy)\s+world\b/i,
  /\bare\s+you\s+tired\s+of\b/i,
  /\bintroducing\s+the\s+(?:all[-\s]?new|revolutionary|ultimate)\b/i,
  /\blet(?:'s|\s+us)\s+dive\s+(?:right\s+)?in(?:to)?\b/i,
  /\b(?:without\s+further\s+ado|wait\s+no\s+more|don(?:'t|\s+not)\s+miss\s+out|act\s+now|in\s+conclusion)\b/i,
  /\bdesigned\s+to\s+elevate\s+your\b/i,
  /\bit(?:'s|\s+is)\s+not\s+just\s+(?:a|an)\b.{0,40}\bit(?:'s|\s+is)\s+(?:a|an)\b/i,
];

function stripPatterns(text, patterns) {
  let out = text;
  for (const re of patterns) {
    out = out.replace(re, ' ');
  }
  return out;
}

function findFirstMatch(text, patterns) {
  for (const re of patterns) {
    const m = text.match(re);
    if (m) return m[0];
  }
  return null;
}

function normalizeStringList(arr) {
  if (!Array.isArray(arr) || arr.length === 0) return null;
  const trimmed = [];
  for (const item of arr) {
    if (typeof item !== 'string' || item.trim().length === 0) return null;
    trimmed.push(item.trim());
  }
  return trimmed;
}

function invariantListsMatch(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  const sortedA = [...a].sort();
  const sortedB = [...b].sort();
  for (let i = 0; i < sortedA.length; i += 1) {
    if (sortedA[i] !== sortedB[i]) return false;
  }
  return true;
}

function isLockedCopyCheckEnabled(spec) {
  return spec?.locked_source?.check_locked_copy === true;
}

export function validate(spec, compiled) {
  const hardErrors = [];
  const reviewRequired = [];
  const advisories = [];

  const data = isPlainObject(compiled?.data) ? compiled.data : {};
  const expectedDuration = data.duration;
  const expectedPlatform = data.platform;
  const expectedLanguage = data.language;
  const platformSafeZones =
    (isPlainObject(compiled?.thresholds?.safe_zones) && compiled.thresholds.safe_zones) ||
    (isPlainObject(data.safe_zones) && data.safe_zones) ||
    PLATFORM_SAFE_ZONES[expectedPlatform];

  // 1. EX_PARAMS: compiled params bounds & alignment with spec.target_duration_sec / spec.language
  const paramsValid =
    typeof expectedDuration === 'number' &&
    Number.isInteger(expectedDuration) &&
    expectedDuration >= 15 &&
    expectedDuration <= 900 &&
    typeof expectedPlatform === 'string' &&
    VALID_PLATFORMS.has(expectedPlatform) &&
    typeof expectedLanguage === 'string' &&
    VALID_LANGUAGES.has(expectedLanguage);

  if (!paramsValid) {
    hardErrors.push({
      rule_id: 'EX_PARAMS',
      target: 'active_template.params',
      message: '模板编译参数越界或缺失：duration 须为 15–900 整数，platform 须为 douyin|xiaohongshu|reels|shorts，language 须为 zh|en|bilingual。',
    });
  } else {
    if (
      typeof spec?.target_duration_sec !== 'number' ||
      Math.abs(spec.target_duration_sec - expectedDuration) > EPS
    ) {
      hardErrors.push({
        rule_id: 'EX_PARAMS',
        target: 'target_duration_sec',
        message: `spec.target_duration_sec（${String(spec?.target_duration_sec)}）与模板参数 duration（${expectedDuration}）不一致，请同步二者。`,
      });
    }
    if (spec?.language !== expectedLanguage) {
      hardErrors.push({
        rule_id: 'EX_PARAMS',
        target: 'language',
        message: `spec.language（${String(spec?.language)}）与模板参数 language（${expectedLanguage}）不一致，请同步二者。`,
      });
    }
  }

  // 2. EX_ASPECT: strictly 9:16
  if (spec?.aspect_ratio !== '9:16') {
    hardErrors.push({
      rule_id: 'EX_ASPECT',
      target: 'aspect_ratio',
      message: `本模板锁定竖屏 9:16，当前 aspect_ratio 为 "${String(spec?.aspect_ratio ?? '')}"。`,
    });
  }

  // 3. EX_SAFE_ZONES: platform safe zones valid & spec.safe_zones (if provided) must not relax platform margins
  if (!isFiniteSafeZone(platformSafeZones)) {
    hardErrors.push({
      rule_id: 'EX_SAFE_ZONES',
      target: 'safe_zones',
      message: '模板平台安全区配置无效。',
    });
  } else if (spec?.safe_zones !== undefined && spec?.safe_zones !== null) {
    if (!isFiniteSafeZone(spec.safe_zones)) {
      hardErrors.push({
        rule_id: 'EX_SAFE_ZONES',
        target: 'safe_zones',
        message: 'spec.safe_zones 必须包含 0..1 范围内的合法 top/right/bottom/left，且 left+right < 1、top+bottom < 1。',
      });
    } else {
      const relaxed = [];
      for (const edge of ['top', 'right', 'bottom', 'left']) {
        if (spec.safe_zones[edge] < platformSafeZones[edge] - 1e-9) {
          relaxed.push(`${edge}: ${spec.safe_zones[edge]} < ${platformSafeZones[edge]}`);
        }
      }
      if (relaxed.length > 0) {
        hardErrors.push({
          rule_id: 'EX_SAFE_ZONES',
          target: 'safe_zones',
          message: `spec.safe_zones 不得放宽平台 ${expectedPlatform} 的 UI 安全边距（${relaxed.join(', ')}）。`,
        });
      }
    }
  }

  const templateData = isPlainObject(spec?.template_data) ? spec.template_data : {};
  const characters = Array.isArray(spec?.asset_bible?.characters) ? spec.asset_bible.characters : [];
  const props = Array.isArray(spec?.asset_bible?.props) ? spec.asset_bible.props : [];
  const shots = Array.isArray(spec?.shots) ? spec.shots : [];
  const characterIds = new Set(
    characters
      .filter((c) => isPlainObject(c) && typeof c.id === 'string' && c.id.trim().length > 0)
      .map((c) => c.id),
  );

  // 4. EX_SPEAKER: exact lock of the single visible on-camera speaker invariants
  let lockedSpeakerId = null;
  const speakerAnchor = templateData.speaker_invariants;
  const speakerAnchorKeysOk =
    isPlainObject(speakerAnchor) &&
    Object.keys(speakerAnchor).every((k) => k === 'asset_id' || k === 'invariants');
  if (
    !speakerAnchorKeysOk ||
    typeof speakerAnchor.asset_id !== 'string' ||
    speakerAnchor.asset_id.trim().length === 0 ||
    normalizeStringList(speakerAnchor.invariants) === null
  ) {
    hardErrors.push({
      rule_id: 'EX_SPEAKER',
      target: 'template_data.speaker_invariants',
      message:
        'template_data.speaker_invariants 必须为 { asset_id, invariants }，精确锁定唯一出镜角色 ID 及其非空不变量列表。',
    });
  } else {
    const matchedChar = characters.find((c) => isPlainObject(c) && c.id === speakerAnchor.asset_id);
    if (!matchedChar) {
      hardErrors.push({
        rule_id: 'EX_SPEAKER',
        target: 'template_data.speaker_invariants.asset_id',
        message: `锁定的主讲角色 "${speakerAnchor.asset_id}" 未在 asset_bible.characters 中声明。`,
      });
    } else {
      lockedSpeakerId = matchedChar.id;
      const anchorList = normalizeStringList(speakerAnchor.invariants);
      const bibleList = normalizeStringList(matchedChar.invariants);
      if (!invariantListsMatch(anchorList, bibleList)) {
        hardErrors.push({
          rule_id: 'EX_SPEAKER',
          target: 'template_data.speaker_invariants.invariants',
          message: `template_data.speaker_invariants.invariants 与 asset_bible.characters["${matchedChar.id}"].invariants 未精确一致，存在角色锚点漂移。`,
        });
      }
      const speakerAppears = shots.some(
        (s) => Array.isArray(s?.in_frame_assets) && s.in_frame_assets.includes(lockedSpeakerId),
      );
      if (!speakerAppears) {
        hardErrors.push({
          rule_id: 'EX_SPEAKER',
          target: 'shots',
          message: `单人出镜讲解模板要求锁定角色 "${lockedSpeakerId}" 至少在一个镜头中出镜。`,
        });
      }
    }
  }

  // Fallback speakerId for EX_SOLO if speaker_invariants was broken but only 1 character exists
  const effectiveSpeakerId =
    lockedSpeakerId ?? (characters.length === 1 && typeof characters[0]?.id === 'string' ? characters[0].id : null);

  // 5. EX_PRODUCT: exact lock of the single visible hero product invariants
  const productAnchor = templateData.product_continuity_anchors;
  const productAnchorKeysOk =
    isPlainObject(productAnchor) &&
    Object.keys(productAnchor).every((k) => k === 'asset_id' || k === 'invariants');
  if (
    !productAnchorKeysOk ||
    typeof productAnchor.asset_id !== 'string' ||
    productAnchor.asset_id.trim().length === 0 ||
    normalizeStringList(productAnchor.invariants) === null
  ) {
    hardErrors.push({
      rule_id: 'EX_PRODUCT',
      target: 'template_data.product_continuity_anchors',
      message:
        'template_data.product_continuity_anchors 必须为 { asset_id, invariants }，精确锁定唯一主推产品 ID 及其非空不变量列表。',
    });
  } else {
    const matchedProp = props.find((p) => isPlainObject(p) && p.id === productAnchor.asset_id);
    if (!matchedProp) {
      hardErrors.push({
        rule_id: 'EX_PRODUCT',
        target: 'template_data.product_continuity_anchors.asset_id',
        message: `锁定的主推产品 "${productAnchor.asset_id}" 未在 asset_bible.props 中声明。`,
      });
    } else {
      const anchorList = normalizeStringList(productAnchor.invariants);
      const bibleList = normalizeStringList(matchedProp.invariants);
      if (!invariantListsMatch(anchorList, bibleList)) {
        hardErrors.push({
          rule_id: 'EX_PRODUCT',
          target: 'template_data.product_continuity_anchors.invariants',
          message: `template_data.product_continuity_anchors.invariants 与 asset_bible.props["${matchedProp.id}"].invariants 未精确一致，存在产品连续性漂移。`,
        });
      }
      const productAppears = shots.some(
        (s) => Array.isArray(s?.in_frame_assets) && s.in_frame_assets.includes(matchedProp.id),
      );
      if (!productAppears) {
        hardErrors.push({
          rule_id: 'EX_PRODUCT',
          target: 'shots',
          message: `产品实拍讲解模板要求主推产品 "${matchedProp.id}" 至少在一个镜头中出镜。`,
        });
      }
    }
  }

  // 6. EX_CAMERA: literal boolean true
  if (templateData.camera_lock_3rd_person_handheld !== true) {
    hardErrors.push({
      rule_id: 'EX_CAMERA',
      target: 'template_data.camera_lock_3rd_person_handheld',
      message: 'template_data.camera_lock_3rd_person_handheld 必须为字面布尔值 true，锁定第三人称画外手持手机他拍。',
    });
  }

  // 7. EX_PRACTICAL: non-empty practical lighting & lived-in details description
  const practicalDetails = templateData.practical_lighting_and_lived_in_details;
  if (typeof practicalDetails !== 'string' || practicalDetails.trim().length < 8) {
    hardErrors.push({
      rule_id: 'EX_PRACTICAL',
      target: 'template_data.practical_lighting_and_lived_in_details',
      message:
        'template_data.practical_lighting_and_lived_in_details 必须提供具体的现场可用光与生活化环境细节描述（不少于 8 个有效字符）。',
    });
  } else {
    // EX_LIGHTING also checks project lighting statement (per SPEC 5.2)
    const cleanedPractical = stripPatterns(practicalDetails, LIGHTING_NEGATIVE_LOCKS);
    const lightingHit = findFirstMatch(cleanedPractical, LIGHTING_PATTERNS);
    if (lightingHit) {
      reviewRequired.push({
        rule_id: 'EX_LIGHTING',
        target: 'template_data.practical_lighting_and_lived_in_details',
        message: `项目灯光说明包含商业棚拍/三点布光词 "${lightingHit}"，违背原生现场可用光美学；请改为真实环境光或逐条 ack 说明例外原因。`,
      });
    }
  }

  // Compute effective safe zone for EX_OVERLAY
  const effectiveSafeZones = isFiniteSafeZone(platformSafeZones)
    ? {
        top: Math.max(platformSafeZones.top, isFiniteSafeZone(spec?.safe_zones) ? spec.safe_zones.top : 0),
        right: Math.max(platformSafeZones.right, isFiniteSafeZone(spec?.safe_zones) ? spec.safe_zones.right : 0),
        bottom: Math.max(platformSafeZones.bottom, isFiniteSafeZone(spec?.safe_zones) ? spec.safe_zones.bottom : 0),
        left: Math.max(platformSafeZones.left, isFiniteSafeZone(spec?.safe_zones) ? spec.safe_zones.left : 0),
      }
    : null;

  const lockedVoExempt =
    spec?.entry_mode === 'from_script' && !isLockedCopyCheckEnabled(spec);

  const hero = props.find(p => p?.id && p.id === productAnchor?.asset_id);
  const productDescription = [hero?.name, ...(Array.isArray(hero?.invariants) ? hero.invariants : [])].join(' ').toLowerCase();

  // Per-shot checks: EX_SOLO, EX_OVERLAY, EX_SELFIE, EX_OPERATOR, EX_RIG, EX_LIGHTING, EX_ANNOUNCER
  for (let i = 0; i < shots.length; i += 1) {
    const shot = shots[i];
    if (!isPlainObject(shot)) continue;

    // 8. EX_SOLO: only the single locked speaker may appear on camera or speak (product close-up inserts with 0 characters are allowed)
    if (effectiveSpeakerId !== null) {
      const inFrame = Array.isArray(shot.in_frame_assets) ? shot.in_frame_assets : [];
      const extraChars = inFrame.filter((id) => characterIds.has(id) && id !== effectiveSpeakerId);
      if (extraChars.length > 0) {
        hardErrors.push({
          rule_id: 'EX_SOLO',
          target: `shots[${i}].in_frame_assets`,
          message: `单人出镜模板仅允许锁定角色 "${effectiveSpeakerId}" 入镜（允许无人物的产品特写空镜），禁止额外角色入镜：${extraChars.join(', ')}。`,
        });
      }

      const dialogueList = Array.isArray(shot.dialogue) ? shot.dialogue : [];
      for (let j = 0; j < dialogueList.length; j += 1) {
        const line = dialogueList[j];
        if (isPlainObject(line) && typeof line.speaker === 'string' && line.speaker !== effectiveSpeakerId) {
          hardErrors.push({
            rule_id: 'EX_SOLO',
            target: `shots[${i}].dialogue[${j}].speaker`,
            message: `单人出镜讲解仅允许锁定角色 "${effectiveSpeakerId}" 说话，禁止出现其他说话人 "${line.speaker}"。`,
          });
        }
      }
    }

    // 9. EX_OVERLAY: all overlay coordinates must be present and inside platform safe zones
    const overlays = Array.isArray(shot.overlays) ? shot.overlays : [];
    if (effectiveSafeZones && overlays.length > 0) {
      const minX = effectiveSafeZones.left;
      const maxX = 1 - effectiveSafeZones.right;
      const minY = effectiveSafeZones.top;
      const maxY = 1 - effectiveSafeZones.bottom;
      for (let j = 0; j < overlays.length; j += 1) {
        const ov = overlays[j];
        const x = ov?.x;
        const y = ov?.y;
        const hasCoords =
          typeof x === 'number' && Number.isFinite(x) && typeof y === 'number' && Number.isFinite(y);
        if (!hasCoords) {
          hardErrors.push({
            rule_id: 'EX_OVERLAY',
            target: `shots[${i}].overlays[${j}]`,
            message: `平台 ${expectedPlatform} 已启用 9:16 UI 安全区，字卡必须显式提供落在安全区内的归一化坐标 x/y。`,
          });
        } else if (x < minX - 1e-9 || x > maxX + 1e-9 || y < minY - 1e-9 || y > maxY + 1e-9) {
          hardErrors.push({
            rule_id: 'EX_OVERLAY',
            target: `shots[${i}].overlays[${j}]`,
            message: `字卡坐标 (${x}, ${y}) 越出平台 ${expectedPlatform} 安全区范围 x∈[${round2(minX)}, ${round2(maxX)}], y∈[${round2(minY)}, ${round2(maxY)}]。`,
          });
        }
      }
    }

    // 10-13. Visual field scans: EX_SELFIE, EX_OPERATOR, EX_RIG, EX_LIGHTING
    const inFrameAssets = Array.isArray(shot.in_frame_assets) ? shot.in_frame_assets : [];
    const hasCharacterInShot =
      inFrameAssets.some((id) => characterIds.has(id)) ||
      (Array.isArray(shot.dialogue) && shot.dialogue.some((d) => d?.is_off_frame === false));
    const visualFields = collectShotVisualFields(shot, i);
    for (const { target, text } of visualFields) {
      // EX_SELFIE (HARD, with negative-lock stripping; zero-character product-only shots cannot be selfies)
      if (hasCharacterInShot) {
        const cleanedSelfie = stripPatterns(text, SELFIE_NEGATIVE_LOCKS);
        const selfieHit = findFirstMatch(cleanedSelfie, SELFIE_VIOLATION_PATTERNS);
        if (selfieHit) {
          hardErrors.push({
            rule_id: 'EX_SELFIE',
            target,
            message: `检测到自拍视角或出镜人手持拍摄手机表述 "${selfieHit}"，违背第三人称画外手持手机他拍红线。`,
          });
        }
      }

      // EX_OPERATOR (HARD, with negative-lock stripping)
      const cleanedOperator = stripPatterns(text, OPERATOR_NEGATIVE_LOCKS);
      const operatorHit = findFirstMatch(cleanedOperator, OPERATOR_VIOLATION_PATTERNS);
      if (operatorHit) {
        hardErrors.push({
          rule_id: 'EX_OPERATOR',
          target,
          message: `检测到拍摄者或镜面反光倒影入镜表述 "${operatorHit}"，拍摄者及机位倒影严禁入镜。`,
        });
      }

      // EX_RIG (Review-and-Ack)
      // Only mask the named device in a visible product description. Keep
      // camera instructions and explicit shooting/lighting uses reviewable.
      const productVisible = hero && inFrameAssets.includes(hero.id);
      const equipmentText = !productVisible || target.endsWith('.camera_move') ? text :
        text.replace(/环形(?:补光)?灯|柔光箱|稳定器|机械云台|滑轨|云台|\b(?:gimbal|ring light|softbox|steadicam)\b/gi,
          (word, offset, full) => {
            const context = full.slice(Math.max(0, offset - 10), offset + word.length + 10);
            const technique = /运镜|跟拍|拍摄|机位|布光|打光|补光照|推镜|镜头推进|照亮|\b(?:shot|shoot|filmed|tracking|lighting|lit by)\b/i;
            return productDescription.includes(word.toLowerCase()) && !technique.test(context) ? ' ' : word;
          });
      const cleanedRig = stripPatterns(equipmentText, RIG_NEGATIVE_LOCKS);
      const rigHit = findFirstMatch(cleanedRig, RIG_PATTERNS);
      if (rigHit) {
        reviewRequired.push({
          rule_id: 'EX_RIG',
          target,
          message: `检测到机械运镜/辅助器材词 "${rigHit}"（轨道/摇臂/航拍/稳定器），与原生手机手持质感冲突；请改为自然手持运镜或逐条 ack。`,
        });
      }

      // EX_LIGHTING (Review-and-Ack)
      const cleanedLight = stripPatterns(equipmentText, LIGHTING_NEGATIVE_LOCKS);
      const lightHit = findFirstMatch(cleanedLight, LIGHTING_PATTERNS);
      if (lightHit) {
        reviewRequired.push({
          rule_id: 'EX_LIGHTING',
          target,
          message: `检测到商业棚拍/三点布光词 "${lightHit}"，与实景可用光质感冲突；请改为现场自然/实景光或逐条 ack。`,
        });
      }
    }

    // 14. EX_ANNOUNCER (Review-and-Ack, respects from_script locked VO exemption)
    const dialogueList = Array.isArray(shot.dialogue) ? shot.dialogue : [];
    for (let j = 0; j < dialogueList.length; j += 1) {
      const line = dialogueList[j];
      if (!isPlainObject(line)) continue;
      const candidates = [
        { sub: 'text', val: line.text },
        { sub: 'translation', val: line.translation },
        { sub: 'delivery_cues', val: line.delivery_cues },
      ];
      for (const { sub, val } of candidates) {
        if (typeof val !== 'string' || val.trim().length === 0) continue;
        const hit = findFirstMatch(val, ANNOUNCER_PATTERNS);
        if (hit) {
          reviewRequired.push({
            rule_id: 'EX_ANNOUNCER',
            target: `shots[${i}].dialogue[${j}].${sub}`,
            message: `检测到播音腔或模板化营销/AI 口播套话 "${hit}"，请改回真实日常口语或逐条 ack 说明保留理由。`,
          });
        }
      }
    }

    if (!lockedVoExempt && isPlainObject(shot.voiceover)) {
      const voCandidates = [
        { sub: 'text', val: shot.voiceover.text },
        { sub: 'translation', val: shot.voiceover.translation },
      ];
      for (const { sub, val } of voCandidates) {
        if (typeof val !== 'string' || val.trim().length === 0) continue;
        const hit = findFirstMatch(val, ANNOUNCER_PATTERNS);
        if (hit) {
          reviewRequired.push({
            rule_id: 'EX_ANNOUNCER',
            target: `shots[${i}].voiceover.${sub}`,
            message: `检测到播音腔或模板化营销/AI 口播套话 "${hit}"，请改回自然口语或逐条 ack 说明保留理由。`,
          });
        }
      }
    }
  }

  // Also scan optional hook_variants spoken lines for EX_ANNOUNCER
  const hookVariants = Array.isArray(spec?.hook_variants) ? spec.hook_variants : [];
  for (let k = 0; k < hookVariants.length; k += 1) {
    const hv = hookVariants[k];
    if (!isPlainObject(hv)) continue;
    for (const sub of ['opening_line', 'translation']) {
      const val = hv[sub];
      if (typeof val !== 'string' || val.trim().length === 0) continue;
      const hit = findFirstMatch(val, ANNOUNCER_PATTERNS);
      if (hit) {
        reviewRequired.push({
          rule_id: 'EX_ANNOUNCER',
          target: `hook_variants[${k}].${sub}`,
          message: `备选开场口播检测到播音腔或模板化套话 "${hit}"，请改回自然口语或逐条 ack 说明保留理由。`,
        });
      }
    }
  }

  // Planning budget advisories: target_shots range & 80% speaking window (20% reserved for hands-on demo & breathing)
  if (paramsValid && shots.length > 0) {
    const targetShots = Array.isArray(data.target_shots)
      ? data.target_shots
      : [Math.ceil(expectedDuration / 7), Math.floor(expectedDuration / 3)];
    if (shots.length < targetShots[0] || shots.length > targetShots[1]) {
      advisories.push({
        rule_id: 'EX_BUDGET',
        target: 'shots',
        message: `当前总镜数（${shots.length}）超出 ${expectedDuration}s 建议镜数区间 [${targetShots[0]}, ${targetShots[1]}]，请注意保持手持实拍节奏自然呼吸。`,
      });
    }

    const cap = isPlainObject(spec?.capabilities) ? spec.capabilities : {};
    const posNum = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);
    const rates = {
      zh_cps: posNum(cap.zh_cps) !== null ? Math.min(4, cap.zh_cps) : 4,
      en_wpm: posNum(cap.en_wpm) !== null ? Math.min(130, cap.en_wpm) : 130,
    };
    let totalSpokenSec = 0;
    for (const shot of shots) {
      if (!isPlainObject(shot)) continue;
      if (Array.isArray(shot.dialogue)) {
        for (const d of shot.dialogue) {
          if (isPlainObject(d)) {
            totalSpokenSec += estimateBilingualSpeechSec(d.text ?? '', d.translation ?? '', rates);
          }
        }
      }
      if (isPlainObject(shot.voiceover)) {
        totalSpokenSec += estimateBilingualSpeechSec(shot.voiceover.text ?? '', shot.voiceover.translation ?? '', rates);
      }
    }
    const maxSpeakingSec = round2(expectedDuration * 0.8);
    if (totalSpokenSec > maxSpeakingSec + EPS) {
      advisories.push({
        rule_id: 'EX_BUDGET',
        target: 'shots',
        message: `全片估算口播总时长 ${round2(totalSpokenSec)}s 超出 80% 口播规划预算（${maxSpeakingSec}s），建议精简台词以留足 20% 双手实操与自然换气留白。`,
      });
    }
  }

  return { hardErrors, reviewRequired, advisories };
}

function escapeCell(value) {
  return String(value ?? '')
    .replace(/\r?\n/g, ' ')
    .replace(/\|/g, '\\|')
    .trim();
}

function formatPct(frac) {
  return `${Math.round(frac * 100)}% (${frac})`;
}

export function renderSection(spec, compiled) {
  const data = isPlainObject(compiled?.data) ? compiled.data : {};
  const language = spec?.language ?? data.language ?? 'zh';
  const platform = data.platform ?? 'douyin';
  const duration = data.duration ?? spec?.target_duration_sec ?? 30;
  const hookWin = Array.isArray(data.hook_window_sec) ? data.hook_window_sec : [0, Math.min(3, round2(duration / 10))];
  const targetShots = Array.isArray(data.target_shots)
    ? data.target_shots
    : [Math.ceil(duration / 7), Math.floor(duration / 3)];
  const speechBudget = isPlainObject(data.speech_budget) ? data.speech_budget : {};
  const cap = isPlainObject(spec?.capabilities) ? spec.capabilities : {};
  const posNum = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);
  const effMaxShot = posNum(cap.max_shot_sec) !== null ? Math.min(10, cap.max_shot_sec) : 10;
  const effZhCps = posNum(cap.zh_cps) !== null ? Math.min(4, cap.zh_cps) : 4;
  const effEnWpm = posNum(cap.en_wpm) !== null ? Math.min(130, cap.en_wpm) : 130;
  const speakingWin = typeof speechBudget.speaking_window_sec === 'number' ? speechBudget.speaking_window_sec : round2(duration * 0.8);
  const effZhMaxChars = effZhCps !== 4 ? Math.floor(speakingWin * effZhCps) : speechBudget.zh_max_chars;
  const effEnMaxWords = effEnWpm !== 130 ? Math.floor((speakingWin / 60) * effEnWpm) : speechBudget.en_max_words;
  const safeZones =
    (isPlainObject(spec?.safe_zones) && isFiniteSafeZone(spec.safe_zones) && spec.safe_zones) ||
    (isPlainObject(compiled?.thresholds?.safe_zones) && compiled.thresholds.safe_zones) ||
    PLATFORM_SAFE_ZONES[platform] ||
    PLATFORM_SAFE_ZONES.douyin;

  const td = isPlainObject(spec?.template_data) ? spec.template_data : {};
  const speakerAnchor = isPlainObject(td.speaker_invariants) ? td.speaker_invariants : null;
  const productAnchor = isPlainObject(td.product_continuity_anchors) ? td.product_continuity_anchors : null;
  const speakerId = speakerAnchor?.asset_id ?? '（未锁定）';
  const speakerInv = Array.isArray(speakerAnchor?.invariants) && speakerAnchor.invariants.length > 0
    ? speakerAnchor.invariants.map((s) => escapeCell(s)).join('；')
    : '（未提供）';
  const productId = productAnchor?.asset_id ?? '（未锁定）';
  const productInv = Array.isArray(productAnchor?.invariants) && productAnchor.invariants.length > 0
    ? productAnchor.invariants.map((s) => escapeCell(s)).join('；')
    : '（未提供）';
  const practicalText =
    typeof td.practical_lighting_and_lived_in_details === 'string' &&
    td.practical_lighting_and_lived_in_details.trim().length > 0
      ? escapeCell(td.practical_lighting_and_lived_in_details)
      : '（未提供）';

  const platformNameZh = PLATFORM_LABELS[platform]?.zh ?? platform;
  const platformNameEn = PLATFORM_LABELS[platform]?.en ?? platform;

  if (language === 'en') {
    const enBudgetLine =
      effEnMaxWords !== undefined
        ? `${effEnMaxWords} words max (${speechBudget.speaking_window_sec}s @ ${effEnWpm} wpm; ${speechBudget.demo_and_breath_sec}s reserved for two-hand demo & breathing)`
        : `80% speaking window @ ${effEnWpm} wpm (20% reserved for hands-on demo & breathing)`;

    return [
      '## Authentic Handheld Smartphone Camera, Optics & Anti-Synthetic Execution Spec',
      '',
      `- **Format & Pacing Lock**: ${platformNameEn} | 9:16 vertical | ${duration}s total | max shot length \`${effMaxShot}s\` | hook window \`${hookWin[0]}–${hookWin[1]}s\` | target shot count \`${targetShots[0]}–${targetShots[1]}\``,
      `- **Speech Planning Budget (80% Rule)**: ${enBudgetLine}`,
      '- **Camera & Framing Lock**: Strictly third-person off-camera handheld smartphone shot (`non-selfie, off-camera handheld smartphone shot`). Speaker hands stay free of the filming phone (may naturally hold a demo smartphone if that is the product). Camera operator and mirror/glass reflections never appear in frame.',
      '- **Optics & Movement**: Smartphone main lens (`24–28mm` equivalent) with natural small-sensor depth of field, subtle organic handheld micro-shake and breathing. No dolly tracks, jib arms, cranes, drones, or motorized gimbals.',
      `- **Practical Lighting & Lived-In Details**: ${practicalText}`,
      `- **Sole On-Camera Speaker Anchor (\`${escapeCell(speakerId)}\`)**: ${speakerInv}`,
      `- **Single Hero Product Anchor (\`${escapeCell(productId)}\`)**: ${productInv}`,
      '',
      '### Platform 9:16 UI Safe Zones',
      '',
      '| Edge | Margin | Safe Coordinate Bound |',
      '| --- | --- | --- |',
      `| Top | ${formatPct(safeZones.top)} | y >= ${round2(safeZones.top)} |`,
      `| Right | ${formatPct(safeZones.right)} | x <= ${round2(1 - safeZones.right)} |`,
      `| Bottom | ${formatPct(safeZones.bottom)} | y <= ${round2(1 - safeZones.bottom)} |`,
      `| Left | ${formatPct(safeZones.left)} | x >= ${round2(safeZones.left)} |`,
      '',
    ].join('\n');
  }

  if (language === 'bilingual') {
    const zhBudget =
      effZhMaxChars !== undefined
        ? `中文上限 ${effZhMaxChars} 字（${speechBudget.speaking_window_sec}s × ${effZhCps} 字/秒）`
        : `中文 80% 时长 × ${effZhCps} 字/秒`;
    const enBudget =
      effEnMaxWords !== undefined
        ? `English max ${effEnMaxWords} words (${speechBudget.speaking_window_sec}s @ ${effEnWpm} wpm)`
        : `English 80% duration @ ${effEnWpm} wpm`;

    return [
      '## 原生手机实拍机位、光学与去合成感执行规范 / Authentic Handheld Smartphone Camera, Optics & Anti-Synthetic Execution Spec',
      '',
      `- **规格与节奏锁 / Format & Pacing Lock**：${platformNameZh} | 9:16 竖屏 | 总长 ${duration}s | 单镜上限 \`${effMaxShot}s\` | 钩子窗 \`${hookWin[0]}–${hookWin[1]}s\` | 建议镜数 \`${targetShots[0]}–${targetShots[1]}\``,
      `- **80% 口播预算（双语分列不相加） / Speech Budget (Separate Tracks, Not Summed)**：${zhBudget}；${enBudget}（预留 20% = ${speechBudget.demo_and_breath_sec ?? round2(duration * 0.2)}s 给双手实操与自然换气 / reserved for hands-on demo & breath）`,
      '- **第三人称手持他拍锁 / 3rd-Person Off-Camera Handheld Lock**：严格第三人称画外手持手机他拍（`non-selfie, off-camera handheld smartphone shot`）；出镜人双手不持拍摄手机，拍摄者及镜面反光倒影全程不入镜（可自然手持演示手机类产品本身）。',
      '- **光学与运镜 / Optics & Motion**：手机主摄等效 `24–28mm` 与小底自然景深，保留原生手持微晃与呼吸感；禁止滑轨/摇臂/航拍/稳定器机械运镜（No dolly, jib, drone, or motorized gimbal）。',
      `- **现场可用光与生活质感 / Practical Lighting & Lived-In Details**：${practicalText}`,
      `- **唯一出镜角色锚点 / Sole Speaker Anchor（\`${escapeCell(speakerId)}\`）**：${speakerInv}`,
      `- **唯一主推产品锚点 / Hero Product Anchor（\`${escapeCell(productId)}\`）**：${productInv}`,
      '',
      '### 平台 9:16 UI 安全边距 / Platform 9:16 UI Safe Zones',
      '',
      '| 边缘 / Edge | 避让边距 / Margin | 合法坐标边界 / Safe Bound |',
      '| --- | --- | --- |',
      `| 顶边 / Top | ${formatPct(safeZones.top)} | y >= ${round2(safeZones.top)} |`,
      `| 右边 / Right | ${formatPct(safeZones.right)} | x <= ${round2(1 - safeZones.right)} |`,
      `| 底边 / Bottom | ${formatPct(safeZones.bottom)} | y <= ${round2(1 - safeZones.bottom)} |`,
      `| 左边 / Left | ${formatPct(safeZones.left)} | x >= ${round2(safeZones.left)} |`,
      '',
    ].join('\n');
  }

  // Default: zh
  const zhBudgetLine =
    effZhMaxChars !== undefined
      ? `上限 ${effZhMaxChars} 字（按 80% 时长 ${speechBudget.speaking_window_sec}s × ${effZhCps} 字/秒估算，预留 20% = ${speechBudget.demo_and_breath_sec}s 给双手实操与自然换气）`
      : `按 80% 时长 × ${effZhCps} 字/秒规划，预留 20% 给双手操作与换气`;

  return [
    '## 原生手机实拍机位、光学与去合成感执行规范',
    '',
    `- **规格与节奏锁**：${platformNameZh}｜9:16 竖屏｜总长 ${duration}s｜单镜上限 \`${effMaxShot}s\`｜开场钩子窗 \`${hookWin[0]}–${hookWin[1]}s\`｜目标镜数 \`${targetShots[0]}–${targetShots[1]}\` 镜`,
    `- **80% 口播规划预算**：${zhBudgetLine}`,
    '- **机位铁律**：严格锁死第三人称画外手持手机他拍（`non-selfie, off-camera handheld smartphone shot`）；画外掌机且拍摄者与镜面反光倒影全程不入镜；出镜人双手绝不持拍摄手机，可自然手持实物产品演示（含演示手机类产品本身）。',
    '- **光学与质感**：追求真实手机随手拍（`Raw Authentic Smartphone Footage`），遵循手机主摄等效 `24–28mm` 与小底自然景深，保留原生手持微晃与呼吸感；拒绝滑轨、摇臂、航拍、稳定器机械运镜与三点商业棚拍打光。',
    `- **现场可用光与生活细节**：${practicalText}`,
    `- **唯一出镜角色锚点（\`${escapeCell(speakerId)}\`）**：${speakerInv}`,
    `- **唯一主推产品锚点（\`${escapeCell(productId)}\`）**：${productInv}`,
    '',
    '### 平台 9:16 UI 避让安全边距',
    '',
    '| 边缘 | 避让边距 | 合法坐标边界 |',
    '| --- | --- | --- |',
    `| 顶边（Top） | ${formatPct(safeZones.top)} | y >= ${round2(safeZones.top)} |`,
    `| 右边（Right） | ${formatPct(safeZones.right)} | x <= ${round2(1 - safeZones.right)} |`,
    `| 底边（Bottom） | ${formatPct(safeZones.bottom)} | y <= ${round2(1 - safeZones.bottom)} |`,
    `| 左边（Left） | ${formatPct(safeZones.left)} | x >= ${round2(safeZones.left)} |`,
    '',
  ].join('\n');
}
