# The Last Ferry Ticket — 制作规格书 (Production Spec)

## 1. 项目定调与节奏总览

| 项目维度 | 设定值 |
| --- | --- |
| Schema 版本 | 1.0 |
| 创作入口 (entry_mode) | from_scratch |
| 赛道视角 (mode) | dramatic |
| 项目语种 (language) | en |
| 画幅比例 (aspect_ratio) | 2.39:1 |
| 编辑权限 (edit_permission) | faithful |
| 定调锚点 (tone_anchor) | Sparse, wind-chilled maritime realism; unsentimental restraint where kindness arrives as an object left on wet timber rather than a speech. |
| 否决俗套 (rejected_stock_solution) | Rejects a melodramatic rain-soaked shouting confrontation, flashback montages of family arguments, and a slow-motion hand-to-hand ticket exchange. |
| 记忆锤画面 (hero_moment) | Under a buzzing sodium pier lamp, the watchman weights the dry cream ferry stub beneath a rusted brass bolt on the wet timber bollard, raps the wood twice with his knuckles, and walks back into the harbor mist while the teenager unlatches the cracked cello case behind him. |
| 激活模板 (active_template) | 无（纯中性底线运行） |

### 节奏与语速指标

| 目标时长 | 实算总时长 | 镜数 | 单镜上限 | 估算旁白时长 | 估算对白时长 | 估算口播总时长 | 语速基准 | 镜长变异系数 CV |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 34.0s | 34.0s | 5 | 15.0s | 0.0s | 12.0s | 12.0s | 中文 4.5 字/秒 · 英文 140 词/分 | 0.3405 |

## 2. 资产圣经与单主参照

### 角色 (Characters)

| ID | 名称 | 不变量 (Invariants) | 状态时间线 (State Timeline) | 声线 (Voice ID) | 单主参照权 (Reference Authority) |
| --- | --- | --- | --- | --- | --- |
| CHAR_ARTHUR | Arthur Vance | • 62-year-old harbor pier watchman, salt-creased face, short silver stubble, pale diagonal scar below left cheekbone<br>• Salt-stained navy oilskin raincoat, ribbed grey wool watch cap, tarnished brass whistle lanyard looped through left lapel | S01: Inside dry timber booth switching off desk lamp before stepping into coastal drizzle<br>S02: Coat shoulders dark with rain, yellow rubber flashlight held low in right palm<br>S04: Standing beside wet bollard, coat hem flapping in harbor wind before turning back into fog | en_male_gravel_baritone | portrait → CHAR_ARTHUR_portrait_v1.png<br>wardrobe → CHAR_ARTHUR_oilskin_v1.png |
| CHAR_MAYA | Maya Lin | • 17-year-old cellist, wet dark bob clinging to jaw, tired dark-ringed eyes, small silver hoop in left ear<br>• Soaked charcoal zip hoodie, cuffed dark denim jeans, scuffed canvas sneakers dark with seawater | S02: Crouched tight behind galvanized salt-bin shielding cello case under knees<br>S05: Stepping forward into sodium pool, wet fingers slipping dry cardstock stub free | en_female_quiet_alto | portrait → CHAR_MAYA_portrait_v1.png<br>wardrobe → CHAR_MAYA_hoodie_v1.png |

### 场景 (Locations)

| ID | 名称 | 不变量 (Invariants) | 状态时间线 (State Timeline) | 声线 (Voice ID) | 单主参照权 (Reference Authority) |
| --- | --- | --- | --- | --- | --- |
| LOC_PIER_BERTH4 | Berth 4 Timber Ferry Pier | • Rain-blackened heavy timber pier deck at 11:52 PM, orange sodium floodlamp overhead, black harbor water slapping pilings below<br>• Corrugated aluminum watchman booth with dripping window frame on left, galvanized steel salt-bin and iron-bolted timber bollard on right | S01: Steady diagonal coastal rain glittering across puddles under amber sodium haze<br>S05: Distant mainland ferry floodlights slicing pale beams across the harbor mist | — | environment_master → LOC_PIER_BERTH4_night_v1.png |

