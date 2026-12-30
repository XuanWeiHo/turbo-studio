import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  detectStalePhases,
  lockHash,
  refreshLock,
  stampPhases,
} from "./hashes.mjs";
import { IngestError, ingestContent, ingestFile } from "./ingest.mjs";
import { checkRenderDrift, renderSpecMarkdown } from "./render.mjs";
import {
  TemplateError,
  compileTemplate,
  inspectTemplate,
  loadTemplate,
} from "./template-loader.mjs";
import { checkCritic, createDraft, criticPacket } from "./workflow.mjs";
import { validateForRender, validateSpec } from "./validate.mjs";

function assert(condition, message) {
  if (!condition) {
    throw new Error(message || "Assertion failed");
  }
}

function hasRule(findings, ruleId, targetContains = null) {
  return findings.some(
    (f) =>
      f.rule_id === ruleId &&
      (targetContains === null || String(f.target).includes(targetContains) || f.paths?.some(p => p.includes(targetContains))),
  );
}

function makeBaseScratchSpec() {
  const spec = {
    schema_version: "1.0",
    title: "柜台交钥匙测试片",
    entry_mode: "from_scratch",
    mode: "dramatic",
    language: "zh",
    tone_anchor: "克制冷静的夜班写实质感",
    target_duration_sec: 18,
    aspect_ratio: "16:9",
    edit_permission: "faithful",
    rejected_stock_solution: "拒绝煽情独白配大提琴慢动作回放",
    hero_moment: "旧黄铜钥匙滑进不锈钢托盘发出一声脆响，前台手指按住托盘边缘未松开",
    phase_hashes: { concept: null, assets: null, shots: null, retired_ids: ["S99"] },
    decision_log: [],
    acks: [],
    active_template: null,
    template_data: null,
    safe_zones: { top: 0.08, right: 0.08, bottom: 0.12, left: 0.08 },
    asset_bible: {
      characters: [
        {
          id: "char_tenant",
          name: "租客林舟",
          invariants: ["32岁男性", "深灰防水冲锋衣", "左腕旧皮带手表"],
          state_timeline: [{ at: "S01", state: "肩背双肩包，右手攥紧钥匙" }],
          voice_id: "voice_male_calm_01",
          reference_authority: { face: "ref_tenant_face_01.png" },
        },
        {
          id: "char_clerk",
          name: "夜班前台",
          invariants: ["45岁女性", "藏蓝西装马甲", "银丝圆框眼镜"],
          state_timeline: [{ at: "S01", state: "坐在玻璃柜台后翻登记簿" }],
          voice_id: "voice_female_dry_01",
          reference_authority: { face: "ref_clerk_face_01.png" },
        },
      ],
      locations: [
        {
          id: "loc_desk",
          name: "公寓玻璃前台",
          invariants: ["磨砂玻璃隔板", "暖白台灯", "木质台面"],
          state_timeline: [],
          voice_id: null,
          reference_authority: { lighting: "ref_desk_night_01.png" },
        },
      ],
      props: [
        {
          id: "prop_key",
          name: "402号黄铜钥匙",
          invariants: ["褪色红牌写着402", "蓝橡皮筋缠绕钥匙柄"],
          state_timeline: [{ at: "S02", state: "平躺在不锈钢托盘中央" }],
          voice_id: null,
          reference_authority: { silhouette: "ref_key_402.png" },
        },
        {
          id: "prop_tray",
          name: "不锈钢托盘",
          invariants: ["带细密划痕的长方托盘"],
          state_timeline: [],
          voice_id: null,
          reference_authority: { surface: "ref_tray_steel.png" },
        },
      ],
    },
    shots: [
      {
        shot_id: "S01",
        duration_sec: 4,
        start_sec: 0,
        end_sec: 4,
        shot_intent: "建立深夜退房前的克制对峙",
        in_frame_assets: ["char_tenant", "loc_desk", "prop_key", "prop_tray"],
        keyframe_spec: "中景，林舟站在磨砂玻璃柜台外侧，暖白台灯打亮木台面与不锈钢托盘，右手握着缠蓝皮筋的402钥匙。",
        motion_spec: {
          action_delta: "林舟松开指节，将402黄铜钥匙轻放进不锈钢托盘",
          camera_move: "固定三脚架微幅呼吸感静置",
          action_beats: 1,
          entry_state: "钥匙攥在林舟掌心",
          end_state: "钥匙落入不锈钢托盘静止",
          continuation_mode: "hard_cut",
        },
        dialogue: [
          {
            speaker: "char_tenant",
            text: "水电表照片发你了。",
            is_off_frame: false,
            mouth_visible: true,
            delivery_cues: "平稳低声",
          },
        ],
        voiceover: null,
        sfx_ambience: "老式荧光灯轻微电流声，黄铜碰击钢盘脆响",
        music_cue: "静默",
        overlays: [{ text: "凌晨两点十分", x: 0.2, y: 0.15 }],
      },
      {
        shot_id: "S02",
        duration_sec: 9,
        start_sec: 4,
        end_sec: 13,
        shot_intent: "以托盘滑动替代直接接触，显露僵持细节",
        in_frame_assets: ["char_clerk", "loc_desk", "prop_key", "prop_tray"],
        keyframe_spec: "近景俯拍不锈钢托盘与登记簿，前台左手食指搭在托盘外沿，台灯反光落在旧划痕上。",
        motion_spec: {
          action_delta: "前台用指腹将不锈钢托盘向柜台内侧缓慢拖回十厘米，停顿半拍后翻开登记簿签名页",
          camera_move: "缓慢顺推贴近托盘与签字笔",
          action_beats: 2,
          entry_state: "托盘位于玻璃槽口中央",
          end_state: "托盘停在登记簿左侧，笔尖落纸",
          continuation_mode: "match_cut",
        },
        dialogue: [
          {
            speaker: "char_clerk",
            text: "押金按合同三个工作日退回原卡，这里签字。",
            is_off_frame: false,
            mouth_visible: true,
            delivery_cues: "公事公办",
          },
        ],
        voiceover: null,
        sfx_ambience: "金属托盘擦过木台面的摩擦声与纸页翻动声",
        music_cue: "低频大提琴极轻铺底",
        overlays: [],
      },
      {
        shot_id: "S03",
        duration_sec: 5,
        start_sec: 13,
        end_sec: 18,
        parent: "S01",
        shot_intent: "留白收尾，保留退房后的空白感",
        in_frame_assets: ["char_tenant", "loc_desk"],
        keyframe_spec: "中远景，玻璃门外雨丝斜落，林舟收好回执单转身背向柜台。",
        motion_spec: {
          action_delta: "林舟单肩甩起双肩包带，迈步走向走廊出口",
          camera_move: "静置目送",
          action_beats: 1,
          entry_state: "林舟站在柜台外收起回执",
          end_state: "林舟背影行至玻璃门前",
          continuation_mode: "sound_bridge",
        },
        dialogue: [],
        voiceover: null,
        sfx_ambience: "门外细雨声逐渐放大",
        music_cue: "低频弦乐淡出",
        overlays: [],
      },
    ],
  };
  return stampPhases(spec);
}

function makeBaseFromScriptSpec() {
  const rows = [
    { row_id: "R01", text: "早高峰刷卡过闸机时，[停顿]右手端着九分满的热美式，左手根本腾不开去拧传统背包搭扣。" },
    { row_id: "R02", text: "" },
    { row_id: "R03", text: "【音乐起】这枚侧滑磁扣只靠拇指一推就弹开，(轻笑)咖啡液面连一滴都不晃出来。" },
  ];
  const lockedSource = {
    format: "csv",
    source_file: "demo.csv",
    baseline_hash: "",
    check_locked_copy: false,
    rows,
  };
  lockedSource.baseline_hash = lockHash(lockedSource);

  const spec = {
    schema_version: "1.0",
    title: "单手开包扣锁稿测试",
    entry_mode: "from_script",
    mode: "commercial_info",
    language: "zh",
    tone_anchor: "城市通勤纪实，利落有物理实感",
    target_duration_sec: 22,
    aspect_ratio: "9:16",
    edit_permission: "faithful",
    rejected_stock_solution: "拒绝逐字配图PPT与白底产品旋转特效",
    visual_spine: "全程锁定一杯九分满热美式杯口晃动幅度作为单手省力的物理标尺",
    locked_source: lockedSource,
    phase_hashes: { concept: null, assets: null, shots: null, retired_ids: [] },
    decision_log: [],
    acks: [],
    active_template: null,
    template_data: null,
    safe_zones: null,
    asset_bible: {
      characters: [
        {
          id: "char_commuter",
          name: "通勤女性",
          invariants: ["29岁女性", "米色风衣", "齐耳短发"],
          state_timeline: [],
          voice_id: "voice_vo_zh_01",
          reference_authority: { face: "ref_commuter.png" },
        },
      ],
      locations: [
        {
          id: "loc_gate",
          name: "地铁早高峰闸机口",
          invariants: ["不锈钢闸机翼门", "浅灰水磨石地面"],
          state_timeline: [],
          voice_id: null,
          reference_authority: { space: "ref_subway_gate.png" },
        },
      ],
      props: [
        {
          id: "prop_cup",
          name: "热美式纸杯",
          invariants: ["白纸杯九分满深褐咖啡", "杯口挂一小滴水珠"],
          state_timeline: [],
          voice_id: null,
          reference_authority: { prop: "ref_cup.png" },
        },
        {
          id: "prop_buckle",
          name: "侧滑磁扣邮差包",
          invariants: ["哑光黑铝合金侧滑磁扣", "炭灰尼龙包身"],
          state_timeline: [],
          voice_id: null,
          reference_authority: { detail: "ref_buckle.png" },
        },
      ],
    },
    shots: [
      {
        shot_id: "S01",
        duration_sec: 6,
        source_row_ids: ["R01"],
        shot_intent: "建立右手端满杯咖啡的物理束缚（R01 前半句）",
        in_frame_assets: ["char_commuter", "loc_gate", "prop_cup"],
        keyframe_spec: "特写右手稳端九分满热美式纸杯，杯口边缘挂着一粒咖啡水珠，背景是早高峰闸机人流。",
        motion_spec: {
          action_delta: "通勤女性侧身贴近闸机感应区，手腕微调保持杯口水平",
          camera_move: "低角度手持跟拍杯口",
          action_beats: 1,
          entry_state: "纸杯距闸机半米",
          end_state: "翼门打开瞬间杯面稳住",
          continuation_mode: "hard_cut",
        },
        dialogue: [],
        voiceover: {
          text: "早高峰刷卡过闸机时，右手端着九分满的热美式，",
          source_row_ids: ["R01"],
        },
        sfx_ambience: "地铁闸机滴声与人流脚步声",
        music_cue: "轻快打击乐起拍",
        overlays: [],
      },
      {
        shot_id: "S02",
        duration_sec: 5,
        source_row_ids: ["R01"],
        shot_intent: "承接 R01 后半句展示单手操作需求",
        in_frame_assets: ["char_commuter", "prop_buckle", "loc_gate"],
        keyframe_spec: "近景左手扶住炭灰邮差包翻盖，哑光黑侧滑磁扣卡在腰侧。",
        motion_spec: {
          action_delta: "左手四指托住包底，拇指搭上哑光黑磁扣侧棱",
          camera_move: "自然跟手下移至包扣",
          action_beats: 1,
          entry_state: "左手悬在包盖外侧",
          end_state: "拇指抵住磁扣侧滑槽",
          continuation_mode: "match_cut",
        },
        dialogue: [],
        voiceover: {
          text: "左手根本腾不开去拧传统背包搭扣。",
          source_row_ids: ["R01"],
        },
        sfx_ambience: "尼龙布料摩擦声",
        music_cue: "延续节奏",
        overlays: [],
      },
      {
        shot_id: "S03",
        duration_sec: 3,
        source_row_ids: ["R02"],
        shot_intent: "对应无声行 R02 的纯清脆机械声留白",
        in_frame_assets: ["prop_buckle"],
        keyframe_spec: "极近特写哑光黑铝合金侧滑磁扣的咬合缝隙，拇指指腹压在防滑纹路上。",
        motion_spec: {
          action_delta: "拇指向右轻推三毫米，磁扣清脆弹开",
          camera_move: "固定近距微晃",
          action_beats: 1,
          entry_state: "磁扣闭合锁死",
          end_state: "磁扣完全脱开露出包内隔层",
          continuation_mode: "audio_cut",
        },
        dialogue: [],
        voiceover: null,
        sfx_ambience: "金属磁扣清脆咔嗒声",
        music_cue: "短暂抽空半拍突出咔嗒声",
        overlays: [],
      },
      {
        shot_id: "S04",
        duration_sec: 8,
        source_row_ids: ["R03"],
        shot_intent: "以不洒咖啡的物理结果回扣母线",
        in_frame_assets: ["char_commuter", "prop_cup", "prop_buckle", "loc_gate"],
        keyframe_spec: "中近景，通勤女性左手已从包内抽出交通卡收好，右手的热美式杯口液面平稳无溢渍。",
        motion_spec: {
          action_delta: "左手自然垂落让磁扣自动吸合归位，同时步出闸机通道",
          camera_move: "侧后方随步轻移",
          action_beats: 2,
          entry_state: "包盖微张，左手插回卡片",
          end_state: "磁扣回吸闭拢，咖啡液面平稳",
          continuation_mode: "wipe_cut",
        },
        dialogue: [],
        voiceover: {
          text: "这枚侧滑磁扣只靠拇指一推就弹开，咖啡液面连一滴都不晃出来。",
          source_row_ids: ["R03"],
        },
        sfx_ambience: "自动吸合轻响与站厅环境音",
        music_cue: "干净收尾",
        overlays: [],
      },
    ],
  };
  return stampPhases(spec);
}

