# `turbo-studio` 零编译双向可编程模板契约与编写指南

> 本文档定义 `turbo-studio` 的显式可编程模板体系（纯 Node.js 18+ ESM `.mjs`，零构建、零第三方依赖）。
> 模板只在用户**显式点名**时加载；未点名模板时，引擎在物理上完全隔离 `skill/templates/`，绝不做目录扫描、主题猜想或关键词路由。

---

## 一、隔离红线与双路径寻址

### 1.1 零隐式泄露铁律
- 用户未明确指定模板（CLI 参数 `--template` 或 `spec.json` 中的 `active_template.ref`）时，核心引擎不读取、不遍历、不加载任何模板文件。
- 内置示例模板 `_example.mjs` 仅用于契约示范与 `selftest` 自证，未显式传入 `--template _example` 绝不生效。

### 1.2 双路径精确寻址
模板引用字符串 `ref` 只接受以下两种形式，其余一律返回退出码 `2`：

| 寻址形态 | 合法格式 | 解析规则 | 被拒示例 |
| --- | --- | --- | --- |
| **内置模板名** | 仅匹配 `^[A-Za-z0-9_-]+$`（无 `.mjs` 扩展名） | 固定映射至 `skill/templates/<name>.mjs` | `_example.mjs`、`../_example`、`foo/bar` |
| **外部本地路径** | 必须以 `.mjs` 结尾，且为**显式绝对路径**或**含路径分隔符的相对路径**（如 `./custom.mjs`、`../shared/custom.mjs`、`.\custom.mjs`） | 独立执行 `template inspect` / `template compile` 时相对当前工作目录（`cwd`）解析；写入 `spec.json` 的 `active_template.ref` 相对 `spec.json` 所在目录解析 | 裸文件名 `custom.mjs`、远程地址 `https://.../t.mjs`、`file:///.../t.mjs`、非 `.mjs` 文件 |

### 1.3 信任边界声明
加载 `.mjs` 模板会在当前 Node.js 进程中执行本地 JavaScript 代码——**它不是安全沙盒**。
- 内置模板随 Skill 审核分发。
- 任何外部本地 `.mjs` 模板在首次执行前，必须由使用者人工审阅源码并确认可信；绝不可盲目运行来历不明的模板文件。

---

## 二、双向数据流与生命周期

模板不是静态文本片段，而是同时介入「前段预算注入」与「后段确定性验收 + 手册渲染」的双向控制模块：

```text
[用户显式点名模板]
   │
   ▼
1. CLI `template inspect --template <ref>`
   └─ 校验导出契约（meta / paramsSchema / 函数签名），绝不执行 compile()
   │
   ▼
2. 缺参补问 → CLI `template compile --template <ref> --params '{...}'`
   └─ 按 paramsSchema 填充默认值并校验参数类型/枚举/范围
   └─ 注入 budget / constraints / thresholds / required_fields / prompts / pitfalls / data
   │
   ▼
3. 创作与起草 `spec.json`
   └─ 写入 `active_template: { ref, params }` 与 `template_data: { ...required_fields }`
   │
   ▼
4. CLI `validate <spec.json>`
   └─ 先跑核心 L1/L2 + 校验 required_fields 在 template_data 中全部存在且非 null（TEMPLATE_FIELD）
   └─ 再调用 `template.validate(spec, compiled)`，将模板规则叠加到最终报告（只增不减）
   │
   ▼
5. CLI `render <spec.json>`
   └─ 渲染六视图导演制作手册 → 若导出 `renderSection(spec, compiled)`，追加在第六节审计区之后、诚实声明页脚之前
```

---

## 三、零编译 ESM 导出契约

每个模板文件都是标准 ESM `.mjs` 模块，通过具名导出暴露以下 5 个接口（前 4 项必填，第 5 项可选）：

### 3.1 同步纯函数与纯 JSON 隔离边界
引擎每次调用模板函数（`compile`、`validate`、`renderSection`）时，强制执行以下边界检查：
1. **严格同步**：严禁返回 `Promise` / thenable（不可使用 `async function`）。
2. **输入/输出克隆隔离**：传入模板的 `params`、`spec`、`compiled` 均先经 `structuredClone` 隔离；模板无法也不应修改调用方原对象。
3. **纯 JSON 校验**：`meta`、`paramsSchema`、`compile()` 返回值、`validate()` 返回值必须为纯 JSON 可表达数据——拒绝函数、`Symbol`、`BigInt`、`NaN`/`Infinity`、循环引用、未知键及原型污染键（`__proto__`、`constructor`、`prototype`）。

### 3.2 `export const meta`（必填）
封闭对象，4 个字段均为非空字符串：