### 道具 (Props)

| ID | 名称 | 不变量 (Invariants) | 状态时间线 (State Timeline) | 声线 (Voice ID) | 单主参照权 (Reference Authority) |
| --- | --- | --- | --- | --- | --- |
| PROP_FERRY_STUB | 11:59 PM Mainland Ferry Stub | • Dry cream-colored cardstock boarding stub, 8 cm by 4 cm, half-moon punch notch on right edge, violet ink berth stamp | S04: Pulled crisp and dry from Arthur's inner coat pocket and pinned flat under rusted brass bolt on bollard<br>S05: Corner darkening slightly from rain droplets as Maya lifts it clear | — | prop_macro → PROP_FERRY_STUB_macro_v1.png |
| PROP_CELLO_CASE | Cracked Fiberglass Cello Case | • Scuffed matte-black 4/4 fiberglass cello case with two strips of frayed black gaffer tape reinforcing the upper brass latch | S02: Tucked upright beside the galvanized salt-bin, water beading along curved shell<br>S05: Shoulder strap lifted cleanly onto Maya's left shoulder as she faces the ferry ramp | — | prop_detail → PROP_CELLO_CASE_v1.png |

## 3. 逐镜 AV 分镜表

| 镜号 / 区间 / 意图 / 来源 / 母题 | 静态起幅 / 画内资产 / 父帧 / 调度 | 运镜与动作增量 | 入镜 → 出镜与余量 | 声轨（旁白 / 对白 / 音效 / 音乐） | 后期图文叠加 |
| --- | --- | --- | --- | --- | --- |
| **S01** (00:00.0–00:04.0, 4.0s)<br>意图: Establish the late-night maritime storm atmosphere and Arthur's routine final round before midnight departure<br>出处: agent_authored | 起幅: Exterior medium shot looking across rain-streaked aluminum siding and the wet booth window frame; inside, Arthur stands in his navy oilskin raincoat beneath a single warm desk bulb while orange sodium fog swallows the pier behind him.<br>画内资产: CHAR_ARTHUR, LOC_PIER_BERTH4<br>质检注记: Keep booth window frame reflections consistent with amber pier lighting. | 运镜: Gentle handheld drift right along the pier planks as Arthur emerges into the amber lamp glow.<br>动作增量: Arthur clicks off the brass desk lamp switch, pulls his grey wool watch cap lower over his brow, and steps out onto the gleaming wet timber planks carrying a yellow rubber flashlight.<br>动作拍数: 1 beats | 入镜: Desk lamp glowing inside booth; Arthur reaching for the brass toggle switch.<br>出镜: Booth interior dark; Arthur standing on open pier deck with yellow flashlight switched on.<br>接法: cold_open<br>余量: +0.0s / +0.0s | SFX: Rain drumming hard on corrugated aluminum roof, harbor swell slapping pilings, single distant low ferry horn blast.<br>Music: Silent; let wind, rain, and harbor horn establish weight. | （无） |
| **S02** (00:04.0–00:14.0, 10.0s)<br>意图: Discover Maya hiding with her cracked cello case and deliver Arthur's gruff procedural warning<br>出处: agent_authored | 起幅: Wide two-shot across rain-slicked pier planks under overhead sodium haze; Arthur stands left in navy oilskin angling his flashlight beam toward the galvanized salt-bin on right, where Maya crouches in a soaked charcoal hoodie behind the gaffer-taped cello case.<br>画内资产: CHAR_ARTHUR, CHAR_MAYA, LOC_PIER_BERTH4, PROP_CELLO_CASE<br>调度: Maintain a three-meter rain-puddle gap between Arthur and Maya so their physical caution reads immediately.<br>质检注记: Verify gaffer tape remains on upper brass latch of cello case throughout shot. | 运镜: Slow push forward across the wet planks toward the space between them.<br>动作增量: Arthur sweeps the yellow beam over the wet canvas sneakers and cello shell, then dips the beam politely down onto the planks; Maya pulls her knees tighter as both hands tighten on the cold fiberglass handle while Arthur speaks.<br>动作拍数: 3 beats | 入镜: Flashlight beam hits the side of the galvanized salt-bin and cello corner.<br>出镜: Beam rests calmly on puddles at Maya's feet; Maya looks up under her wet hood.<br>接法: match_cut<br>余量: +0.5s / +0.5s | CHAR_ARTHUR[画内可见口型] (flat maritime cadence, gravelly, loud enough over rain): Last boat casts off in six minutes. Berth closes after that.<br>SFX: Steady rain hiss, rhythmic metal chain clanking against a distant ferry cleat.<br>Music: Single low bowed cello harmonic enters quietly beneath the rain. | （无） |
| **S03** (00:14.0–00:20.0, 6.0s)<br>意图: Reveal Maya's quiet desperation without begging or tears<br>出处: agent_authored | 起幅: Close-up on Maya crouched beside the galvanized salt-bin edge; sodium light catches rainwater dripping from her dark hood brim and silver left ear hoop, with the scuffed fiberglass cello shell pressed firmly against her right shoulder.<br>画内资产: CHAR_MAYA, LOC_PIER_BERTH4, PROP_CELLO_CASE<br>父帧: S02<br>质检注记: Keep wet hair strands and small silver left ear hoop locked to character turnaround. | 运镜: Locked shoulder-level close-up with natural handheld breathing settle.<br>动作增量: Maya wipes rainwater off her chin with her damp sleeve cuff, lifts her eyes straight toward Arthur's silhouette, and speaks quietly before lowering her gaze back to the wet planks.<br>动作拍数: 2 beats | 入镜: Maya looking down at puddle reflections beside her sneakers.<br>出镜: Maya staring steadily forward, jaw set tight against the coastal chill.<br>接法: shot_reverse_shot<br>余量: +0.0s / +0.0s | CHAR_MAYA[画内可见口型] (steady, matter-of-fact, proud rather than pleading): Ticket booth shut early. I only have twelve dollars.<br>SFX: Raindrops ticking sharply onto the hollow fiberglass cello shell, muffled harbor wind.<br>Music: Sustained low cello pedal holds steady. | （无） |
| **S04** (00:20.0–00:29.0, 9.0s)<br>意图: Deliver the hero moment: Arthur leaves the spare ferry stub under a rusted bolt and departs without asking for gratitude<br>出处: agent_authored | 起幅: Medium profile anchored on the rain-darkened timber bollard in foreground center with a rusted brass bolt jutting from its weathered cap; Arthur stands beside it in amber sodium mist, right fingers unbuttoning his dry inner oilskin pocket.<br>画内资产: CHAR_ARTHUR, LOC_PIER_BERTH4, PROP_FERRY_STUB<br>质检注记: Keep violet berth stamp and half-moon punch notch legible on cream stub; Arthur exits cleanly before speaking off-screen. | 运镜: Camera remains anchored at the timber bollard as Arthur exits deep into soft amber mist.<br>动作增量: Arthur withdraws the dry cream ferry stub, slides one edge cleanly beneath the rusted brass bolt head so wind keeps it flat, raps the wet timber twice with his bare knuckles, and walks steadily back into the yellow harbor fog.<br>动作拍数: 3 beats | 入镜: Empty wet bollard top gleaming under sodium light; Arthur reaching inside coat.<br>出镜: Cream cardstock ferry stub anchored flat under rusted bolt; Arthur reduced to a receding dark silhouette in fog.<br>接法: cut_on_action<br>余量: +0.0s / +0.0s | CHAR_ARTHUR[画外] (tossed over shoulder while walking away, unhurried, fading slightly into rain): Found one by the turnstile. Gangplank drops once.<br>SFX: Crisp cardstock rustle, two solid wet-wood knuckle raps, rubber boots receding down timber planks.<br>Music: Warm cello fifth interval swells gently on the two wood knocks. | （无） |
| **S05** (00:29.0–00:34.0, 5.0s)<br>意图: Close on quiet agency: Maya takes the stub and walks toward the sweeping ferry lights<br>出处: agent_authored | 起幅: Low foreground close-up of the cream ferry stub pinned beneath the rusted brass bolt on the wet bollard; in the soft rain mist behind, white mainland ferry floodlights sweep slowly across black harbor water.<br>画内资产: CHAR_MAYA, LOC_PIER_BERTH4, PROP_FERRY_STUB, PROP_CELLO_CASE<br>质检注记: Ensure rain darkens only the corner of the stub when lifted, preserving clear contrast against the dark bollard. | 运镜: Subtle tilt up as Maya's hand clears the bollard, watching her silhouette move into the bright white ferry searchlight.<br>动作增量: Maya's wet fingers enter from right, slide the cream stub smoothly out from beneath the brass bolt, and lift the gaffer-taped cello case onto her left shoulder as she strides toward the bright ferry ramp.<br>动作拍数: 2 beats | 入镜: Dry cream ferry stub resting flat under rusted brass bolt on wet timber.<br>出镜: Empty wet bollard in foreground; Maya striding briskly into bright white harbor fog toward the boarding ramp.<br>接法: sound_bridge<br>余量: +0.0s / +0.0s | SFX: Second deeper ferry departure horn echoes across the bay, wet sneakers hurrying along planks.<br>Music: Single resonant cello open-string decay resolves cleanly into harbor wind. | （无） |