function makeBaseExampleSpec(overrides = {}) {
  const duration = overrides.duration ?? 30;
  const platform = overrides.platform ?? "douyin";
  const language = overrides.language ?? "zh";
  const spec = {
    schema_version: "1.0",
    title: "原生手持手机实拍示例",
    entry_mode: "from_scratch",
    mode: "commercial_info",
    language,
    tone_anchor: "真实日常窗边聊天感，彻底去棚拍与合成塑料感",
    target_duration_sec: duration,
    aspect_ratio: "9:16",
    edit_permission: "faithful",
    rejected_stock_solution: "拒绝自拍杆对着脸打三点棚拍布光播音腔念稿",
    hero_moment: "窗边自然光下左手稳托雾面演示手机，右手拇指单手划亮屏幕展示超薄中框",
    phase_hashes: { concept: null, assets: null, shots: null, retired_ids: [] },
    decision_log: [],
    acks: [],
    active_template: {
      ref: "_example",
      params: { duration, platform, language },
    },
    template_data: {
      speaker_invariants: {
        asset_id: "char_host",
        invariants: ["30岁女性", "浅灰棉质卫衣", "低马尾"],
      },
      product_continuity_anchors: {
        asset_id: "prop_demo_phone",
        invariants: ["雾面灰铝合金中框演示手机", "左上角双摄模组"],
      },
      camera_lock_3rd_person_handheld: true,
      practical_lighting_and_lived_in_details:
        "北向客厅窗户阴天自然漫射光配合书桌暖白台灯，非三点棚拍布光，木桌边放着半杯温水与折叠笔记本。",
    },
    safe_zones: null,
    asset_bible: {
      characters: [
        {
          id: "char_host",
          name: "主讲人林夏",
          invariants: ["30岁女性", "浅灰棉质卫衣", "低马尾"],
          state_timeline: [],
          voice_id: "voice_host_natural_01",
          reference_authority: { face: "ref_host_01.png" },
        },
      ],
      locations: [
        {
          id: "loc_room",
          name: "自然光客厅书桌",
          invariants: ["旧胡桃木桌面", "北向白纱窗"],
          state_timeline: [],
          voice_id: null,
          reference_authority: { room: "ref_room_01.png" },
        },
      ],
      props: [
        {
          id: "prop_demo_phone",
          name: "演示款手机",
          invariants: ["雾面灰铝合金中框演示手机", "左上角双摄模组"],
          state_timeline: [],
          voice_id: null,
          reference_authority: { product: "ref_demo_phone_01.png" },
        },
      ],
    },
    shots: [
      {
        shot_id: "S01",
        duration_sec: 4,
        shot_intent: "前三秒直观展示真实手持厚度",
        in_frame_assets: ["char_host", "prop_demo_phone", "loc_room"],
        keyframe_spec:
          "第三人称画外手持手机他拍，非自拍，拍摄者全程不入镜（含镜面/反光倒影），出镜人双手不拿拍摄手机，左手自然拿着雾面灰演示手机贴近窗光。",
        staging: "画外手持等效26mm主摄自然平视，窗外阴天漫射光从右侧柔和照亮桌面。",
        motion_spec: {
          action_delta: "林夏轻转手腕展示雾面铝合金中框，右手拇指轻点侧键亮屏",
          camera_move: "原生手持轻微呼吸跟近",
          action_beats: 1,
          entry_state: "演示手机正面朝向林夏",
          end_state: "演示手机侧棱迎着窗光显出厚度",
          continuation_mode: "hard_cut",
        },
        dialogue: [
          {
            speaker: "char_host",
            text: language === "en" ? "Two weeks in my pocket, still feels crisp." : "揣兜两周，这边框手感真省心。",
            translation: language === "bilingual" ? "Two weeks in my pocket, still feels crisp." : null,
            is_off_frame: false,
            mouth_visible: true,
            delivery_cues: "自然和朋友聊天口吻",
          },
        ],
        voiceover: null,
        sfx_ambience: "室内安静空气声与轻按侧键清脆声",
        music_cue: "原生环境声无配乐",
        overlays: [
          {
            text: language === "en" ? "2-week carry" : "两周实测",
            translation: language === "bilingual" ? "2-week carry" : null,
            x: 0.4,
            y: 0.25,
          },
        ],
      },
      {
        shot_id: "S02",
        duration_sec: 9,
        shot_intent: "纯产品特写空镜验证细节（允许无人物出镜）",
        in_frame_assets: ["prop_demo_phone", "loc_room"],
        keyframe_spec:
          "手机主摄近距离微俯拍摄雾面演示手机平放在旧胡桃木桌上，屏幕反光里只见白纱窗，镜面无拍摄者倒影。",
        motion_spec: {
          action_delta: "画外手指轻推机身旋转半圈，展示左上角双摄模组台阶高度",
          camera_move: "画外手持缓慢贴近机身微倾",
          action_beats: 1,
          entry_state: "演示手机正面向下平放木桌",
          end_state: "背面双摄模组斜迎窗光",
          continuation_mode: "match_cut",
        },
        dialogue: [],
        voiceover: {
          text:
            language === "en"
              ? "Set it flat on wood and it barely rocks when you tap."
              : "平放木桌上单指点通知，机身几乎不跷动。",
          translation:
            language === "bilingual"
              ? "Set it flat on wood and it barely rocks when you tap."
              : null,
        },
        sfx_ambience: "指尖轻点屏幕闷响",
        music_cue: "静默",
        overlays: [],
      },
      {
        shot_id: "S03",
        duration_sec: 6,
        shot_intent: "回归人物实操演示单手握持",
        in_frame_assets: ["char_host", "prop_demo_phone", "loc_room"],
        keyframe_spec:
          "中近景，林夏坐在木桌边，右手单手持握雾面演示手机滑动页面，窗边暖光落到浅灰卫衣袖口。",
        motion_spec: {
          action_delta: "林夏右手拇指轻松够到屏幕左上角返回键并放下手机",
          camera_move: "画外手持轻幅跟手",
          action_beats: 1,
          entry_state: "单手握持手机于胸前",
          end_state: "手机轻放回木桌笔记本旁",
          continuation_mode: "audio_cut",
        },
        dialogue: [
          {
            speaker: "char_host",
            text:
              language === "en"
                ? "My thumb reaches the top corner without shifting grip."
                : "单手拿稳时，大拇指不用换姿势就能点到左上角。",
            translation:
              language === "bilingual"
                ? "My thumb reaches the top corner without shifting grip."
                : null,
            is_off_frame: false,
            mouth_visible: true,
            delivery_cues: "轻松实在",
          },
        ],
        voiceover: null,
        sfx_ambience: "手机轻放木桌声",
        music_cue: "静默",
        overlays: [],
      },
      {
        shot_id: "S04",
        duration_sec: 4,
        shot_intent: "侧面贴窗光展示按键阻尼",
        in_frame_assets: ["char_host", "prop_demo_phone", "loc_room"],
        keyframe_spec:
          "近景，林夏左手托着雾面演示手机侧边，窗光勾出电源键与音量键细节，背景散焦见木桌与陶瓷杯。",
        motion_spec: {
          action_delta: "林夏食指轻按两下侧边音量键，屏幕音量条微动",
          camera_move: "画外手持轻幅微倾",
          action_beats: 1,
          entry_state: "手机侧边迎窗光",
          end_state: "手指离键屏幕保持常亮",
          continuation_mode: "hard_cut",
        },
        dialogue: [
          {
            speaker: "char_host",
            text: language === "en" ? "Side keys click cleanly without wobble." : "侧键回弹干净，按起来不松垮。",
            translation: language === "bilingual" ? "Side keys click cleanly without wobble." : null,
            is_off_frame: false,
            mouth_visible: true,
            delivery_cues: "平静直白",
          },
        ],
        voiceover: null,
        sfx_ambience: "按键微脆咔哒声",
        music_cue: "静默",
        overlays: [],
      },
      {
        shot_id: "S05",
        duration_sec: Math.max(2, duration - 23),
        shot_intent: "自然停顿收尾留出真实生活余韵",
        in_frame_assets: ["char_host", "prop_demo_phone", "loc_room"],
        keyframe_spec:
          "中景，林夏端起桌边温水杯轻抿一口，雾面演示手机静置木桌前景。",
        motion_spec: {
          action_delta: "林夏放下水杯顺手把演示手机塞进卫衣前袋",
          camera_move: "画外手持自然定格微晃",
          action_beats: 1,
          entry_state: "林夏举杯喝水",
          end_state: "手机收入卫衣口袋",
          continuation_mode: "sound_bridge",
        },
        dialogue: [
          {
            speaker: "char_host",
            text:
              language === "en"
                ? "Try it in hand first before checking specs."
                : "挑小屏机别光看参数，拿手里掂一分钟最准。",
            translation:
              language === "bilingual"
                ? "Try it in hand first before checking specs."
                : null,
            is_off_frame: false,
            mouth_visible: true,
            delivery_cues: "平实自然",
          },
        ],
        voiceover: null,
        sfx_ambience: "陶瓷杯轻碰桌面与衣料摩擦声",
        music_cue: "静默",
        overlays: [],
      },
    ],
  };
  return stampPhases(spec);
}

