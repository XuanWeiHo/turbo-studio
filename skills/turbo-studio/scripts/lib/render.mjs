export function escapeMdCell(value) {
  if (value === null || value === undefined) return "—";
  const str = String(value);
  if (str.trim() === "") return "—";
  return str
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\\/g, "\\\\")
    .replace(/\|/g, "\\|")
    .replace(/\n/g, "<br>");
}

function escapeInline(value) {
  if (value === null || value === undefined) return "—";
  return String(value).replace(/\r\n/g, "\n").replace(/\r/g, "\n").replace(/\n+/g, " ").trim() || "—";
}

function fmtSec(sec) {
  if (typeof sec !== "number" || !Number.isFinite(sec)) return "0.0s";
  const s = Math.round(sec * 100) / 100;
  return `${Number.isInteger(s) ? `${s}.0` : s}s`;
}

function fmtTimecode(sec) {
  if (typeof sec !== "number" || !Number.isFinite(sec)) return "00:00.0";
  const totalTenths = Math.round(sec * 10);
  const mins = Math.floor(totalTenths / 600);
  const remTenths = totalTenths % 600;
  const secs = Math.floor(remTenths / 10);
  const tenths = remTenths % 10;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${tenths}`;
}

function fmtPct(n) {
  if (typeof n !== "number" || !Number.isFinite(n)) return "0%";
  const pct = Math.round(n * 1000) / 10;
  return `${pct}%`;
}

function renderAssetGroup(heading, items) {
  const lines = [`### ${heading}`, ""];
  if (!Array.isArray(items) || items.length === 0) {
    lines.push("（无）", "");
    return lines;
  }
  lines.push(
    "| ID | 名称 | 不变量 (Invariants) | 状态时间线 (State Timeline) | 声线 (Voice ID) | 单主参照权 (Reference Authority) |",
    "| --- | --- | --- | --- | --- | --- |",
  );
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const invText = Array.isArray(item.invariants) && item.invariants.length > 0
      ? item.invariants.map((x) => `• ${x}`).join("\n")
      : "—";
    const tlText = Array.isArray(item.state_timeline) && item.state_timeline.length > 0
      ? item.state_timeline.map((e) => `${e?.at ?? "?"}: ${e?.state ?? "?"}`).join("\n")
      : "（全程稳定）";
    const refEntries = item.reference_authority && typeof item.reference_authority === "object"
      ? Object.entries(item.reference_authority).map(([k, v]) => `${k} → ${v}`)
      : [];
    const refText = refEntries.length > 0 ? refEntries.join("\n") : "（待绑定）";

    lines.push(
      `| ${escapeMdCell(item.id)} | ${escapeMdCell(item.name ?? "—")} | ${escapeMdCell(invText)} | ${escapeMdCell(tlText)} | ${escapeMdCell(item.voice_id ?? "—")} | ${escapeMdCell(refText)} |`,
    );
  }
  lines.push("");
  return lines;
}