## 4. 旁白与对白顺读稿

| 镜号 / 时段 | 轨别 / 说话人 | 文本内容 | 提示 / 来源 |
| --- | --- | --- | --- |
| S02 (00:04.0–00:14.0) | CHAR_ARTHUR | Last boat casts off in six minutes. Berth closes after that. | 可见口型 · flat maritime cadence, gravelly, loud enough over rain |
| S03 (00:14.0–00:20.0) | CHAR_MAYA | Ticket booth shut early. I only have twelve dollars. | 可见口型 · steady, matter-of-fact, proud rather than pleading |
| S04 (00:20.0–00:29.0) | CHAR_ARTHUR | Found one by the turnstile. Gangplank drops once. | 画外 · tossed over shoulder while walking away, unhurried, fading slightly into rain |

## 5. 图文与字幕叠加清单

- **有效安全边距 (Safe Zones)**：未启用

本片无后期图文叠加。

## 6. 校验状态与 Ack 审计

| 总状态 | L1 硬阻断 | L2 待确认 | 已确认 Ack | 非阻塞建议 | 阶段指纹状态 | Stale 阶段 | 退役镜号 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **PASS** | 0 | 0 | 0 | 0 | concept:fresh / assets:fresh / shots:fresh | 无 | 无 |

### 决策日志 (Decision Log)

| 时间 | 阶段 | 决策 | 理由 |
| --- | --- | --- | --- |
| 2026-12-29T10:15:00Z | concept | Replaced direct ticket exchange with setting the stub under a rusted bolt on the bollard | Preserves emotional dignity for both characters while keeping every physical contact clean and stable for AIGC video generation |

---

## 本脚本未检查的内容 / What this script did NOT check

- 审美高低、情绪感染力、叙事原创性与“是否真的好看”（须依赖人类判断与独立新鲜上下文 L3 盲审）。
- 商业主张、产品功能、数据指标与对比结论的事实真伪。
- 实际生成视频/静图的真实物理运动、人物五官一致性、材质真实感与跨镜视觉连续性。
- 实际成片字幕的字号、字体渲染、对比度、换行断句及各平台实机 UI 的真实裁切。
- 真实配音的语调情绪、气口听感、音画同步与人物口型对位。