```js
export const meta = {
  id: 'my-template',          // 唯一标识，建议匹配 ^[A-Za-z0-9_-]+$
  name: '模板中文名称',         // 面向创作者展示的清晰标题
  version: '1.0.0',           // 语义化版本号
  description: '一句话讲清适用场景与锁定约束。',
};
```

### 3.3 `export const paramsSchema`（必填）
扁平键值对（不可嵌套子对象参数），键为参数名，值为参数规格对象：

```js
export const paramsSchema = {
  duration: {
    type: 'integer',          // 仅允许: 'string' | 'number' | 'integer' | 'boolean'
    required: false,          // 省略时视为 false；若 true 且未传参则报参数错
    default: 30,              // 默认值须与 type / enum / min / max 兼容
    min: 15,                  // 仅用于 number / integer
    max: 900,                 // 仅用于 number / integer
    description: '目标总时长（秒），范围 15–900。',
  },
  platform: {
    type: 'string',
    required: false,
    default: 'douyin',
    enum: ['douyin', 'xiaohongshu', 'reels', 'shorts'],
    description: '目标分发平台，决定 9:16 UI 安全边距预设。',
  },
};
```

> **契约铁律**：`template inspect` 只静态校验 `meta`、`paramsSchema` 与导出函数存在性，**绝不调用 `compile()`**。

### 3.4 `export function compile(params)`（必填）
接收经引擎按 `paramsSchema` 校验并补齐默认值的纯对象 `params`，返回封闭对象（仅允许以下 7 个可选顶层键，出现未知键即契约报错）：

| 顶层键 | 类型 | 作用 |
| --- | --- | --- |
| `budget` | 纯 JSON 对象 | 向创作阶段注入量化预算（如开场钩子窗、目标镜数区间、口播字数/词数规划） |
| `constraints` | 纯 JSON 对象 | 声明模板硬性规格锁（如画幅比、机位类型、单人出镜、镜头上限） |
| `thresholds` | 封闭对象（见下表） | 有界覆盖核心校验器的 4 项物理阈值 |
| `required_fields` | `string[]` | 声明必须在 `spec.template_data` 中提供且不为 `null` 的字段名列表；缺失直接触发核心 L1 `TEMPLATE_FIELD` |
| `prompts` | `string[]` | Gate 1/2 专属追问列表，补足模板场景特有的关键决定 |
| `pitfalls` | `string[]` | 模板专属避坑清单（仅写操作性红线，不写空口号） |
| `data` | 纯 JSON 对象 | 供 `validate(spec, compiled)` 与 `renderSection(spec, compiled)` 复用的规范化编译数据 |

**`thresholds` 白名单（仅允许以下 6 个键，出现其他键即拒载）**：

| 键名 | 约束 | 说明 |
| --- | --- | --- |
| `zh_cps` | 正有限数（`> 0`） | 覆盖中文默认语速上限（核心生理默认 `4.5` 字/秒；与项目 `capabilities.zh_cps` 并存时取 `Math.min` 最严上限） |
| `en_wpm` | 正有限数（`> 0`） | 覆盖英文默认语速上限（核心生理默认 `140` 词/分；与项目 `capabilities.en_wpm` 并存时取 `Math.min` 最严上限） |
| `max_shot_sec` | 正有限数（`> 0`） | 设定单镜生成上限（含前后余量；中性核默认 `null` 不设硬顶，与项目 `capabilities.max_shot_sec` 并存时取 `Math.min` 最严上限） |
| `warn_shot_sec` | 正有限数（`> 0`，且 `<= max_shot_sec`） | 可选单镜重抽与漂移软预警线（触发非阻塞 `LONG_SHOT`，与项目配置并存时取 `Math.min`） |
| `min_beat_sec` | 正有限数（`> 0`） | 覆盖单动作节拍建议时长基准（核心默认 `2` 秒，与项目 `capabilities.min_beat_sec` 并存时取 `Math.max`） |
| `safe_zones` | `{ top, right, bottom, left }` | 4 个边均为 `[0, 1)` 有限数，且 `left + right < 1`、`top + bottom < 1`（与项目 `safe_zones` 并存时四边取 `Math.max`） |

### 3.5 `export function validate(spec, compiled)`（必填）
接收克隆后的 `spec` 与 `compile()` 返回的 `compiled`，必须精确返回包含以下 3 个数组键的封闭对象：