export async function runSelftest() {
  const cases = [];
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "turbo-studio-selftest-"));

  async function testCase(name, fn) {
    try {
      await fn();
      cases.push({ name, ok: true });
    } catch (err) {
      cases.push({
        name,
        ok: false,
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  }

  try {
    // === 0. Clean Baselines ===
    await testCase("BASELINE:clean_from_scratch_passes", async () => {
      const r = await validateSpec(makeBaseScratchSpec());
      assert(r.ok && r.hardErrors.length === 0 && r.reviewRequired.length === 0 && r.stalePhases.length === 0,
        `Expected clean from_scratch pass, got ${JSON.stringify(r)}`);
    });

    await testCase("BASELINE:clean_from_script_passes", async () => {
      const r = await validateSpec(makeBaseFromScriptSpec());
      assert(r.ok && r.hardErrors.length === 0 && r.reviewRequired.length === 0,
        `Expected clean from_script pass, got ${JSON.stringify(r)}`);
    });

    await testCase("BASELINE:clean_example_template_passes", async () => {
      const r = await validateSpec(makeBaseExampleSpec());
      assert(r.ok && r.hardErrors.length === 0 && r.reviewRequired.length === 0,
        `Expected clean _example spec pass, got ${JSON.stringify(r)}`);
    });

    // === A. ALL L1 HARD Rules ===
    await testCase("L1:SCHEMA:unknown_key_entry_mode_and_ref_authority_array", async () => {
      const s1 = makeBaseScratchSpec();
      s1.unexpected_extra = 123;
      const r1 = await validateSpec(s1);
      assert(hasRule(r1.hardErrors, "SCHEMA", "unexpected_extra"), "unknown top-level key must trigger SCHEMA");

      const s2 = makeBaseScratchSpec();
      s2.locked_source = { format: "text", baseline_hash: "0".repeat(64), rows: [{ row_id: "R01", text: "a" }] };
      const r2 = await validateSpec(s2);
      assert(hasRule(r2.hardErrors, "SCHEMA", "locked_source"), "from_scratch with locked_source must trigger SCHEMA");

      const s3 = makeBaseScratchSpec();
      s3.asset_bible.characters[0].reference_authority.face = ["a.png", "b.png"];
      const r3 = await validateSpec(s3);
      assert(hasRule(r3.hardErrors, "SCHEMA", "reference_authority.face"), "array reference_authority must trigger SCHEMA");

      const s4 = makeBaseFromScriptSpec();
      delete s4.visual_spine;
      const r4 = await validateSpec(s4);
      assert(hasRule(r4.hardErrors, "SCHEMA", "visual_spine"), "from_script missing visual_spine must trigger SCHEMA");

      const s5 = makeBaseScratchSpec();
      s5.capabilities = { max_shot_sec: 20, warn_shot_sec: 25, audio_mode: "invalid_mode", rogue_cap: true };
      const r5 = await validateSpec(s5);
      assert(hasRule(r5.hardErrors, "SCHEMA", "capabilities.rogue_cap"), "unknown capabilities key must trigger SCHEMA");
      assert(hasRule(r5.hardErrors, "SCHEMA", "capabilities.warn_shot_sec"), "warn_shot_sec > max_shot_sec must trigger SCHEMA");
      assert(hasRule(r5.hardErrors, "SCHEMA", "capabilities.audio_mode"), "invalid audio_mode must trigger SCHEMA");
    });

    await testCase("L1:INVISIBLE:value_template_data_and_unicode_tag_key", async () => {
      const s1 = makeBaseScratchSpec();
      s1.title = "柜台\u200B交钥匙";
      s1.template_data = { ["bad\u{E0020}key"]: "val\u00ADue" };
      const r1 = await validateSpec(s1);
      assert(hasRule(r1.hardErrors, "INVISIBLE", "title"), "U+200B in string value must trigger INVISIBLE");
      assert(hasRule(r1.hardErrors, "INVISIBLE", "template_data"), "U+E0020 key and U+00AD in template_data must trigger INVISIBLE");
      assert(r1.hardErrors.filter((e) => e.rule_id === "INVISIBLE").length >= 3, "expected >=3 INVISIBLE findings");
    });

    await testCase("L1:PLACEHOLDER:todo_tbd_underscore_daibu", async () => {
      for (const token of ["TODO", "TBD", "___", "待补"]) {
        const s = makeBaseScratchSpec();
        s.shots[0].shot_intent = `镜头意图 ${token}`;
        const r = await validateSpec(s);
        assert(hasRule(r.hardErrors, "PLACEHOLDER", "shots[0].shot_intent"), `placeholder "${token}" must trigger PLACEHOLDER`);
      }
    });

    await testCase("L1:ASSET_ID:duplicate_cross_group", async () => {
      const s = makeBaseScratchSpec();
      s.asset_bible.props.push({
        id: "char_tenant",
        invariants: ["冲突ID"],
        state_timeline: [],
        voice_id: null,
        reference_authority: { main: "x.png" },
      });
      const r = await validateSpec(s);
      assert(hasRule(r.hardErrors, "ASSET_ID"), "duplicate asset ID across groups must trigger ASSET_ID");
    });

    await testCase("L1:ASSET_REF:undeclared_and_duplicate", async () => {
      const s = makeBaseScratchSpec();
      s.shots[0].in_frame_assets.push("prop_ghost", "char_tenant");
      const r = await validateSpec(s);
      assert(r.hardErrors.filter((e) => e.rule_id === "ASSET_REF").length >= 2, "undeclared & duplicate in_frame_assets must trigger ASSET_REF");
    });

    await testCase("L1:SHOT_ID:duplicate_and_retired_reuse", async () => {
      const s1 = makeBaseScratchSpec();
      s1.shots[1].shot_id = "S01";
      assert(hasRule((await validateSpec(s1)).hardErrors, "SHOT_ID"), "duplicate shot_id must trigger SHOT_ID");

      const s2 = makeBaseScratchSpec();
      s2.shots[2].shot_id = "S99";
      assert(hasRule((await validateSpec(s2)).hardErrors, "SHOT_ID", "shots[2].shot_id"), "retired shot_id reuse must trigger SHOT_ID");
    });

    await testCase("L1:SPEAKER_and_LIP", async () => {
      const s1 = makeBaseScratchSpec();
      s1.shots[0].dialogue[0].speaker = "char_unknown";
      assert(hasRule((await validateSpec(s1)).hardErrors, "SPEAKER"), "undeclared speaker must trigger SPEAKER");

      const s2 = makeBaseScratchSpec();
      s2.shots[0].dialogue[0].speaker = "char_clerk"; // declared, but not in shots[0].in_frame_assets & is_off_frame: false
      assert(hasRule((await validateSpec(s2)).hardErrors, "SPEAKER"), "on-frame speaker missing from in_frame_assets must trigger SPEAKER");

      const s3 = makeBaseScratchSpec();
      s3.shots[0].dialogue[0].is_off_frame = true;
      s3.shots[0].dialogue[0].mouth_visible = true;
      assert(hasRule((await validateSpec(s3)).hardErrors, "LIP"), "is_off_frame:true + mouth_visible:true must trigger LIP");
    });

    await testCase("L1:PARENT:missing_and_dag_cycle", async () => {
      const s1 = makeBaseScratchSpec();
      s1.shots[2].parent = "S_MISSING";
      assert(hasRule((await validateSpec(s1)).hardErrors, "PARENT"), "missing parent must trigger PARENT");

      const s2 = makeBaseScratchSpec();
      s2.shots[0].parent = "S02";
      s2.shots[1].parent = "S01";
      assert(hasRule((await validateSpec(s2)).hardErrors, "PARENT"), "cyclic parent DAG must trigger PARENT");
    });

    await testCase("L1:OVERLAY_LEAK:case_whitespace_and_translation", async () => {
      const s = makeBaseScratchSpec();
      s.shots[0].overlays = [{ text: "凌晨 两点十分", x: 0.2, y: 0.2 }];
      s.shots[0].keyframe_spec += "，台面标牌写着凌晨两点十分。";
      assert(hasRule((await validateSpec(s)).hardErrors, "OVERLAY_LEAK"), "overlay text leaked into keyframe_spec must trigger OVERLAY_LEAK");

      // Anti-FP: ASCII word boundary ("AI" vs "stainless") and declared in-frame asset name without typography cue
      const sSafe = makeBaseScratchSpec();
      sSafe.shots[0].keyframe_spec = "Stainless steel handrail beside 402号黄铜钥匙 on counter.";
      sSafe.shots[0].overlays = [
        { text: "AI", x: 0.2, y: 0.2 },
        { text: "402号黄铜钥匙", x: 0.5, y: 0.8 },
      ];
      assert(!hasRule((await validateSpec(sSafe)).hardErrors, "OVERLAY_LEAK"), "asset label & substring inside English words must NOT trigger OVERLAY_LEAK");
    });

    await testCase("L1:SAFE_ZONE:invalid_margins_missing_xy_and_out_of_bounds", async () => {
      const s1 = makeBaseScratchSpec();
      s1.safe_zones = { top: 0.1, right: 0.6, bottom: 0.1, left: 0.5 };
      assert(hasRule((await validateSpec(s1)).hardErrors, "SAFE_ZONE", "safe_zones"), "left+right>=1 must trigger SAFE_ZONE");

      const s2 = makeBaseScratchSpec();
      s2.shots[0].overlays = [{ text: "缺坐标" }];
      assert(hasRule((await validateSpec(s2)).hardErrors, "SAFE_ZONE", "shots[0].overlays[0]"), "missing x/y with active safe_zones must trigger SAFE_ZONE");

      const s3 = makeBaseScratchSpec();
      s3.shots[0].overlays = [{ text: "越界字卡", x: 0.96, y: 0.5 }];
      assert(hasRule((await validateSpec(s3)).hardErrors, "SAFE_ZONE", "shots[0].overlays[0]"), "out-of-bounds x/y must trigger SAFE_ZONE");
    });

    await testCase("L1:TOTAL_and_TIMELINE", async () => {
      const s1 = makeBaseScratchSpec();
      s1.target_duration_sec = 25;
      assert(hasRule((await validateSpec(s1)).hardErrors, "TOTAL"), "duration sum mismatch must trigger TOTAL");

      const s2 = makeBaseScratchSpec();
      s2.shots[1].start_sec = 5;
      s2.shots[1].end_sec = 14;
      assert(hasRule((await validateSpec(s2)).hardErrors, "TIMELINE"), "non-contiguous start/end must trigger TIMELINE");
    });

    await testCase("L1:SHOT_CAP_decoupled_and_L2:BEATS_parameterized", async () => {
      // Unpinned neutral mode must NOT hard-block >15s shots
      const s1 = makeBaseScratchSpec();
      s1.shots[1].head_handle_sec = 4;
      s1.shots[1].tail_handle_sec = 3; // 9 + 4 + 3 = 16s
      assert(!hasRule((await validateSpec(s1)).hardErrors, "SHOT_CAP"), "unpinned neutral spec must not enforce legacy 15s hard cap");

      // Explicit capabilities.max_shot_sec enforces L1 SHOT_CAP deterministically
      s1.capabilities = { max_shot_sec: 15 };
      assert(hasRule((await validateSpec(s1)).hardErrors, "SHOT_CAP"), "duration+handles > configured max_shot_sec must trigger SHOT_CAP");

      // Higher configured max_shot_sec passes while warn_shot_sec emits LONG_SHOT advisory
      s1.capabilities = { max_shot_sec: 30, warn_shot_sec: 14 };
      const rWarn = await validateSpec(s1);
      assert(!hasRule(rWarn.hardErrors, "SHOT_CAP") && hasRule(rWarn.advisories, "LONG_SHOT"),
        "warn_shot_sec must emit non-blocking LONG_SHOT advisory");

      // BEATS is L2 Review-and-Ack and respects both director ack and min_beat_sec
      const s2 = makeBaseScratchSpec();
      s2.shots[0].motion_spec.action_beats = 3; // floor(4/2) = 2
      const rBeats = await validateSpec(s2);
      assert(!rBeats.ok && hasRule(rBeats.reviewRequired, "BEATS", "shots[0].motion_spec.action_beats"),
        "action_beats > floor(duration/min_beat_sec) must trigger L2 BEATS");

      const s2Ack = structuredClone(s2);
      s2Ack.acks = [{ rule_id: "BEATS", target: "shot:S01", reason: "高速动作连击卡点设计" }];
      assert((await validateSpec(s2Ack)).ok, "explicit ack on shot:S01 must resolve L2 BEATS");

      const s2Fast = structuredClone(s2);
      s2Fast.capabilities = { min_beat_sec: 1.2 }; // floor(4/1.2) = 3
      assert((await validateSpec(s2Fast)).ok, "capabilities.min_beat_sec=1.2 must permit 3 beats in 4s");
    });

    await testCase("L1:VO_TIME_TRANSLATION_SPEECH_and_PACE_downgrade", async () => {
      const s1 = makeBaseScratchSpec();
      s1.shots[0].voiceover = { text: "短旁白", start_sec: 1, end_sec: 5 }; // shot 0 is [0, 4]
      assert(hasRule((await validateSpec(s1)).hardErrors, "VO_TIME"), "VO window outside shot interval must trigger VO_TIME");

      const s2 = makeBaseScratchSpec();
      s2.language = "bilingual";
      s2.shots[0].dialogue[0].translation = null;
      assert(hasRule((await validateSpec(s2)).hardErrors, "TRANSLATION"), "missing bilingual translation must trigger TRANSLATION");

      const s3 = makeBaseScratchSpec();
      s3.shots[0].voiceover = {
        text: "这是一段故意写得特别特别长远远超过四秒钟朗读上限的中文旁白测试句子必须触发语速硬阻断检查。",
      };
      assert(hasRule((await validateSpec(s3)).hardErrors, "SPEECH", "shots[0].voiceover"), "from_scratch VO overrun must trigger SPEECH");

      const s4 = makeBaseFromScriptSpec();
      const longCopy = "这段锁定旁白在两秒窗口里显然太长太密了但绝不能硬阻断逼迫模型擅自删改原作者定稿只能给温和节奏建议。";
      s4.locked_source.rows[0].text = longCopy;
      s4.locked_source.baseline_hash = lockHash(s4.locked_source);
      s4.shots[0].duration_sec = 2;
      s4.shots[1].duration_sec = 9;
      s4.shots[0].voiceover.text = longCopy;
      s4.shots[1].voiceover = null;
      const r4 = await validateSpec(s4);
      assert(!hasRule(r4.hardErrors, "SPEECH"), "from_script locked VO overrun must NOT trigger SPEECH hard error");
      assert(hasRule(r4.advisories, "PACE", "shots[0].voiceover"), "from_script locked VO overrun must downgrade to PACE advisory");
      assert(r4.ok, `PACE advisory alone must keep ok:true, got ${JSON.stringify(r4.hardErrors)}`);
    });

    await testCase("L1:ACK:wildcard_generic_duplicate_unmatched_and_valid_resolution", async () => {
      const s = makeBaseScratchSpec();
      s.shots[0].keyframe_spec += "，追求电影级质感"; // triggers L2 BOOSTER on shots[0].keyframe_spec

      // Unacked blocks
      const rUnacked = await validateSpec(s);
      assert(!rUnacked.ok && hasRule(rUnacked.reviewRequired, "BOOSTER"), "unacked L2 must block");

      // Wildcard & generic bans
      for (const badAck of [
        { rule_id: "*", target: "shots[0].keyframe_spec", reason: "bypass" },
        { rule_id: "BOOSTER", target: "*", reason: "bypass" },
        { rule_id: "all", target: "shots[0].keyframe_spec", reason: "bypass" },
        { rule_id: "BOOSTER", target: "全部", reason: "bypass" },
        { rule_id: "BOOSTER", target: "shots[0].keyframe_spec", reason: "忽略" },
      ]) {
        const sb = structuredClone(s);
        sb.acks = [badAck];
        const rb = await validateSpec(sb);
        assert(hasRule(rb.hardErrors, "ACK"), `banned ack ${JSON.stringify(badAck)} must trigger ACK hardError`);
      }

      // Unmatched ack
      const sUnmatched = structuredClone(s);
      sUnmatched.acks = [{ rule_id: "DOOR", target: "shots[0].keyframe_spec", reason: "wrong rule" }];
      assert(hasRule((await validateSpec(sUnmatched)).hardErrors, "ACK"), "unmatched ack must trigger ACK");

      // Duplicate ack
      const sDup = structuredClone(s);
      sDup.acks = [
        { rule_id: "BOOSTER", target: "shots[0].keyframe_spec", reason: "ok 1" },
        { rule_id: "BOOSTER", target: "shots[0].keyframe_spec", reason: "ok 2" },
      ];
      assert(hasRule((await validateSpec(sDup)).hardErrors, "ACK"), "duplicate ack must trigger ACK");

      // Valid exact ack resolves to pass
      const sValid = structuredClone(s);
      sValid.acks = [{ rule_id: "BOOSTER", target: "shots[0].keyframe_spec", reason: "客户指名保留该参考词" }];
      const rValid = await validateSpec(sValid);
      assert(rValid.ok && rValid.reviewRequired.length === 0 && rValid.acknowledged.length === 1,
        `valid exact ack must pass, got ${JSON.stringify(rValid)}`);
    });

    await testCase("L1:TEMPLATE_FIELD:missing_required_field", async () => {
      const s = makeBaseExampleSpec();
      s.template_data.practical_lighting_and_lived_in_details = null;
      const r = await validateSpec(s);
      assert(hasRule(r.hardErrors, "TEMPLATE_FIELD", "template_data.practical_lighting_and_lived_in_details"),
        "null required template_data field must trigger TEMPLATE_FIELD");
    });

    // === B. from_script Verbatim Lock, Multi-Shot Stitching, Real Timecodes & refreshLock ===
    await testCase("LOCK:BASELINE_and_refreshLock", async () => {
      const s = makeBaseFromScriptSpec();
      s.locked_source.rows[0].text += "加一字";
      assert(hasRule((await validateSpec(s)).hardErrors, "BASELINE"), "tampered locked row without hash refresh must trigger BASELINE");

      const refreshed = refreshLock(s, "用户确认在首行末尾补字");
      assert(refreshed.locked_source.baseline_hash === lockHash(refreshed.locked_source), "refreshLock must recompute baseline_hash");
      assert(refreshed.decision_log.some((d) => d.phase === "lock" && d.decision === "refresh-lock"), "refreshLock must log decision");
    });

    await testCase("LOCK:ROW_MAP:missing_silent_row_and_out_of_order", async () => {
      const s1 = makeBaseFromScriptSpec();
      s1.shots[2].source_row_ids = ["R03"]; // skips silent row R02
      assert(hasRule((await validateSpec(s1)).hardErrors, "ROW_MAP"), "skipping silent row R02 must trigger ROW_MAP");

      const s2 = makeBaseFromScriptSpec();
      s2.shots[0].source_row_ids = ["R03"];
      assert(hasRule((await validateSpec(s2)).hardErrors, "ROW_MAP"), "out-of-order first row must trigger ROW_MAP");
    });

    await testCase("LOCK:VERBATIM:one_char_tamper_on_stitched_row", async () => {
      const s = makeBaseFromScriptSpec();
      // R01 is stitched across S01 + S02; alter 1 character in S02
      s.shots[1].voiceover.text = "左手根本腾不开去拧普通背包搭扣。"; // 传统 -> 普通
      assert(hasRule((await validateSpec(s)).hardErrors, "VERBATIM", "shots[0..1].voiceover"),
        "1-char edit in stitched multi-shot VO must trigger VERBATIM");

      // Compound stage cues & mixed brackets must strip cleanly without VERBATIM false blocks
      const sCue = makeBaseFromScriptSpec();
      sCue.locked_source.rows[2].text = "（停顿，压低声音）这枚侧滑磁扣只靠拇指一推就弹开，(轻笑）咖啡液面连一滴都不晃出来。";
      sCue.locked_source.baseline_hash = lockHash(sCue.locked_source);
      assert((await validateSpec(sCue)).ok, "compound stage cues and mixed brackets must strip cleanly");

      // Silent row bleed via overlapping source_row_ids must be blocked by VERBATIM
      const sBleed = makeBaseFromScriptSpec();
      sBleed.shots[1].source_row_ids = ["R01", "R02"];
      sBleed.shots[2].source_row_ids = ["R02"];
      sBleed.shots[2].voiceover = { text: "左手根本腾不开去拧传统背包搭扣。", source_row_ids: ["R02"] };
      sBleed.shots[1].voiceover = null;
      assert(hasRule((await validateSpec(sBleed)).hardErrors, "VERBATIM"), "speaking narration on silent row R02 must trigger VERBATIM");
    });

    await testCase("LOCK:SOURCE_TIME:srt_windows_silence_gap_and_row_duration", async () => {
      const s = makeBaseFromScriptSpec();
      s.locked_source.format = "srt";
      s.locked_source.rows[0].start_sec = 0;
      s.locked_source.rows[0].end_sec = 10;
      s.locked_source.rows[1].start_sec = 11; // 1s silence gap
      s.locked_source.rows[1].end_sec = 14;
      s.locked_source.rows[2].start_sec = 14;
      s.locked_source.rows[2].end_sec = 21;
      s.locked_source.baseline_hash = lockHash(s.locked_source);
      // Shot windows: S01[0..6]+S02[6..11] covers [0..11] >= [0..10], S03[11..14] covers [11..14], S04[14..22] covers [14..21]
      const rOk = await validateSpec(s);
      assert(rOk.ok, `Valid SRT timecode coverage with silence gap should pass, got ${JSON.stringify(rOk.hardErrors)}`);

      // Break coverage: shrink S01+S02 to 9s (< row 0 end_sec 10s)
      const sBad = structuredClone(s);
      sBad.shots[0].duration_sec = 4;
      sBad.shots[3].duration_sec = 10;
      assert(hasRule((await validateSpec(sBad)).hardErrors, "SOURCE_TIME"), "uncovered SRT time window must trigger SOURCE_TIME");

      // Row duration_sec mismatch (without start_sec/end_sec)
      const sDur = makeBaseFromScriptSpec();
      sDur.locked_source.rows[2].duration_sec = 5; // S04 is 8s
      sDur.locked_source.baseline_hash = lockHash(sDur.locked_source);
      assert(hasRule((await validateSpec(sDur)).advisories, "SOURCE_TIME"), "reference mismatch must be advisory");
      sDur.locked_source.duration_policy = "strict";
      assert(hasRule((await validateSpec(sDur)).hardErrors, "SOURCE_TIME"), "row duration_sec mismatch must trigger SOURCE_TIME");
    });

    await testCase("LOCK:VO_slop_exemption_and_check_locked_copy_opt_in", async () => {
      const s = makeBaseFromScriptSpec();
      const slopCopy = "这不仅赋能通勤，而且不是包扣而是革新。";
      s.locked_source.rows[2].text = slopCopy;
      s.locked_source.baseline_hash = lockHash(s.locked_source);
      s.shots[3].voiceover.text = slopCopy;

      const rExempt = await validateSpec(s);
      assert(!hasRule(rExempt.reviewRequired, "BUZZWORD") && !hasRule(rExempt.reviewRequired, "REVERSAL"),
        "from_script locked VO must be exempt from L2 slop by default");

      s.locked_source.check_locked_copy = true;
      const rChecked = await validateSpec(s);
      assert(hasRule(rChecked.reviewRequired, "BUZZWORD", "shots[3].voiceover.text") &&
        hasRule(rChecked.reviewRequired, "REVERSAL", "shots[3].voiceover.text"),
        "check_locked_copy:true must enable L2 slop scan on locked VO");
    });

    await testCase("LOCK:dirty table, edit boundaries and combined PACE", async () => {
      const { locked_source, warnings } = ingestContent("中文口播,画面参考,预计时长,备注\n甲,雪,3-5s,待定\n乙,雨,约5秒,", { format: "csv" });
      assert(locked_source.rows[0].duration_sec === 4 && locked_source.rows[1].duration_sec === 5 &&
        locked_source.rows[0].visual_note === "雪" && warnings.join().includes("备注"), "reference columns");
      let located = false;
      try { ingestContent("a\nb\u200B"); } catch (e) { located = /line 2, column 2/.test(e.message); }
      assert(located, "invisible location");
      const s = makeBaseFromScriptSpec();
      s.language = "bilingual";
      const row = s.locked_source.rows[0];
      row.translation = "A part, in the rain.";
      row.duration_sec = 11.5;
      s.locked_source.baseline_hash = lockHash(s.locked_source);
      s.shots[0].voiceover.translation = "A part.";
      s.shots[1].voiceover.translation = "in the rain.";
      s.shots[3].voiceover.translation = "Open.";
      s.shots[3].dialogue.push({ speaker: "char_commuter", text: "小心下车", translation: "Watch your step on the platform.",
        is_off_frame: true, mouth_visible: false, delivery_cues: "远处" });
      const r = await validateSpec(s);
      assert(r.ok && hasRule(r.advisories, "PACE", "shots[3]"), "locked voice and short line");
      s.shots[0].voiceover.translation = "Apart.";
      assert(hasRule((await validateSpec(s)).hardErrors, "VERBATIM"), "merged words");
      row.translation = "Apart, in the rain.";
      assert(hasRule((await validateSpec(s)).hardErrors, "BASELINE"), "translation tamper");
    });

    // === C. ALL L2 Review-and-Ack Rules + Anti-FP ===
    await testCase("L2:NEGATIVE_and_ghost_subtitle_hygiene_exemption", async () => {
      const s1 = makeBaseScratchSpec();
      s1.shots[0].motion_spec.camera_move = "固定机位，不要推拉";
      assert(hasRule((await validateSpec(s1)).reviewRequired, "NEGATIVE", "shots[0].motion_spec.camera_move"), "ZH negative visual must trigger NEGATIVE");

      const s2 = makeBaseScratchSpec();
      s2.shots[0].motion_spec.camera_move = "Static camera with no zoom";
      assert(hasRule((await validateSpec(s2)).reviewRequired, "NEGATIVE"), "EN negative visual must trigger NEGATIVE");

      // Anti-ghost-subtitle & unbranded prop hygiene locks must NOT trigger NEGATIVE
      const sClean = makeBaseScratchSpec();
      sClean.shots[0].keyframe_spec += " 画面无字幕、无水印、无花字，哑光黑外壳无外露标志。";
      sClean.shots[1].keyframe_spec += " Clean frame with no subtitles, no on-screen text, no watermarks, matte tray without logos.";
      const rClean = await validateSpec(sClean);
      assert(!hasRule(rClean.reviewRequired, "NEGATIVE") && !hasRule(rClean.reviewRequired, "IN_SCENE_TEXT"),
        `anti-ghost-subtitle and unbranded locks must not trigger NEGATIVE/IN_SCENE_TEXT: ${JSON.stringify(rClean.reviewRequired)}`);
    });

    await testCase("L2:INTERNAL_CUT_IN_SCENE_TEXT_MULTI_SPEAKER_LIP_and_STAGING", async () => {
      // 1. INTERNAL_CUT catches embedded cut directives & multi-segment timelines, exempts optical "切过/斜切"
      const sOptical = makeBaseScratchSpec();
      sOptical.shots[0].keyframe_spec = "冷蓝晨光斜切进玻璃前台，侧面切过暖白台灯光斑。";
      assert(!hasRule((await validateSpec(sOptical)).reviewRequired, "INTERNAL_CUT"), "optical geometry slice verbs must NOT trigger INTERNAL_CUT");

      const sCutZh = makeBaseScratchSpec();
      sCutZh.shots[0].motion_spec.action_delta = "林舟放下钥匙，随后镜头切到门外雨夜全景。";
      assert(hasRule((await validateSpec(sCutZh)).reviewRequired, "INTERNAL_CUT"), "ZH embedded editorial cut must trigger INTERNAL_CUT");

      const sCutEn = makeBaseScratchSpec();
      sCutEn.shots[0].motion_spec.action_delta = "0-2s tenant drops key; 2-4s hard cut to close-up on clerk.";
      assert(hasRule((await validateSpec(sCutEn)).reviewRequired, "INTERNAL_CUT"), "EN embedded cut / multi-segment timeline must trigger INTERNAL_CUT");

      // 2. IN_SCENE_TEXT catches post-graphics, QR codes & unanchored quoted slogans even when overlays: []
      const sText1 = makeBaseScratchSpec();
      sText1.shots[1].overlays = [];
      sText1.shots[1].keyframe_spec += " 画面底部打上金色大字字幕。";
      assert(hasRule((await validateSpec(sText1)).reviewRequired, "IN_SCENE_TEXT"), "post-graphic directive in visual field must trigger IN_SCENE_TEXT");

      const sText2 = makeBaseScratchSpec();
      sText2.shots[1].overlays = [];
      sText2.shots[1].keyframe_spec += " 柜台立牌写着“欢迎光临全城品质公寓”并印有二维码。";
      assert(hasRule((await validateSpec(sText2)).reviewRequired, "IN_SCENE_TEXT"), "unanchored quoted slogan / QR code must trigger IN_SCENE_TEXT");

      const sTextSafe = makeBaseScratchSpec();
      sTextSafe.shots[1].overlays = [];
      sTextSafe.shots[1].keyframe_spec += " 红牌刻着“402”，画面下方留出清晰负空间落字幕。";
      assert(!hasRule((await validateSpec(sTextSafe)).reviewRequired, "IN_SCENE_TEXT"),
        "short numeric asset code & negative-space reservation must NOT trigger IN_SCENE_TEXT");

      // 3. MULTI_SPEAKER_LIP catches >=2 visible-mouth speakers without disjoint turn windows or with overlapping windows
      const sLip = makeBaseScratchSpec();
      sLip.shots[0].in_frame_assets.push("char_clerk");
      sLip.shots[0].staging = "柜台外侧画左站着林舟，内侧画右坐着前台。";
      sLip.shots[0].dialogue.push({
        speaker: "char_clerk",
        text: "收到。",
        is_off_frame: false,
        mouth_visible: true,
        delivery_cues: "简短",
      });
      assert(hasRule((await validateSpec(sLip)).reviewRequired, "MULTI_SPEAKER_LIP", "shot:S01/dialogue"),
        "two visible-mouth speakers without turn windows must trigger MULTI_SPEAKER_LIP");

      // Disjoint timestamps resolve MULTI_SPEAKER_LIP
      sLip.shots[0].dialogue[0].start_sec = 0.2;
      sLip.shots[0].dialogue[0].end_sec = 2.2;
      sLip.shots[0].dialogue[1].start_sec = 2.4;
      sLip.shots[0].dialogue[1].end_sec = 3.6;
      assert(!hasRule((await validateSpec(sLip)).reviewRequired, "MULTI_SPEAKER_LIP"),
        "disjoint turn windows must resolve MULTI_SPEAKER_LIP");

      // Overlapping timestamps re-trigger MULTI_SPEAKER_LIP
      sLip.shots[0].dialogue[1].start_sec = 1.8;
      assert(hasRule((await validateSpec(sLip)).reviewRequired, "MULTI_SPEAKER_LIP"),
        "overlapping dialogue windows must trigger MULTI_SPEAKER_LIP");

      // 4. MULTI_SUBJECT_STAGING catches >=2 in-frame characters missing spatial blocking
      const sStage = makeBaseScratchSpec();
      sStage.shots[0].in_frame_assets = ["char_tenant", "char_clerk", "loc_desk"];
      sStage.shots[0].staging = null;
      sStage.shots[0].keyframe_spec = "中景，林舟与前台在公寓大厅办理退租手续。";
      assert(hasRule((await validateSpec(sStage)).reviewRequired, "MULTI_SUBJECT_STAGING"),
        "multi-character shot without staging or spatial placement must trigger MULTI_SUBJECT_STAGING");
      sStage.shots[0].staging = "林舟立于画左玻璃台外，前台坐于画右台内。";
      assert(!hasRule((await validateSpec(sStage)).reviewRequired, "MULTI_SUBJECT_STAGING"),
        "explicit staging must resolve MULTI_SUBJECT_STAGING");

      // 5. AV_LOAD & NATIVE_AUDIO_MIX advisories under audio_mode: "native"
      const sNative = makeBaseScratchSpec();
      sNative.capabilities = { audio_mode: "native" };
      sNative.shots[1].motion_spec.action_beats = 3;
      const rNative = await validateSpec(sNative);
      assert(hasRule(rNative.advisories, "AV_LOAD", "shots[1]") && hasRule(rNative.advisories, "NATIVE_AUDIO_MIX", "shots[1].music_cue"),
        "audio_mode:native must emit AV_LOAD and NATIVE_AUDIO_MIX advisories when concurrent load / BGM is present");
    });

    await testCase("L2:META_and_physical_frame_compound_anti_fp", async () => {
      const sSafe = makeBaseScratchSpec();
      sSafe.shots[0].keyframe_spec = "Wooden door frame and steel window frame stand in frame beside eyeglass frame.";
      assert(!hasRule((await validateSpec(sSafe)).reviewRequired, "META"), "physical frame compounds must NOT trigger META");

      const sBad1 = makeBaseScratchSpec();
      sBad1.shots[0].keyframe_spec += "，保持三分法构图";
      assert(hasRule((await validateSpec(sBad1)).reviewRequired, "META"), "ZH 构图 must trigger META");

      const sBad2 = makeBaseScratchSpec();
      sBad2.shots[0].keyframe_spec = "Tight frame around the brass key on the counter.";
      assert(hasRule((await validateSpec(sBad2)).reviewRequired, "META"), "bare EN frame must trigger META");
    });

    await testCase("L2:DOOR", async () => {
      const sSafe = makeBaseScratchSpec();
      sSafe.shots[2].motion_spec.action_delta = "林舟走过闸机刷门禁卡后迈出一步停在门口";
      assert(!hasRule((await validateSpec(sSafe)).reviewRequired, "DOOR"), "non-doorway compound terms must NOT trigger DOOR");

      const s1 = makeBaseScratchSpec();
      s1.shots[2].motion_spec.action_delta = "林舟大步穿过玻璃门离开大厅";
      assert(hasRule((await validateSpec(s1)).reviewRequired, "DOOR"), "ZH doorway traversal must trigger DOOR");

      const s2 = makeBaseScratchSpec();
      s2.shots[2].motion_spec.action_delta = "Tenant walks through the heavy wooden doorway";
      assert(hasRule((await validateSpec(s2)).reviewRequired, "DOOR"), "EN doorway traversal must trigger DOOR");
    });

    await testCase("L2:HANDOFF_and_non_handoff_anti_fp", async () => {
      const sSafe = makeBaseScratchSpec();
      sSafe.shots[0].motion_spec.action_delta = "Both hands move to steady the ceramic mug on the wooden counter.";
      assert(!hasRule((await validateSpec(sSafe)).reviewRequired, "HANDOFF"), "both hands move to must NOT trigger HANDOFF");

      const sBad1 = makeBaseScratchSpec();
      sBad1.shots[0].motion_spec.action_delta = "林舟直接把钥匙递给前台";
      assert(hasRule((await validateSpec(sBad1)).reviewRequired, "HANDOFF"), "ZH handoff must trigger HANDOFF");

      const sBad2 = makeBaseScratchSpec();
      sBad2.shots[0].motion_spec.action_delta = "Tenant passes the brass key to the clerk.";
      assert(hasRule((await validateSpec(sBad2)).reviewRequired, "HANDOFF"), "EN verb+determiner handoff must trigger HANDOFF");
    });

    await testCase("L2:OFFSCREEN_PSEUDO_ACTION_and_BOOSTER", async () => {
      const s1 = makeBaseScratchSpec();
      s1.shots[0].keyframe_spec += "，门后传来敲打声";
      assert(hasRule((await validateSpec(s1)).reviewRequired, "OFFSCREEN"), "ZH offscreen behind door must trigger OFFSCREEN");

      const s1e = makeBaseScratchSpec();
      s1e.shots[0].staging = "Footsteps echo behind a closed door.";
      assert(hasRule((await validateSpec(s1e)).reviewRequired, "OFFSCREEN"), "EN behind a closed door must trigger OFFSCREEN");

      const s2 = makeBaseScratchSpec();
      s2.shots[0].motion_spec.action_delta = "前台看都没看林舟一眼";
      assert(hasRule((await validateSpec(s2)).reviewRequired, "PSEUDO_ACTION"), "ZH pseudo-action must trigger PSEUDO_ACTION");

      const s2e = makeBaseScratchSpec();
      s2e.shots[0].motion_spec.action_delta = "She never looks up from the ledger.";
      assert(hasRule((await validateSpec(s2e)).reviewRequired, "PSEUDO_ACTION"), "EN pseudo-action must trigger PSEUDO_ACTION");

      const s3 = makeBaseScratchSpec();
      s3.shots[0].keyframe_spec += "，ultra-detailed 8K masterpiece";
      assert(hasRule((await validateSpec(s3)).reviewRequired, "BOOSTER"), "booster keywords must trigger BOOSTER");
    });

    await testCase("L2:MONOTONY_and_full_film_motif_exemption", async () => {
      const s = makeBaseScratchSpec();
      s.target_duration_sec = 18;
      s.shots.forEach((sh, idx) => {
        sh.duration_sec = 6;
        sh.start_sec = idx * 6;
        sh.end_sec = (idx + 1) * 6;
      });
      assert(hasRule((await validateSpec(s)).reviewRequired, "MONOTONY", "shots"), "uniform shot durations (CV=0) must trigger MONOTONY");

      s.shots.forEach((sh) => {
        sh.motif = "motif: 钟摆节拍";
      });
      assert(!hasRule((await validateSpec(s)).reviewRequired, "MONOTONY"), "all-shot motif must exempt MONOTONY");
    });

    await testCase("L2:TRANSITION_and_motif_exemption", async () => {
      const s = makeBaseScratchSpec();
      s.shots.forEach((sh) => {
        sh.motion_spec.continuation_mode = "hard_cut";
      });
      const r = await validateSpec(s);
      const transHits = r.reviewRequired.filter((f) => f.rule_id === "TRANSITION");
      assert(transHits.length === 1 && transHits[0].target === "shot:S03/motion_spec.continuation_mode",
        `3 consecutive identical transitions must fire once at shots[2], got ${JSON.stringify(transHits)}`);

      s.shots.forEach((sh) => {
        sh.motif = "motif: 阶梯切镜";
      });
      assert(!hasRule((await validateSpec(s)).reviewRequired, "TRANSITION"), "motif on streak must exempt TRANSITION");
    });

    await testCase("L2:DRY_DIALOGUE", async () => {
      const s = makeBaseScratchSpec();
      s.shots[1].motion_spec.action_beats = 0;
      s.shots[1].dialogue = Array.from({ length: 7 }, (_, i) => ({
        speaker: "char_clerk",
        text: `好${i + 1}`,
        is_off_frame: false,
        mouth_visible: true,
        delivery_cues: "平",
      }));
      assert(hasRule((await validateSpec(s)).reviewRequired, "DRY_DIALOGUE", "shots[1].dialogue"),
        ">6 dialogue lines with 0 action_beats must trigger DRY_DIALOGUE");
    });

    await testCase("L2:ABSTRACT_RUN", async () => {
      const s = makeBaseScratchSpec();
      for (let i = 0; i < 3; i++) {
        s.shots[i].shot_intent = "表达未来愿景与品牌美学";
        s.shots[i].keyframe_spec = "柔和纯色光晕流动，传递卓越理念与无限可能";
        s.shots[i].motion_spec.action_delta = "光晕缓慢漂浮呈现时代精神";
        s.shots[i].dialogue = [];
        s.shots[i].overlays = [];
      }
      assert(hasRule((await validateSpec(s)).reviewRequired, "ABSTRACT_RUN", "shots[2]"),
        "3 consecutive ungrounded abstract shots must trigger ABSTRACT_RUN");
    });

    await testCase("L2:REVERSAL_BUZZWORD_anti_blacklist_and_HEDGING", async () => {
      // Anti-blacklist technical terms must NOT trigger BUZZWORD
      const sTech = makeBaseScratchSpec();
      sTech.shots[1].dialogue[0].text = "闭环控制、伺服闭环与气动机械抓手采用 seamless stainless tube 与 seamless steel pipe。";
      assert(!hasRule((await validateSpec(sTech)).reviewRequired, "BUZZWORD"), "tech anti-blacklist terms must NOT trigger BUZZWORD");

      // REVERSAL + BUZZWORD + HEDGING (>=2)
      const sSlop = makeBaseScratchSpec();
      sSlop.shots[0].dialogue[0].text = "换言之，不是钥匙而是赋能。";
      sSlop.shots[1].dialogue[0].text = "某种程度上这是 game-changing 的体验。";
      const rSlop = await validateSpec(sSlop);
      assert(hasRule(rSlop.reviewRequired, "REVERSAL", "shots[0].dialogue[0].text"), "REVERSAL must trigger");
      assert(hasRule(rSlop.reviewRequired, "BUZZWORD", "shots[0].dialogue[0].text"), "ZH BUZZWORD must trigger");
      assert(hasRule(rSlop.reviewRequired, "BUZZWORD", "shots[1].dialogue[0].text"), "EN BUZZWORD must trigger");
      assert(hasRule(rSlop.reviewRequired, "HEDGING", "project"), "cumulative >=2 HEDGING must trigger on project");
    });

    await testCase("L2:stable ack, short contrast, physical evidence and motion", async () => {
      const s = makeBaseScratchSpec();
      const sh = s.shots[0];
      sh.keyframe_spec = "木质画框挂在门外，他走出门后站在门外。";
      sh.duration_sec = 1;
      sh.motion_spec.action_beats = 1;
      const safe = await validateSpec(s);
      assert(!hasRule(safe.hardErrors, "BEATS") && !hasRule(safe.reviewRequired, "META") &&
        !hasRule(safe.reviewRequired, "DOOR"), "fast cut, physical frame, outside position");
      sh.keyframe_spec = "先拿起箱子再走向楼梯，三分法构图";
      sh.staging = "对称构图";
      sh.motion_spec.action_delta = "拆下滑轮，搬到楼上，装回滑轮，拧紧螺母。";
      sh.motion_spec.action_beats = 2;
      s.hook_variants = [{ id: "H", label: "短", opening_visual: "近景", opening_line: "这是肯定念不完的备选句子", target_hook_sec: 1 }];
      const dirty = await validateSpec(s);
      assert(hasRule(dirty.reviewRequired, "BEATS") && hasRule(dirty.advisories, "HOOK_PACE") &&
        hasRule(dirty.reviewRequired, "KEYFRAME_MOTION") && hasRule(dirty.reviewRequired, "ACTION_LOAD"), "motion and hook");
      s.acks = [{ rule_id: "META", target: "shot:S01", reason: "保留摄影教学里的术语" }];
      s.shots.reverse();
      const moved = await validateSpec(s);
      assert(moved.acknowledged[0]?.paths.length === 2 && !hasRule(moved.hardErrors, "ACK"), "grouped stable ack");
      s.shots.forEach((shot, i) => {
        shot.duration_sec = [3, 5, 6][i];
        shot.shot_intent = shot.keyframe_spec = shot.motion_spec.action_delta = "3大生态赋能未来";
        shot.dialogue = []; shot.overlays = []; shot.voiceover = null;
      });
      const abstract = await validateSpec(s);
      assert(hasRule(abstract.reviewRequired, "ABSTRACT_RUN") && !hasRule(abstract.reviewRequired, "MONOTONY"), "numbers vs evidence");
      s.shots[1].keyframe_spec = "一盏纸灯挂在屋檐下。";
      assert(!hasRule((await validateSpec(s)).reviewRequired, "ABSTRACT_RUN"), "observable anchor");
      const ex = makeBaseExampleSpec();
      const prop = ex.asset_bible.props.find(p => p.id === ex.template_data.product_continuity_anchors.asset_id);
      prop.name = "稳定器与环形灯";
      ex.shots.find(x => x.in_frame_assets.includes(prop.id)).keyframe_spec = "稳定器与环形灯平放在地毯上。";
      const product = await validateSpec(ex);
      assert(!hasRule(product.reviewRequired, "EX_RIG") && !hasRule(product.reviewRequired, "EX_LIGHTING"), "visible hero gear");
    });

    await testCase("Workflow: draft, packet isolation and receipt", async () => {
      const locked = ingestContent("口播定稿,英文口播,画面参考\n出发,Go,渡口", { format: "csv" }).locked_source;
      const customDraft = createDraft({ duration: 30, shotSec: 15 });
      assert(customDraft.shots.length === 2 && customDraft.shots[0].duration_sec === 15, "custom --shot-sec draft");
      for (const draft of [createDraft(), customDraft, createDraft({ locked })]) {
        const r = await validateSpec(draft);
        assert(hasRule(r.hardErrors, "PLACEHOLDER") && !hasRule(r.hardErrors, "SCHEMA") &&
          !hasRule(r.hardErrors, "VERBATIM"), "draft must be a blocked schema-shaped starting point");
      }
      const s = makeBaseScratchSpec();
      s.shots[0].qa_watch = "PRIVATE";
      const p = criticPacket(s, "请拍一段退租戏。");
      assert(!JSON.stringify(p).includes("PRIVATE") && !p.spec.acks && !p.rubric.includes("from_script"), "blind isolation");
      const receipt = [
        "Read:", "- packet_id: " + p.packet_id, "- 静音看画：租客放下钥匙。",
        "- 五句外行复述：他来办理退租。", "- 识别到的赛道/母线与主杠杆：剧情与手续反差。",
        "Flat:", "1. [S01 / keyframe_spec] 开场空镜拖长了动作。", "- 替换改法 A（同预算 drop-in）：从指尖贴住钥匙起幅。",
        "- 复核办法：静音确认首秒可见钥匙。", "Protected:", "- [S02 / 柜台] 保留磨损边角。",
        "Deferred:", "- [S03 / 环境音] 后续核对室内回声。",
      ].join("\n");
      assert(checkCritic(p, receipt).ok && !checkCritic(p, receipt.replace("S01", "S99")).ok &&
        !checkCritic(p, receipt.replace("复核办法", "评分")).ok, "receipt shape");
    });

    // === D. All Ingest Formats & .xlsx/ZIP Rejection ===
    await testCase("INGEST:all_5_formats_BOM_CRLF_and_xlsx_rejection", async () => {
      // 1. Plain text with BOM + CRLF -> never persists fake duration
      const txt = ingestContent("\uFEFF第一句旁白。\r\n\r\n第二句旁白。", { format: "text" });
      assert(txt.locked_source.rows.length === 2, "text ingest row count");
      assert(txt.locked_source.rows[0].duration_sec === undefined && txt.locked_source.rows[0].start_sec === undefined,
        "untimed text must not persist estimated duration");

      // 2. SRT with real timecodes & silence gap
      const srt = ingestContent("1\r\n00:00:00,000 --> 00:00:03,500\r\n开场白\r\n\r\n2\r\n00:00:05,000 --> 00:00:08,250\r\n静默之后\r\n", { format: "srt" });
      assert(srt.locked_source.rows.length === 2 && srt.locked_source.rows[0].end_sec === 3.5 && srt.locked_source.rows[1].start_sec === 5,
        "SRT timecodes and silence gap must parse accurately");

      // 3. RFC-4180 CSV with BOM, quoted comma, escaped quotes, silent row
      const csvRaw = '\uFEFF行号,旁白,画面备注,时长\r\nR01,"你好，""朋友"",请看",近景手部,4\r\nR02,,纯机械咔嗒声,2\r\n';
      const csv = ingestContent(csvRaw, { format: "csv" });
      assert(csv.locked_source.rows.length === 2 && csv.locked_source.rows[0].text === '你好，"朋友",请看' && csv.locked_source.rows[1].text === "",
        "RFC-4180 CSV quotes and silent row must parse accurately");

      // 4. Markdown table with escaped pipe
      const mdRaw = "| 序号 | 口播 | 画面 | 时长 |\n| --- | --- | --- | --- |\n| R01 | A \\| B 测试 | 特写 | 5s |\n";
      const md = ingestContent(mdRaw, { format: "md-table" });
      assert(md.locked_source.rows.length === 1 && md.locked_source.rows[0].text === "A | B 测试" && md.locked_source.rows[0].duration_sec === 5,
        "md-table escaped pipe and duration must parse accurately");

      // 5. rows-json
      const rj = ingestContent(JSON.stringify([{ row_id: "R01", text: "预提取行", duration_sec: 4 }]), { format: "rows-json" });
      assert(rj.locked_source.rows.length === 1 && rj.locked_source.baseline_hash.length === 64, "rows-json must ingest with baseline_hash");

      // 6. .xlsx extension & ZIP magic-byte rejection
      const xlsxPath = path.join(tmpDir, "sheet.xlsx");
      fs.writeFileSync(xlsxPath, Buffer.from("not even zip"));
      let xlsxRejected = false;
      try {
        ingestFile(xlsxPath);
      } catch (err) {
        xlsxRejected = err instanceof IngestError && err.code === "UNSUPPORTED_EXCEL";
      }
      assert(xlsxRejected, ".xlsx file must be rejected with UNSUPPORTED_EXCEL");

      const disguisedZip = path.join(tmpDir, "disguised.csv");
      fs.writeFileSync(disguisedZip, Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]));
      let zipRejected = false;
      try {
        ingestFile(disguisedZip);
      } catch (err) {
        zipRejected = err instanceof IngestError && err.code === "UNSUPPORTED_EXCEL";
      }
      assert(zipRejected, "ZIP/OOXML magic-byte file must be rejected with UNSUPPORTED_EXCEL");
    });

    // === E. Merkle Phase Staleness & Render Drift --check ===
    await testCase("PHASE:merkle_stale_cascade_on_upstream_edit", async () => {
      const s = makeBaseScratchSpec();
      s.tone_anchor = "改为冷峻纪实";
      const d1 = detectStalePhases(s);
      assert(d1.stalePhases.join(",") === "concept,assets,shots", `upstream edit must stale all phases, got ${d1.stalePhases}`);

      const restampedConcept = stampPhases(s, ["concept"]);
      const d2 = detectStalePhases(restampedConcept);
      assert(d2.phaseStatus.concept === "fresh" && d2.phaseStatus.assets === "stale" && d2.phaseStatus.shots === "stale",
        "re-stamping concept alone must keep downstream assets/shots stale");
    });

    await testCase("RENDER:6_views_honest_footer_and_strict_no_trim_drift_check", async () => {
      const s = makeBaseScratchSpec();
      const { report, templateSection } = await validateForRender(s);
      const md = renderSpecMarkdown(s, report, templateSection);
      assert(!md.includes("\r"), "rendered spec.md must be LF-only");
      for (const heading of [
        "## 1. 项目定调与节奏总览",
        "## 2. 资产圣经与单主参照",
        "## 3. 逐镜 AV 分镜表",
        "## 4. 旁白与对白顺读稿",
        "## 5. 图文与字幕叠加清单",
        "## 6. 校验状态与 Ack 审计",
        "## 本脚本未检查的内容 / What this script did NOT check",
      ]) {
        assert(md.includes(heading), `rendered markdown missing heading: ${heading}`);
      }

      // Exact match and CRLF-folded match pass
      assert(checkRenderDrift(md, md).inSync === true, "identical markdown must be inSync");
      assert(checkRenderDrift(md.replace(/\n/g, "\r\n"), md).inSync === true, "CRLF-only difference must fold to inSync");

      // Trailing newline/space drift MUST fail (no silent trim!)
      assert(checkRenderDrift(`${md} `, md).inSync === false, "trailing space must trigger drift (no silent trim)");
      assert(checkRenderDrift(md.replace("柜台交钥匙测试片", "改动标题"), md).inSync === false, "content edit must trigger drift");
    });

    // === F. Template Isolation, Security & ALL _example.mjs Hooks ===
    await testCase("TEMPLATE:explicit_dual_path_inspect_no_compile_and_isolation_guards", async () => {
      // inspect on _example succeeds without compile
      const info = await inspectTemplate("_example");
      assert(info.meta.id === "_example" && info.hasRenderSection === true, "inspect _example failed");

      // Bare .mjs filename and remote URL rejected
      for (const badRef of ["_example.mjs", "https://example.com/tpl.mjs", "file:///tmp/tpl.mjs"]) {
        let rejected = false;
        try {
          await inspectTemplate(badRef);
        } catch (err) {
          rejected = err instanceof TemplateError && err.code === "INVALID_TEMPLATE_REF";
        }
        assert(rejected, `ref "${badRef}" must be rejected with INVALID_TEMPLATE_REF`);
      }

      // Inspect must NEVER execute compile()
      const inspectTrapPath = path.join(tmpDir, "inspect-trap.mjs");
      fs.writeFileSync(
        inspectTrapPath,
        `export const meta = { id: "trap", name: "Trap", version: "1.0.0", description: "d" };
export const paramsSchema = {};
export function compile() { throw new Error("COMPILE_MUST_NOT_RUN_DURING_INSPECT"); }
export function validate() { return { hardErrors: [], reviewRequired: [], advisories: [] }; }
`,
        "utf8",
      );
      const trapInfo = await inspectTemplate(inspectTrapPath);
      assert(trapInfo.meta.id === "trap", "inspect must succeed without invoking compile");

      // Async compile, unknown compiled key, and cycle rejection
      const asyncPath = path.join(tmpDir, "bad-async.mjs");
      fs.writeFileSync(
        asyncPath,
        `export const meta = { id: "bad", name: "Bad", version: "1.0.0", description: "d" };
export const paramsSchema = {};
export async function compile() { return {}; }
export function validate() { return { hardErrors: [], reviewRequired: [], advisories: [] }; }
`,
        "utf8",
      );
      let asyncErr = false;
      try {
        await loadTemplate(asyncPath);
      } catch (err) {
        asyncErr = err instanceof TemplateError && err.code === "TEMPLATE_ASYNC_FORBIDDEN";
      }
      assert(asyncErr, "async compile export must be rejected with TEMPLATE_ASYNC_FORBIDDEN");

      const cyclePath = path.join(tmpDir, "bad-cycle.mjs");
      fs.writeFileSync(
        cyclePath,
        `export const meta = { id: "cyc", name: "Cyc", version: "1.0.0", description: "d" };
export const paramsSchema = {};
export function compile() { const a = {}; a.self = a; return { data: a }; }
export function validate() { return { hardErrors: [], reviewRequired: [], advisories: [] }; }
`,
        "utf8",
      );
      const loadedCyc = await loadTemplate(cyclePath);
      let cycErr = false;
      try {
        compileTemplate(loadedCyc, {});
      } catch (err) {
        cycErr = err instanceof TemplateError && err.code === "TEMPLATE_CYCLE";
      }
      assert(cycErr, "circular compiled object must be rejected with TEMPLATE_CYCLE");

      const unknownKeyPath = path.join(tmpDir, "bad-unknown.mjs");
      fs.writeFileSync(
        unknownKeyPath,
        `export const meta = { id: "unk", name: "Unk", version: "1.0.0", description: "d" };
export const paramsSchema = {};
export function compile() { return { rogue_key: 1 }; }
export function validate() { return { hardErrors: [], reviewRequired: [], advisories: [] }; }
`,
        "utf8",
      );
      const loadedUnk = await loadTemplate(unknownKeyPath);
      let unkErr = false;
      try {
        compileTemplate(loadedUnk, {});
      } catch (err) {
        unkErr = err instanceof TemplateError && err.code === "TEMPLATE_UNKNOWN_KEY";
      }
      assert(unkErr, "unknown compiled top-level key must be rejected with TEMPLATE_UNKNOWN_KEY");
    });

    await testCase("EX:compile_math_platforms_and_bilingual_separate_budget", async () => {
      const loaded = await loadTemplate("_example");
      const cDouyin = compileTemplate(loaded, { duration: 30, platform: "douyin", language: "zh" }).compiled;
      assert(cDouyin.budget.hook_window_sec[1] === 3, "30s hook window must be [0,3]");
      assert(cDouyin.budget.target_shots[0] === 5 && cDouyin.budget.target_shots[1] === 10, "30s target_shots [5,10]");
      assert(cDouyin.thresholds.max_shot_sec === 10 && cDouyin.thresholds.zh_cps === 4 && cDouyin.thresholds.en_wpm === 130, "thresholds check");
      assert(cDouyin.budget.speech_budget.zh_max_chars === 96, "30s * 0.8 * 4 = 96 zh chars");
      assert(cDouyin.thresholds.safe_zones.bottom === 0.22 && cDouyin.thresholds.safe_zones.right === 0.18, "douyin safe_zones");

      const cXhs = compileTemplate(loaded, { duration: 900, platform: "xiaohongshu", language: "zh" }).compiled;
      assert(cXhs.budget.hook_window_sec[1] === 3 && cXhs.budget.target_shots[0] === 129 && cXhs.budget.target_shots[1] === 300, "900s upper bound");
      assert(cXhs.thresholds.safe_zones.top === 0.12 && cXhs.thresholds.safe_zones.right === 0.14 && cXhs.thresholds.safe_zones.bottom === 0.2, "xiaohongshu safe_zones");

      const cReels = compileTemplate(loaded, { duration: 15, platform: "reels", language: "en" }).compiled;
      assert(cReels.budget.hook_window_sec[1] === 1.5, "15s hook window must be [0,1.5]");
      assert(cReels.budget.speech_budget.en_max_words === 26, "15s * 0.8 / 60 * 130 = 26 en words");
      assert(cReels.thresholds.safe_zones.bottom === 0.25 && cReels.thresholds.safe_zones.top === 0.14, "reels safe_zones");

      const cBi = compileTemplate(loaded, { duration: 60, platform: "shorts", language: "bilingual" }).compiled;
      assert(cBi.budget.speech_budget.zh_max_chars === 192 && cBi.budget.speech_budget.en_max_words === 104,
        "bilingual budget must list zh and en separately without summing");
      assert(cBi.thresholds.safe_zones.right === 0.2 && cBi.thresholds.safe_zones.bottom === 0.24, "shorts safe_zones");
    });

    await testCase("EX:EX_PARAMS_EX_ASPECT_and_EX_SAFE_ZONES", async () => {
      const s1 = makeBaseExampleSpec();
      s1.target_duration_sec = 45;
      assert(hasRule((await validateSpec(s1)).hardErrors, "EX_PARAMS"), "duration mismatch must trigger EX_PARAMS");

      const s1b = makeBaseExampleSpec();
      s1b.language = "en";
      assert(hasRule((await validateSpec(s1b)).hardErrors, "EX_PARAMS"), "language mismatch must trigger EX_PARAMS");

      const s2 = makeBaseExampleSpec();
      s2.aspect_ratio = "16:9";
      assert(hasRule((await validateSpec(s2)).hardErrors, "EX_ASPECT"), "non-9:16 must trigger EX_ASPECT");

      const s3 = makeBaseExampleSpec();
      s3.safe_zones = { top: 0.05, right: 0.18, bottom: 0.22, left: 0.06 };
      assert(hasRule((await validateSpec(s3)).hardErrors, "EX_SAFE_ZONES"), "relaxed safe_zones must trigger EX_SAFE_ZONES");

      // Prove template thresholds override core defaults (max_shot_sec=10 overrides unpinned null, zh_cps=4 < 4.5)
      const sCap = makeBaseExampleSpec();
      sCap.shots[1].duration_sec = 11; // > template 10s
      sCap.shots[4].duration_sec = 5;
      assert(hasRule((await validateSpec(sCap)).hardErrors, "SHOT_CAP"), "template max_shot_sec=10 must enforce SHOT_CAP");

      const sRate = makeBaseExampleSpec();
      sRate.shots[0].dialogue[0].text = "一二三四五六七八九十一二三四五六七"; // 17 Han chars: 17/4.5=3.78s (core pass) vs 17/4=4.25s (template fail)
      assert(hasRule((await validateSpec(sRate)).hardErrors, "SPEECH"), "template zh_cps=4 must override core 4.5 cps");
    });

    await testCase("EX:EX_SPEAKER_EX_PRODUCT_EX_CAMERA_and_EX_PRACTICAL", async () => {
      const s1 = makeBaseExampleSpec();
      s1.template_data.speaker_invariants.invariants = ["不一致特征"];
      assert(hasRule((await validateSpec(s1)).hardErrors, "EX_SPEAKER"), "drifted speaker_invariants must trigger EX_SPEAKER");

      const s2 = makeBaseExampleSpec();
      s2.template_data.product_continuity_anchors.invariants = ["不一致产品特征"];
      assert(hasRule((await validateSpec(s2)).hardErrors, "EX_PRODUCT"), "drifted product_continuity_anchors must trigger EX_PRODUCT");

      const s3 = makeBaseExampleSpec();
      s3.template_data.camera_lock_3rd_person_handheld = false;
      assert(hasRule((await validateSpec(s3)).hardErrors, "EX_CAMERA"), "false camera_lock must trigger EX_CAMERA");

      const s4 = makeBaseExampleSpec();
      s4.template_data.practical_lighting_and_lived_in_details = "太短了";
      assert(hasRule((await validateSpec(s4)).hardErrors, "EX_PRACTICAL"), "too-short practical details must trigger EX_PRACTICAL");
    });

    await testCase("EX:EX_SOLO_and_EX_OVERLAY", async () => {
      const s1 = makeBaseExampleSpec();
      s1.asset_bible.characters.push({
        id: "char_guest",
        invariants: ["路人甲"],
        state_timeline: [],
        voice_id: null,
        reference_authority: { face: "ref_guest.png" },
      });
      s1.shots[0].in_frame_assets.push("char_guest");
      assert(hasRule((await validateSpec(s1)).hardErrors, "EX_SOLO", "in_frame_assets"), "second character in frame must trigger EX_SOLO");

      const s1b = makeBaseExampleSpec();
      s1b.asset_bible.characters.push({
        id: "char_guest",
        invariants: ["路人甲"],
        state_timeline: [],
        voice_id: "voice_guest",
        reference_authority: { face: "ref_guest.png" },
      });
      s1b.shots[1].dialogue.push({
        speaker: "char_guest",
        text: "画外插话",
        is_off_frame: true,
        mouth_visible: false,
        delivery_cues: "自然",
      });
      assert(hasRule((await validateSpec(s1b)).hardErrors, "EX_SOLO", "dialogue[0].speaker"), "second speaker in dialogue must trigger EX_SOLO");

      const s2 = makeBaseExampleSpec();
      s2.shots[0].overlays.push({ text: "越界标签", x: 0.9, y: 0.5 });
      assert(hasRule((await validateSpec(s2)).hardErrors, "EX_OVERLAY"), "overlay outside douyin safe zone must trigger EX_OVERLAY");
    });

    await testCase("EX:EX_SELFIE_and_EX_OPERATOR_with_negative_lock_stripping", async () => {
      // Negative locks must NOT self-trigger
      const sLock = makeBaseExampleSpec();
      sLock.shots[0].keyframe_spec = "non-selfie, off-camera handheld smartphone shot; speaker does not hold the filming phone; operator stays off-camera and glass has no reflection of the operator.";
      sLock.shots[1].keyframe_spec = "玻璃窗中不见拍摄者倒影，不锈钢表面不见拍摄者倒影，窗玻璃不见拍摄者倒影，玻璃中不见拍摄者倒影，桌面玻璃杯反光中绝不映出拍摄者举着手机的倒影，非自拍，双手不拿拍摄手机，拿着演示手机展示厚度。";
      const rLock = await validateSpec(sLock);
      assert(!hasRule(rLock.hardErrors, "EX_SELFIE") && !hasRule(rLock.hardErrors, "EX_OPERATOR"),
        `compliant negative locks must not self-trigger, got ${JSON.stringify(rLock.hardErrors)}`);

      const s1 = makeBaseExampleSpec();
      s1.shots[0].keyframe_spec = "出镜人单手举着拍摄手机自拍讲解产品功能";
      assert(hasRule((await validateSpec(s1)).hardErrors, "EX_SELFIE"), "ZH selfie violation must trigger EX_SELFIE");

      const s2 = makeBaseExampleSpec();
      s2.shots[0].keyframe_spec = "Front-facing selfie angle as the host holds the filming phone";
      assert(hasRule((await validateSpec(s2)).hardErrors, "EX_SELFIE"), "EN selfie violation must trigger EX_SELFIE");

      const s3 = makeBaseExampleSpec();
      s3.shots[1].keyframe_spec = "玻璃窗中映出拍摄者举着手机的倒影";
      assert(hasRule((await validateSpec(s3)).hardErrors, "EX_OPERATOR"), "ZH operator reflection must trigger EX_OPERATOR");

      const s3b = makeBaseExampleSpec();
      s3b.shots[1].keyframe_spec = "不锈钢表面反射出拍摄者倒影入镜";
      assert(hasRule((await validateSpec(s3b)).hardErrors, "EX_OPERATOR"), "ZH stainless reflection must trigger EX_OPERATOR");

      const s4 = makeBaseExampleSpec();
      s4.shots[1].keyframe_spec = "Camera operator steps into frame on the left edge";
      assert(hasRule((await validateSpec(s4)).hardErrors, "EX_OPERATOR"), "EN operator in frame must trigger EX_OPERATOR");
    });

    await testCase("EX:EX_RIG_EX_LIGHTING_and_EX_ANNOUNCER_with_locked_vo_exempt", async () => {
      const sRig = makeBaseExampleSpec();
      sRig.shots[0].motion_spec.camera_move = "电动滑轨配合稳定器匀速推进";
      assert(hasRule((await validateSpec(sRig)).reviewRequired, "EX_RIG"), "rig movement must trigger EX_RIG");

      const sLight = makeBaseExampleSpec();
      sLight.template_data.practical_lighting_and_lived_in_details = "客厅采用商业三点布光和八角柔光箱打造无影棚质感";
      assert(hasRule((await validateSpec(sLight)).reviewRequired, "EX_LIGHTING", "practical_lighting_and_lived_in_details"),
        "commercial lighting in practical details must trigger EX_LIGHTING");

      const sLightShot = makeBaseExampleSpec();
      sLightShot.shots[0].keyframe_spec = "Studio softbox three-point lighting illuminates the desk.";
      assert(hasRule((await validateSpec(sLightShot)).reviewRequired, "EX_LIGHTING", "shots[0].keyframe_spec"),
        "commercial lighting in shot visual must trigger EX_LIGHTING");

      const sAnn = makeBaseExampleSpec();
      sAnn.shots[0].dialogue[0].text = "家人们谁懂啊，今天给大家隆重介绍一款闭眼冲神器！";
      assert(hasRule((await validateSpec(sAnn)).reviewRequired, "EX_ANNOUNCER"), "announcer dialogue must trigger EX_ANNOUNCER");

      // from_script locked VO exemption for EX_ANNOUNCER
      const sLocked = makeBaseExampleSpec();
      sLocked.entry_mode = "from_script";
      delete sLocked.hero_moment;
      sLocked.visual_spine = "单人窗边连续演示雾面机身";
      const annLine = "大家好，今天给大家隆重介绍一款彻底解决痛点的手机。";
      sLocked.locked_source = {
        format: "text",
        source_file: "vo.txt",
        baseline_hash: "",
        check_locked_copy: false,
        rows: [
          { row_id: "R01", text: annLine },
          { row_id: "R02", text: "" },
        ],
      };
      sLocked.locked_source.baseline_hash = lockHash(sLocked.locked_source);
      sLocked.shots[0].source_row_ids = ["R01"];
      sLocked.shots[0].dialogue = [];
      sLocked.shots[0].voiceover = { text: annLine, source_row_ids: ["R01"] };
      sLocked.shots[1].source_row_ids = ["R02"];
      sLocked.shots[1].voiceover = null;
      sLocked.shots[2].source_row_ids = ["R02"];
      sLocked.shots[3].source_row_ids = ["R02"];
      sLocked.shots[4].source_row_ids = ["R02"];
      const rExempt = await validateSpec(sLocked);
      assert(!hasRule(rExempt.reviewRequired, "EX_ANNOUNCER"), "from_script locked VO must exempt EX_ANNOUNCER");

      sLocked.locked_source.check_locked_copy = true;
      const rOptIn = await validateSpec(sLocked);
      assert(hasRule(rOptIn.reviewRequired, "EX_ANNOUNCER", "shots[0].voiceover.text"),
        "check_locked_copy:true must trigger EX_ANNOUNCER on locked VO");
    });

    await testCase("EX:renderSection_localization_zh_en_bilingual", async () => {
      for (const [lang, expectedHeading] of [
        ["zh", "## 原生手机实拍机位、光学与去合成感执行规范"],
        ["en", "## Authentic Handheld Smartphone Camera, Optics & Anti-Synthetic Execution Spec"],
        ["bilingual", "## 原生手机实拍机位、光学与去合成感执行规范 / Authentic Handheld Smartphone Camera, Optics & Anti-Synthetic Execution Spec"],
      ]) {
        const s = makeBaseExampleSpec({ language: lang, platform: lang === "en" ? "reels" : "douyin" });
        const { report, templateSection } = await validateForRender(s);
        assert(report.ok, `clean ${lang} _example spec should pass, got ${JSON.stringify(report.hardErrors.concat(report.reviewRequired))}`);
        const md = renderSpecMarkdown(s, report, templateSection);
        const secPos = md.indexOf(expectedHeading);
        const footerPos = md.indexOf("## 本脚本未检查的内容");
        assert(secPos > 0 && secPos < footerPos, `${lang} template section must render before honest footer`);
      }
    });
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Ignore temp cleanup errors
    }
  }

  const passed = cases.filter((c) => c.ok).length;
  const failed = cases.length - passed;
  return {
    ok: failed === 0,
    passed,
    failed,
    total: cases.length,
    cases,
  };
}