export function renderSpecMarkdown(spec, report, templateSection = null) {
  const safeSpec = spec && typeof spec === "object" ? spec : {};
  const safeReport = report && typeof report === "object" ? report : {
    ok: false,
    status: "blocked",
    hardErrors: [],
    reviewRequired: [],
    acknowledged: [],
    advisories: [],
    counts: { hardErrors: 0, reviewRequired: 0, acknowledged: 0, advisories: 0 },
    stalePhases: [],
    phaseStatus: { concept: "unstamped", assets: "unstamped", shots: "unstamped" },
    metrics: {},
    template: null,
  };
  const metrics = safeReport.metrics ?? {};
  const shots = Array.isArray(safeSpec.shots) ? safeSpec.shots : [];
  const effectiveSafeZones = metrics.safe_zones ?? safeSpec.safe_zones ?? null;

  // Precompute locked source visual_note map for from_script traceability
  const lockedVisualNoteById = new Map();
  if (safeSpec.entry_mode === "from_script" && Array.isArray(safeSpec.locked_source?.rows)) {
    for (const row of safeSpec.locked_source.rows) {
      if (typeof row?.row_id === "string" && typeof row?.visual_note === "string" && row.visual_note.trim() !== "") {
        lockedVisualNoteById.set(row.row_id, row.visual_note.trim());
      }
    }
  }

  // Precompute shot cumulative intervals
  const shotIntervals = [];
  let cursor = 0;
  for (const shot of shots) {
    const dur = typeof shot?.duration_sec === "number" && Number.isFinite(shot.duration_sec) ? shot.duration_sec : 0;
    shotIntervals.push({ start: cursor, end: cursor + dur, dur });
    cursor += dur;
  }

  const lines = [];
  lines.push(`# ${escapeInline(safeSpec.title ?? "Untitled Spec")} — 制作规格书 (Production Spec)`, "");

  // === View 1: 项目定调与节奏总览 ===
  lines.push("## 1. 项目定调与节奏总览", "");
  lines.push("| 项目维度 | 设定值 |", "| --- | --- |");
  lines.push(`| Schema 版本 | ${escapeMdCell(safeSpec.schema_version ?? "—")} |`);
  lines.push(`| 创作入口 (entry_mode) | ${escapeMdCell(safeSpec.entry_mode ?? "—")} |`);
  lines.push(`| 赛道视角 (mode) | ${escapeMdCell(safeSpec.mode ?? "—")} |`);
  lines.push(`| 项目语种 (language) | ${escapeMdCell(safeSpec.language ?? "—")} |`);
  lines.push(`| 画幅比例 (aspect_ratio) | ${escapeMdCell(safeSpec.aspect_ratio ?? "—")} |`);
  lines.push(`| 编辑权限 (edit_permission) | ${escapeMdCell(safeSpec.edit_permission ?? "—")} |`);
  lines.push(`| 定调锚点 (tone_anchor) | ${escapeMdCell(safeSpec.tone_anchor ?? "—")} |`);
  lines.push(`| 否决俗套 (rejected_stock_solution) | ${escapeMdCell(safeSpec.rejected_stock_solution ?? "—")} |`);
  if (safeSpec.hero_moment) {
    lines.push(`| 记忆锤画面 (hero_moment) | ${escapeMdCell(safeSpec.hero_moment)} |`);
  }
  if (safeSpec.visual_spine) {
    lines.push(`| 视觉母线 (visual_spine) | ${escapeMdCell(safeSpec.visual_spine)} |`);
  }
  if (safeSpec.active_template && typeof safeSpec.active_template === "object") {
    const tplLabel = safeReport.template?.meta
      ? `${safeSpec.active_template.ref} (${safeReport.template.meta.name} v${safeReport.template.meta.version})`
      : String(safeSpec.active_template.ref ?? "—");
    const paramsStr = safeReport.template?.params
      ? Object.entries(safeReport.template.params).map(([k, v]) => `${k}=${v}`).join(", ")
      : JSON.stringify(safeSpec.active_template.params ?? {});
    lines.push(`| 激活模板 (active_template) | ${escapeMdCell(`${tplLabel}\n参数: ${paramsStr}`)} |`);
  } else {
    lines.push("| 激活模板 (active_template) | 无（纯中性底线运行） |");
  }
  const cap = safeSpec.capabilities && typeof safeSpec.capabilities === "object" && !Array.isArray(safeSpec.capabilities)
    ? safeSpec.capabilities
    : null;
  const effMaxShot = typeof metrics.max_shot_sec === "number" && Number.isFinite(metrics.max_shot_sec) ? metrics.max_shot_sec : null;
  const effWarnShot = typeof metrics.warn_shot_sec === "number" && Number.isFinite(metrics.warn_shot_sec) ? metrics.warn_shot_sec : null;
  const effMinBeat = typeof metrics.min_beat_sec === "number" && Number.isFinite(metrics.min_beat_sec) ? metrics.min_beat_sec : null;
  const capParts = [];
  if (cap && typeof cap.max_shot_sec === "number") capParts.push(`单镜上限: ${fmtSec(effMaxShot ?? cap.max_shot_sec)}`);
  if (effWarnShot !== null) capParts.push(`重抽预警: ${fmtSec(effWarnShot)}`);
  if ((cap && typeof cap.min_beat_sec === "number") || (effMinBeat !== null && effMinBeat !== 2)) {
    capParts.push(`最小拍长: ${fmtSec(effMinBeat ?? cap.min_beat_sec)}`);
  }
  if (cap && typeof cap.zh_cps === "number") capParts.push(`中文语速: ${metrics.zh_cps ?? cap.zh_cps} 字/秒`);
  if (cap && typeof cap.en_wpm === "number") capParts.push(`英文语速: ${metrics.en_wpm ?? cap.en_wpm} 词/分`);
  if (capParts.length > 0) {
    lines.push(`| 管线能力配置 (capabilities) | ${escapeMdCell(capParts.join("｜"))} |`);
  }
  if (safeSpec.entry_mode === "from_script" && safeSpec.locked_source) {
    const ls = safeSpec.locked_source;
    const rowCount = Array.isArray(ls.rows) ? ls.rows.length : 0;
    const hashPrefix = typeof ls.baseline_hash === "string" ? ls.baseline_hash.slice(0, 12) : "—";
    lines.push(
      `| 锁稿来源 (locked_source) | ${escapeMdCell(`格式: ${ls.format ?? "—"}｜行数: ${rowCount}｜基线: ${hashPrefix}…｜审查锁稿文案: ${ls.check_locked_copy ? "开启" : "豁免"}`)} |`,
    );
  }
  lines.push("");

  lines.push("### 节奏与语速指标", "");
  lines.push("| 目标时长 | 实算总时长 | 镜数 | 单镜上限 | 估算旁白时长 | 估算对白时长 | 估算口播总时长 | 语速基准 | 镜长变异系数 CV |");
  lines.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- |");
  const cvDisplay = typeof metrics.duration_cv === "number" ? metrics.duration_cv.toFixed(4) : "N/A (<3镜)";
  const maxShotDisplay =
    typeof metrics.max_shot_sec === "number" && Number.isFinite(metrics.max_shot_sec)
      ? fmtSec(metrics.max_shot_sec)
      : "未设限";
  lines.push(
    `| ${fmtSec(metrics.target_duration_sec ?? safeSpec.target_duration_sec)} | ${fmtSec(metrics.total_duration_sec)} | ${metrics.shot_count ?? shots.length} | ${maxShotDisplay} | ${fmtSec(metrics.total_vo_sec ?? 0)} | ${fmtSec(metrics.total_dialogue_sec ?? 0)} | ${fmtSec(metrics.total_spoken_sec ?? 0)} | 中文 ${metrics.zh_cps ?? 4.5} 字/秒 · 英文 ${metrics.en_wpm ?? 140} 词/分 | ${cvDisplay} |`,
  );
  lines.push("");

  if (Array.isArray(safeSpec.hook_variants) && safeSpec.hook_variants.length > 0) {
    lines.push("### 备选开场变体 (Hook Variants)", "");
    lines.push("| ID | 标签 | 目标时长 | 开场画面 | 开场台词 / 旁白 | 译文 |");
    lines.push("| --- | --- | --- | --- | --- | --- |");
    for (const hv of safeSpec.hook_variants) {
      if (!hv || typeof hv !== "object") continue;
      lines.push(
        `| ${escapeMdCell(hv.id)} | ${escapeMdCell(hv.label)} | ${hv.target_hook_sec !== undefined ? fmtSec(hv.target_hook_sec) : "—"} | ${escapeMdCell(hv.opening_visual)} | ${escapeMdCell(hv.opening_line || "（静音画面钩子）")} | ${escapeMdCell(hv.translation ?? "—")} |`,
      );
    }
    lines.push("");
  }

  // === View 2: 资产圣经与单主参照 ===
  lines.push("## 2. 资产圣经与单主参照", "");
  const bible = safeSpec.asset_bible && typeof safeSpec.asset_bible === "object" ? safeSpec.asset_bible : {};
  lines.push(...renderAssetGroup("角色 (Characters)", bible.characters));
  lines.push(...renderAssetGroup("场景 (Locations)", bible.locations));
  lines.push(...renderAssetGroup("道具 (Props)", bible.props));

  // === View 3: 逐镜 AV 分镜表 ===
  lines.push("## 3. 逐镜 AV 分镜表", "");
  lines.push(
    "| 镜号 / 区间 / 意图 / 来源 / 母题 | 静态起幅 / 画内资产 / 父帧 / 调度 | 运镜与动作增量 | 入镜 → 出镜与余量 | 声轨（旁白 / 对白 / 音效 / 音乐） | 后期图文叠加 |",
    "| --- | --- | --- | --- | --- | --- |",
  );
  for (let i = 0; i < shots.length; i++) {
    const shot = shots[i];
    if (!shot || typeof shot !== "object") continue;
    const iv = shotIntervals[i];

    const col1Parts = [
      `**${shot.shot_id ?? `S${i + 1}`}** (${fmtTimecode(iv.start)}–${fmtTimecode(iv.end)}, ${fmtSec(iv.dur)})`,
      `意图: ${shot.shot_intent ?? "—"}`,
    ];
    if (Array.isArray(shot.source_row_ids) && shot.source_row_ids.length > 0) {
      col1Parts.push(`原表行号: ${shot.source_row_ids.join(", ")}`);
      const rowNotes = shot.source_row_ids
        .filter((rid) => lockedVisualNoteById.has(rid))
        .map((rid) =>
          shot.source_row_ids.length > 1
            ? `[${rid}] ${lockedVisualNoteById.get(rid)}`
            : lockedVisualNoteById.get(rid),
        );
      if (rowNotes.length > 0) {
        col1Parts.push(`原表备注: ${rowNotes.join(" / ")}`);
      }
    }
    if (shot.motif) col1Parts.push(`母题: ${shot.motif}`);
    if (shot.source_provenance) col1Parts.push(`出处: ${shot.source_provenance}`);

    const col2Parts = [
      `起幅: ${shot.keyframe_spec ?? "—"}`,
      `画内资产: ${Array.isArray(shot.in_frame_assets) && shot.in_frame_assets.length > 0 ? shot.in_frame_assets.join(", ") : "（无）"}`,
    ];
    if (shot.parent) col2Parts.push(`父帧: ${shot.parent}`);
    if (shot.staging) col2Parts.push(`调度: ${shot.staging}`);
    if (shot.qa_watch) col2Parts.push(`质检注记: ${shot.qa_watch}`);

    const ms = shot.motion_spec && typeof shot.motion_spec === "object" ? shot.motion_spec : {};
    const col3Parts = [
      `运镜: ${ms.camera_move ?? "—"}`,
      `动作增量: ${ms.action_delta ?? "—"}`,
      `动作拍数: ${ms.action_beats ?? 0} beats`,
    ];

    const headH = typeof shot.head_handle_sec === "number" ? shot.head_handle_sec : 0;
    const tailH = typeof shot.tail_handle_sec === "number" ? shot.tail_handle_sec : 0;
    const col4Parts = [
      `入镜: ${ms.entry_state ?? "—"}`,
      `出镜: ${ms.end_state ?? "—"}`,
      `接法: ${ms.continuation_mode ?? "—"}`,
      `余量: +${fmtSec(headH)} / +${fmtSec(tailH)}`,
    ];

    const spokenTracks = [];
    if (shot.voiceover && typeof shot.voiceover === "object") {
      const voWin = typeof shot.voiceover.start_sec === "number" && typeof shot.voiceover.end_sec === "number"
        ? ` [${fmtTimecode(shot.voiceover.start_sec)}–${fmtTimecode(shot.voiceover.end_sec)}]`
        : "";
      const voLines = [`VO${voWin}: ${shot.voiceover.text ?? ""}`];
      if (shot.voiceover.translation) voLines.push(`VO译: ${shot.voiceover.translation}`);
      spokenTracks.push({
        sortSec: typeof shot.voiceover.start_sec === "number" ? shot.voiceover.start_sec : iv.start,
        order: 0,
        lines: voLines,
      });
    }
    if (Array.isArray(shot.dialogue) && shot.dialogue.length > 0) {
      shot.dialogue.forEach((d, dIdx) => {
        if (!d || typeof d !== "object") return;
        const tag = d.is_off_frame ? "画外" : (d.mouth_visible ? "画内可见口型" : "画内遮口/背身");
        const cue = d.delivery_cues ? ` (${d.delivery_cues})` : "";
        const dlgWin = typeof d.start_sec === "number" && typeof d.end_sec === "number"
          ? ` [${fmtTimecode(d.start_sec)}–${fmtTimecode(d.end_sec)}]`
          : "";
        const dLines = [`${d.speaker ?? "?"}[${tag}]${dlgWin}${cue}: ${d.text ?? ""}`];
        if (d.translation) dLines.push(`  译: ${d.translation}`);
        spokenTracks.push({
          sortSec: typeof d.start_sec === "number" ? d.start_sec : iv.start,
          order: 1 + dIdx,
          lines: dLines,
        });
      });
    }
    spokenTracks.sort((a, b) => (a.sortSec - b.sortSec) || (a.order - b.order));
    const col5Parts = spokenTracks.flatMap((t) => t.lines);
    if (shot.sfx_ambience) col5Parts.push(`SFX: ${shot.sfx_ambience}`);
    if (shot.music_cue) col5Parts.push(`Music: ${shot.music_cue}`);
    if (col5Parts.length === 0) col5Parts.push("（静音）");

    const col6Parts = Array.isArray(shot.overlays) && shot.overlays.length > 0
      ? shot.overlays.map((ov) => {
          const coord = typeof ov?.x === "number" && typeof ov?.y === "number"
            ? ` @(${ov.x}, ${ov.y})`
            : "";
          const tr = ov?.translation ? ` / ${ov.translation}` : "";
          return `「${ov?.text ?? ""}」${tr}${coord}`;
        })
      : ["（无）"];

    lines.push(
      `| ${escapeMdCell(col1Parts.join("\n"))} | ${escapeMdCell(col2Parts.join("\n"))} | ${escapeMdCell(col3Parts.join("\n"))} | ${escapeMdCell(col4Parts.join("\n"))} | ${escapeMdCell(col5Parts.join("\n"))} | ${escapeMdCell(col6Parts.join("\n"))} |`,
    );
  }
  lines.push("");

  // === View 4: 旁白与对白顺读稿 ===
  lines.push("## 4. 旁白与对白顺读稿", "");
  const isBilingual = safeSpec.language === "bilingual";
  const scriptRows = [];
  for (let i = 0; i < shots.length; i++) {
    const shot = shots[i];
    if (!shot || typeof shot !== "object") continue;
    const iv = shotIntervals[i];
    const sid = shot.shot_id ?? `S${i + 1}`;
    const srcNote = Array.isArray(shot.source_row_ids) && shot.source_row_ids.length > 0
      ? `行: ${shot.source_row_ids.join(",")}`
      : "";

    const shotScriptItems = [];
    if (shot.voiceover && typeof shot.voiceover === "object") {
      const voWin = typeof shot.voiceover.start_sec === "number" && typeof shot.voiceover.end_sec === "number"
        ? `${fmtTimecode(shot.voiceover.start_sec)}–${fmtTimecode(shot.voiceover.end_sec)}`
        : `${fmtTimecode(iv.start)}–${fmtTimecode(iv.end)}`;
      shotScriptItems.push({
        sortSec: typeof shot.voiceover.start_sec === "number" ? shot.voiceover.start_sec : iv.start,
        order: 0,
        row: {
          slot: `${sid} (${voWin})`,
          role: "VO 旁白",
          text: shot.voiceover.text ?? "",
          translation: shot.voiceover.translation ?? "",
          note: srcNote || "—",
        },
      });
    }
    if (Array.isArray(shot.dialogue)) {
      shot.dialogue.forEach((d, dIdx) => {
        if (!d || typeof d !== "object") return;
        const posTag = d.is_off_frame ? "画外" : (d.mouth_visible ? "可见口型" : "不可见口型");
        const noteParts = [posTag];
        if (d.delivery_cues) noteParts.push(d.delivery_cues);
        if (srcNote) noteParts.push(srcNote);
        const dlgWin = typeof d.start_sec === "number" && typeof d.end_sec === "number"
          ? `${fmtTimecode(d.start_sec)}–${fmtTimecode(d.end_sec)}`
          : `${fmtTimecode(iv.start)}–${fmtTimecode(iv.end)}`;
        shotScriptItems.push({
          sortSec: typeof d.start_sec === "number" ? d.start_sec : iv.start,
          order: 1 + dIdx,
          row: {
            slot: `${sid} (${dlgWin})`,
            role: d.speaker ?? "?",
            text: d.text ?? "",
            translation: d.translation ?? "",
            note: noteParts.join(" · "),
          },
        });
      });
    }
    shotScriptItems.sort((a, b) => (a.sortSec - b.sortSec) || (a.order - b.order));
    for (const item of shotScriptItems) {
      scriptRows.push(item.row);
    }
  }

  if (scriptRows.length === 0) {
    lines.push("本片为纯默片/无口播对白结构。", "");
  } else if (isBilingual) {
    lines.push(
      "| 镜号 / 时段 | 轨别 / 说话人 | 主轨原文 (Primary) | 译文对照 (Translation) | 提示 / 来源 |",
      "| --- | --- | --- | --- | --- |",
    );
    for (const r of scriptRows) {
      lines.push(
        `| ${escapeMdCell(r.slot)} | ${escapeMdCell(r.role)} | ${escapeMdCell(r.text)} | ${escapeMdCell(r.translation || "—")} | ${escapeMdCell(r.note)} |`,
      );
    }
    lines.push("");
  } else {
    lines.push(
      "| 镜号 / 时段 | 轨别 / 说话人 | 文本内容 | 提示 / 来源 |",
      "| --- | --- | --- | --- |",
    );
    for (const r of scriptRows) {
      lines.push(
        `| ${escapeMdCell(r.slot)} | ${escapeMdCell(r.role)} | ${escapeMdCell(r.text)} | ${escapeMdCell(r.note)} |`,
      );
    }
    lines.push("");
  }

  // === View 5: 图文与字幕叠加清单 ===
  lines.push("## 5. 图文与字幕叠加清单", "");
  if (effectiveSafeZones) {
    lines.push(
      `- **有效安全边距 (Safe Zones)**：上 ${fmtPct(effectiveSafeZones.top)}｜右 ${fmtPct(effectiveSafeZones.right)}｜下 ${fmtPct(effectiveSafeZones.bottom)}｜左 ${fmtPct(effectiveSafeZones.left)}（安全区坐标范围 x: [${effectiveSafeZones.left.toFixed(2)}, ${(1 - effectiveSafeZones.right).toFixed(2)}], y: [${effectiveSafeZones.top.toFixed(2)}, ${(1 - effectiveSafeZones.bottom).toFixed(2)}]）`,
      "",
    );
  } else {
    lines.push("- **有效安全边距 (Safe Zones)**：未启用", "");
  }

  const overlayRows = [];
  for (let i = 0; i < shots.length; i++) {
    const shot = shots[i];
    if (!shot || !Array.isArray(shot.overlays)) continue;
    const iv = shotIntervals[i];
    for (const ov of shot.overlays) {
      if (!ov || typeof ov !== "object") continue;
      overlayRows.push({
        shotId: shot.shot_id ?? `S${i + 1}`,
        interval: `${fmtTimecode(iv.start)}–${fmtTimecode(iv.end)}`,
        text: ov.text ?? "",
        translation: ov.translation ?? "—",
        anchor: typeof ov.x === "number" && typeof ov.y === "number" ? `(${ov.x}, ${ov.y})` : "未指定",
      });
    }
  }
  if (overlayRows.length === 0) {
    lines.push("本片无后期图文叠加。", "");
  } else {
    lines.push(
      "| 镜号 | 镜头区间 | 叠加文字 | 译文 | 锚点 (x, y) |",
      "| --- | --- | --- | --- | --- |",
    );
    for (const r of overlayRows) {
      lines.push(
        `| ${escapeMdCell(r.shotId)} | ${escapeMdCell(r.interval)} | ${escapeMdCell(r.text)} | ${escapeMdCell(r.translation)} | ${escapeMdCell(r.anchor)} |`,
      );
    }
    lines.push("");
  }

  // === View 6: 校验状态与 Ack 审计 ===
  lines.push("## 6. 校验状态与 Ack 审计", "");
  const counts = safeReport.counts ?? {
    hardErrors: safeReport.hardErrors?.length ?? 0,
    reviewRequired: safeReport.reviewRequired?.length ?? 0,
    acknowledged: safeReport.acknowledged?.length ?? 0,
    advisories: safeReport.advisories?.length ?? 0,
  };
  const ps = safeReport.phaseStatus ?? { concept: "unstamped", assets: "unstamped", shots: "unstamped" };
  const staleList = Array.isArray(safeReport.stalePhases) && safeReport.stalePhases.length > 0
    ? safeReport.stalePhases.join(", ")
    : "无";
  const retiredList = Array.isArray(safeSpec.phase_hashes?.retired_ids) && safeSpec.phase_hashes.retired_ids.length > 0
    ? safeSpec.phase_hashes.retired_ids.join(", ")
    : "无";

  lines.push("| 总状态 | L1 硬阻断 | L2 待确认 | 已确认 Ack | 非阻塞建议 | 阶段指纹状态 | Stale 阶段 | 退役镜号 |");
  lines.push("| --- | --- | --- | --- | --- | --- | --- | --- |");
  lines.push(
    `| **${safeReport.ok ? "PASS" : "BLOCKED"}** | ${counts.hardErrors} | ${counts.reviewRequired} | ${counts.acknowledged} | ${counts.advisories} | ${escapeMdCell(`concept:${ps.concept} / assets:${ps.assets} / shots:${ps.shots}`)} | ${escapeMdCell(staleList)} | ${escapeMdCell(retiredList)} |`,
  );
  lines.push("");

  if (Array.isArray(safeReport.hardErrors) && safeReport.hardErrors.length > 0) {
    lines.push("### L1 硬阻断明细 (Hard Errors)", "");
    lines.push("| 规则 ID | 目标位置 | 阻断说明 |", "| --- | --- | --- |");
    for (const item of safeReport.hardErrors) {
      lines.push(`| ${escapeMdCell(item.rule_id)} | ${escapeMdCell(item.target)} | ${escapeMdCell(item.message)} |`);
    }
    lines.push("");
  }

  if (Array.isArray(safeReport.reviewRequired) && safeReport.reviewRequired.length > 0) {
    lines.push("### L2 待确认明细 (Review Required)", "");
    lines.push("| 规则 ID | 目标位置 | 待复核说明 |", "| --- | --- | --- |");
    for (const item of safeReport.reviewRequired) {
      lines.push(`| ${escapeMdCell(item.rule_id)} | ${escapeMdCell(item.target)} | ${escapeMdCell(item.message)} |`);
    }
    lines.push("");
  }

  if (Array.isArray(safeReport.acknowledged) && safeReport.acknowledged.length > 0) {
    lines.push("### 已确认 Ack 审计明细 (Acknowledged)", "");
    lines.push("| 规则 ID | 目标位置 | 原提示 | 导演确认理由 |", "| --- | --- | --- | --- |");
    for (const item of safeReport.acknowledged) {
      lines.push(
        `| ${escapeMdCell(item.rule_id)} | ${escapeMdCell(item.target)} | ${escapeMdCell(item.message)} | ${escapeMdCell(item.reason)} |`,
      );
    }
    lines.push("");
  }

  if (Array.isArray(safeReport.advisories) && safeReport.advisories.length > 0) {
    lines.push("### 非阻塞建议明细 (Advisories)", "");
    lines.push("| 规则 ID | 目标位置 | 建议内容 |", "| --- | --- | --- |");
    for (const item of safeReport.advisories) {
      lines.push(`| ${escapeMdCell(item.rule_id)} | ${escapeMdCell(item.target)} | ${escapeMdCell(item.message)} |`);
    }
    lines.push("");
  }

  if (Array.isArray(safeSpec.decision_log) && safeSpec.decision_log.length > 0) {
    lines.push("### 决策日志 (Decision Log)", "");
    lines.push("| 时间 | 阶段 | 决策 | 理由 |", "| --- | --- | --- | --- |");
    for (const entry of safeSpec.decision_log) {
      if (!entry || typeof entry !== "object") continue;
      lines.push(
        `| ${escapeMdCell(entry.timestamp)} | ${escapeMdCell(entry.phase)} | ${escapeMdCell(entry.decision)} | ${escapeMdCell(entry.reason)} |`,
      );
    }
    lines.push("");
  }

  // === Optional Template Section ===
  if (typeof templateSection === "string" && templateSection.trim() !== "") {
    const cleanSection = templateSection.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
    lines.push(cleanSection, "");
  }

  // === Fixed Honest Footer ===
  lines.push(
    "---",
    "",
    "## 本脚本未检查的内容 / What this script did NOT check",
    "",
    "- 审美高低、情绪感染力、叙事原创性与“是否真的好看”（须依赖人类判断与独立新鲜上下文 L3 盲审）。",
    "- 商业主张、产品功能、数据指标与对比结论的事实真伪。",
    "- 实际生成视频/静图的真实物理运动、人物五官一致性、材质真实感与跨镜视觉连续性。",
    "- 实际成片字幕的字号、字体渲染、对比度、换行断句及各平台实机 UI 的真实裁切。",
    "- 真实配音的语调情绪、气口听感、音画同步与人物口型对位。",
    "",
  );

  return lines.join("\n").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

export function checkRenderDrift(diskContent, expectedMarkdown) {
  // Fold ONLY CRLF -> LF on disk content; NEVER trim.
  const actualFolded = String(diskContent ?? "").replace(/\r\n/g, "\n");
  const expectedFolded = String(expectedMarkdown ?? "").replace(/\r\n/g, "\n");
  const inSync = actualFolded === expectedFolded;
  const expectedBytes = Buffer.byteLength(expectedFolded, "utf8");
  const actualBytes = Buffer.byteLength(actualFolded, "utf8");

  if (inSync) {
    return {
      inSync: true,
      expectedBytes,
      actualBytes,
      firstDiffLine: null,
      diffPreview: null,
    };
  }

  const expLines = expectedFolded.split("\n");
  const actLines = actualFolded.split("\n");
  const maxLines = Math.max(expLines.length, actLines.length);
  let firstDiffLine = 1;
  for (let i = 0; i < maxLines; i++) {
    if (expLines[i] !== actLines[i]) {
      firstDiffLine = i + 1;
      break;
    }
  }
  const expLine = expLines[firstDiffLine - 1] ?? "<EOF>";
  const actLine = actLines[firstDiffLine - 1] ?? "<EOF>";
  return {
    inSync: false,
    expectedBytes,
    actualBytes,
    firstDiffLine,
    diffPreview: `Line ${firstDiffLine}: expected ${JSON.stringify(expLine.slice(0, 120))}, got ${JSON.stringify(actLine.slice(0, 120))}`,
  };
}