```js
return {
  hardErrors: [
    // L1 级硬阻断，退出码 1，不可 ack 豁免
    { rule_id: 'EX_ASPECT', target: 'aspect_ratio', message: '具体错误原因与修复方向' },
  ],
  reviewRequired: [
    // L2 级有摩擦软门禁，未逐条 ack 返回退出码 1，精准 ack 后返回 0
    { rule_id: 'EX_RIG', target: 'shots[0].motion_spec.camera_move', message: '检测到机械运镜关键词，请改为手持或 ack 说明原因' },
  ],
  advisories: [
    // 非阻塞提示，写入校验报告但不影响退出码
    { rule_id: 'EX_NOTE', target: 'shots', message: '可选节奏提示' },
  ],
};
```

模板继续返回精确数组路径。核心合并 L2 时把镜头路径转为稳定镜号，同镜同规则的视觉命中合并，原路径保存在 `paths`。每条发现对象必须精确包含 3 个非空字符串键：`rule_id`、`target`、`message`。

**叠加铁律**：
- 模板 `validate` **只能叠加**新检查，永远无法关闭、降级或绕过核心 L1 硬底线。
- 模板 `validate` 不得依赖修改 `spec` 来“自动修复”；发现问题只报告精确 `target` 与可执行的修改提示。
- 必须对残缺/阻断态 `spec` 保持防御性（如 `spec.template_data`、`spec.shots`、`spec.asset_bible` 为空或类型异常时平稳返回错误条目，绝不抛出未捕获异常）。

### 3.6 `export function renderSection(spec, compiled)`（可选）
若导出，必须同步返回纯字符串或 `null`（Markdown 片段，仅使用 LF `\n` 换行）：
- 渲染器会将其追加在 `spec.md` 第六节「校验状态与 Ack 审计」之后、页脚分隔线之前。
- 表格单元格内的用户文本必须转义 `|` 与换行符，防止破坏 Markdown 结构。
- 同样必须对缺字段的阻断态 `spec` 保持容错，确保阻断态 `render` 仍可完整产出可读文档。

---

## 四、编写工程守则与防误报实践

1. **命名空间隔离**：模板自定义 `rule_id` 统一使用项目专属前缀（如示例模板的 `EX_*`），禁止复用核心规则 ID（`SCHEMA`、`SPEECH`、`META`、`BUZZWORD` 等），便于审计与精确 `ack`。
2. **绝不扫描 `rejected_stock_solution`**：该字段专门用于记录“明确拒绝的俗套方案”（例如「拒绝自拍杆对着脸打三点棚光念稿」）。视觉禁词规则只应扫描镜头视觉字段（`keyframe_spec`、`staging`、`motion_spec.*`）及明确约定需审查的灯光/场景配置字段。
3. **否定锁前置剥离**：若模板禁止某类拍摄方式（如自拍视角、拍摄者入镜），创作者常在画面描述里写「非自拍」「拍摄者全程不入镜」「non-selfie」「operator stays off-camera」来稳住下游模型。扫描正则必须先将白名单正常否定锁替换为空格，再检测正向违禁表述，防止合规写法自我误伤。
4. **尊重 `from_script` 原文锁**：任何针对口播文风/播音腔的软规则，若 `spec.entry_mode === 'from_script'` 且未显式开启 `locked_source.check_locked_copy: true`，必须跳过对 `voiceover` 的审查（仍照常审查新写 `dialogue`），维护锁稿作者自主权。
5. **安全区坐标系**：统一采用归一化 `0..1` 边距 `{ top, right, bottom, left }`（CSS 顺时针顺序）；合法叠加点 `(x, y)` 满足 `left <= x <= 1 - right` 且 `top <= y <= 1 - bottom`。
6. **最小可运行骨架**：

```js
export const meta = {
  id: 'minimal-demo',
  name: '最小模板骨架',
  version: '1.0.0',
  description: '示范零编译双向模板的最小合法导出结构。',
};

export const paramsSchema = {
  max_shot_sec: {
    type: 'number',
    required: false,
    default: 10,
    min: 2,
    description: '模板自定义单镜时长上限（秒，按媒介节奏或目标管线按需设定）。',
  },
};

export function compile(params) {
  const maxShotSec = params.max_shot_sec;
  return {
    constraints: { max_shot_sec: maxShotSec },
    thresholds: { max_shot_sec: maxShotSec },
    required_fields: ['delivery_note'],
    prompts: ['本片最终投放渠道与画幅安全要求是什么？'],
    pitfalls: ['单镜含余量不得超过模板锁定的 max_shot_sec。'],
    data: { max_shot_sec: maxShotSec },
  };
}

export function validate(spec, compiled) {
  const hardErrors = [];
  const note = spec?.template_data?.delivery_note;
  if (typeof note !== 'string' || note.trim().length === 0) {
    hardErrors.push({
      rule_id: 'MIN_NOTE',
      target: 'template_data.delivery_note',
      message: 'delivery_note 必须为非空字符串。',
    });
  }
  return { hardErrors, reviewRequired: [], advisories: [] };
}

export function renderSection(spec, compiled) {
  const note = String(spec?.template_data?.delivery_note ?? '未填写').replace(/\r?\n/g, ' ');
  return `## 模板补充说明\n\n- 单镜上限：${compiled.data.max_shot_sec}s\n- 交付备注：${note}\n`;
}
```

---

## 五、内置参考范例：`_example.mjs` 速览

`skill/templates/_example.mjs` 完整演示了**「原生纪实感单人出镜产品实拍讲解（9:16）」**模板的全部能力：

- **参数（`paramsSchema`）**：
  - `duration`：`integer`，`15–900`，默认 `30`
  - `platform`：`douyin | xiaohongshu | reels | shorts`，默认 `douyin`
  - `language`：`zh | en | bilingual`，默认 `zh`
- **动态算术与阈值（`compile`）**：
  - 锁定 `aspect_ratio: '9:16'`、`max_shot_sec: 10`、`zh_cps: 4`、`en_wpm: 130`
  - `hook_window_sec = [0, min(3, duration / 10)]`
  - `target_shots = [ceil(duration / 7), floor(duration / 3)]`
  - 按 `80%` 时长做口播规划预算（预留 `20%` 给双手实物演示与自然换气）；`bilingual` 模式下中英文预算分列不相加
  - 平台 9:16 UI 安全边距预设（`top/right/bottom/left`）：
    - `douyin`：`0.10 / 0.18 / 0.22 / 0.06`
    - `xiaohongshu`：`0.12 / 0.14 / 0.20 / 0.06`
    - `reels`：`0.14 / 0.16 / 0.25 / 0.06`
    - `shorts`：`0.10 / 0.20 / 0.24 / 0.06`
- **4 个必填 `template_data` 字段**：
  ```json
  {
    "speaker_invariants": {
      "asset_id": "char_host",
      "invariants": ["与 asset_bible.characters 中对应角色完全一致的不变量列表"]
    },
    "product_continuity_anchors": {
      "asset_id": "prop_product",
      "invariants": ["与 asset_bible.props 中对应主推产品完全一致的不变量列表"]
    },
    "camera_lock_3rd_person_handheld": true,
    "practical_lighting_and_lived_in_details": "自然窗边漫射光配合台灯实景光，真实生活化桌面细节说明"
  }
  ```
- **14 条模板专属规则**：
  - **HARD（11 条）**：`EX_PARAMS`、`EX_ASPECT`、`EX_SAFE_ZONES`、`EX_SPEAKER`、`EX_PRODUCT`、`EX_CAMERA`、`EX_PRACTICAL`、`EX_SOLO`、`EX_OVERLAY`、`EX_SELFIE`（先剥离正常否定锁）、`EX_OPERATOR`（先剥离正常否定锁）。
  - **Review-and-Ack（3 条）**：`EX_RIG`、`EX_LIGHTING`（同步审查 `practical_lighting_and_lived_in_details`，画内主推产品名称或不变量明确含器材词时，纯物件描述豁免对应器材词，运镜或实际布光指令仍审查）、`EX_ANNOUNCER`（尊重 `from_script` 锁稿旁白豁免）。
- **本地化渲染区（`renderSection`）**：按 `zh` / `en` / `bilingual` 自动输出本地化标题与要点，汇总真实角色/产品锚点、24–28mm 与现场光规范及平台安全边距。

---

## 六、常用 CLI 验证命令

```powershell
# 静态审阅模板元数据与参数契约（不执行 compile）
node skills/turbo-studio/scripts/turbo-studio.mjs template inspect --template _example --json

# 编译模板参数并查看注入的预算、阈值与专属追问
node skills/turbo-studio/scripts/turbo-studio.mjs template compile --template _example --params '{"duration":30,"platform":"douyin","language":"zh"}' --json

# 加载外部本地模板（必须显式含路径分隔符且以 .mjs 结尾）
node skills/turbo-studio/scripts/turbo-studio.mjs template inspect --template ./my-template.mjs --json

# 校验与单源渲染（自动加载 spec.json 中声明的 active_template）
node skills/turbo-studio/scripts/turbo-studio.mjs validate path/to/spec.json --json
node skills/turbo-studio/scripts/turbo-studio.mjs render path/to/spec.json --out path/to/spec.md
node skills/turbo-studio/scripts/turbo-studio.mjs render path/to/spec.json --out path/to/spec.md --check
```
