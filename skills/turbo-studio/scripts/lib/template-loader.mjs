import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BUILTIN_TEMPLATES_DIR = path.resolve(__dirname, "..", "..", "templates");

const BUILTIN_NAME_RE = /^[A-Za-z0-9_-]+$/;
const URL_SCHEME_RE = /^(?:[a-zA-Z][a-zA-Z0-9+.-]*:\/\/|(?:file|http|https|data|node):)/i;
const FORBIDDEN_PROTO_KEYS = new Set(["__proto__", "constructor", "prototype"]);

const META_KEYS = new Set(["id", "name", "version", "description"]);
const PARAM_DEF_KEYS = new Set(["type", "required", "default", "enum", "min", "max", "description"]);
const PARAM_TYPES = new Set(["string", "number", "integer", "boolean"]);
const COMPILED_KEYS = new Set(["budget", "constraints", "thresholds", "required_fields", "prompts", "pitfalls", "data"]);
const THRESHOLD_KEYS = new Set(["zh_cps", "en_wpm", "max_shot_sec", "warn_shot_sec", "min_beat_sec", "safe_zones"]);
const SAFE_ZONES_KEYS = new Set(["top", "right", "bottom", "left"]);
const VALIDATE_KEYS = new Set(["hardErrors", "reviewRequired", "advisories"]);
const FINDING_KEYS = new Set(["rule_id", "target", "message"]);

export class TemplateError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "TemplateError";
    this.code = code;
  }
}

function isPlainObject(val) {
  if (val === null || typeof val !== "object" || Array.isArray(val)) return false;
  const proto = Object.getPrototypeOf(val);
  return proto === Object.prototype || proto === null;
}

function isNonEmptyString(val) {
  return typeof val === "string" && val.trim().length > 0;
}

function isThenable(val) {
  return val !== null && (typeof val === "object" || typeof val === "function") && typeof val.then === "function";
}

function assertSyncFunction(fn, label) {
  if (typeof fn !== "function") {
    throw new TemplateError("TEMPLATE_CONTRACT", `Template export "${label}" must be a synchronous function`);
  }
  if (fn.constructor?.name === "AsyncFunction") {
    throw new TemplateError("TEMPLATE_ASYNC_FORBIDDEN", `Template export "${label}" must be synchronous (async functions are forbidden)`);
  }
}

export function assertPureJson(value, pathStr = "root", ancestors = new Set()) {
  if (value === null) return;
  const t = typeof value;
  if (t === "boolean" || t === "string") return;
  if (t === "number") {
    if (!Number.isFinite(value)) {
      throw new TemplateError("TEMPLATE_NON_JSON", `Non-finite number at ${pathStr} is not pure JSON`);
    }
    return;
  }
  if (isThenable(value)) {
    throw new TemplateError("TEMPLATE_ASYNC_FORBIDDEN", `Promise/thenable returned at ${pathStr}; templates must be synchronous`);
  }
  if (t !== "object") {
    throw new TemplateError("TEMPLATE_NON_JSON", `Unsupported type "${t}" at ${pathStr} is not pure JSON`);
  }
  if (ancestors.has(value)) {
    throw new TemplateError("TEMPLATE_CYCLE", `Circular reference detected at ${pathStr}`);
  }

  ancestors.add(value);
  try {
    if (Array.isArray(value)) {
      for (let i = 0; i < value.length; i++) {
        if (value[i] === undefined) {
          throw new TemplateError("TEMPLATE_NON_JSON", `Array element undefined at ${pathStr}[${i}] is not pure JSON`);
        }
        assertPureJson(value[i], `${pathStr}[${i}]`, ancestors);
      }
      return;
    }

    if (!isPlainObject(value)) {
      throw new TemplateError("TEMPLATE_NON_JSON", `Non-plain object (${value.constructor?.name ?? "Object"}) at ${pathStr} is not pure JSON`);
    }

    for (const key of Object.getOwnPropertyNames(value)) {
      if (FORBIDDEN_PROTO_KEYS.has(key)) {
        throw new TemplateError("TEMPLATE_PROTO_POLLUTION", `Forbidden key "${key}" at ${pathStr}`);
      }
      const prop = value[key];
      if (prop === undefined) {
        throw new TemplateError("TEMPLATE_NON_JSON", `Property "${key}" at ${pathStr} is undefined; omit key or use null`);
      }
      assertPureJson(prop, `${pathStr}.${key}`, ancestors);
    }
  } finally {
    ancestors.delete(value);
  }
}

function assertClosedKeys(obj, allowed, label) {
  for (const key of Object.getOwnPropertyNames(obj)) {
    if (FORBIDDEN_PROTO_KEYS.has(key)) {
      throw new TemplateError("TEMPLATE_PROTO_POLLUTION", `Forbidden key "${key}" in ${label}`);
    }
    if (!allowed.has(key)) {
      throw new TemplateError("TEMPLATE_UNKNOWN_KEY", `Unknown key "${key}" in ${label}`);
    }
  }
}

export function resolveTemplateRef(ref, baseDir = process.cwd()) {
  if (typeof ref !== "string" || ref.trim() !== ref || ref.length === 0) {
    throw new TemplateError("INVALID_TEMPLATE_REF", "Template ref must be a non-empty string with no leading/trailing spaces");
  }
  if (URL_SCHEME_RE.test(ref)) {
    throw new TemplateError("INVALID_TEMPLATE_REF", `Remote or scheme URLs are forbidden for templates: "${ref}"`);
  }

  // Built-in name: strictly ^[A-Za-z0-9_-]+$
  if (BUILTIN_NAME_RE.test(ref)) {
    const resolvedPath = path.join(BUILTIN_TEMPLATES_DIR, `${ref}.mjs`);
    let stat;
    try {
      stat = fs.statSync(resolvedPath);
    } catch {
      throw new TemplateError("TEMPLATE_NOT_FOUND", `Built-in template "${ref}" not found at ${resolvedPath}`);
    }
    if (!stat.isFile()) {
      throw new TemplateError("TEMPLATE_NOT_FOUND", `Built-in template "${ref}" is not a file`);
    }
    return { kind: "builtin", ref, resolvedPath, mtimeMs: stat.mtimeMs, size: stat.size };
  }

  // External local path: must end with .mjs AND be absolute or contain explicit path separator
  if (!ref.endsWith(".mjs")) {
    throw new TemplateError(
      "INVALID_TEMPLATE_REF",
      `Template ref "${ref}" must be a built-in name (^[A-Za-z0-9_-]+$) or an explicit local .mjs path`,
    );
  }
  const hasExplicitSeparator = ref.includes("/") || ref.includes("\\");
  if (!path.isAbsolute(ref) && !hasExplicitSeparator) {
    throw new TemplateError(
      "INVALID_TEMPLATE_REF",
      `Bare .mjs filename "${ref}" is forbidden; use an explicit relative (e.g. ./${ref}) or absolute path`,
    );
  }

  const resolvedPath = path.isAbsolute(ref) ? path.resolve(ref) : path.resolve(baseDir, ref);
  let stat;
  try {
    stat = fs.statSync(resolvedPath);
  } catch {
    throw new TemplateError("TEMPLATE_NOT_FOUND", `Template file not found: ${resolvedPath}`);
  }
  if (!stat.isFile()) {
    throw new TemplateError("TEMPLATE_NOT_FOUND", `Template path is not a regular file: ${resolvedPath}`);
  }
  return { kind: "external", ref, resolvedPath, mtimeMs: stat.mtimeMs, size: stat.size };
}

function validateParamValue(name, val, def) {
  if (def.type === "string") {
    if (typeof val !== "string") {
      throw new TemplateError("INVALID_PARAM", `Param "${name}" must be a string`);
    }
  } else if (def.type === "boolean") {
    if (typeof val !== "boolean") {
      throw new TemplateError("INVALID_PARAM", `Param "${name}" must be a boolean`);
    }
  } else if (def.type === "number") {
    if (typeof val !== "number" || !Number.isFinite(val)) {
      throw new TemplateError("INVALID_PARAM", `Param "${name}" must be a finite number`);
    }
  } else if (def.type === "integer") {
    if (typeof val !== "number" || !Number.isInteger(val)) {
      throw new TemplateError("INVALID_PARAM", `Param "${name}" must be an integer`);
    }
  }
  if (Array.isArray(def.enum) && !def.enum.includes(val)) {
    throw new TemplateError("INVALID_PARAM", `Param "${name}" must be one of: ${def.enum.join(", ")}`);
  }
  if (typeof def.min === "number" && typeof val === "number" && val < def.min) {
    throw new TemplateError("INVALID_PARAM", `Param "${name}" (${val}) must be >= ${def.min}`);
  }
  if (typeof def.max === "number" && typeof val === "number" && val > def.max) {
    throw new TemplateError("INVALID_PARAM", `Param "${name}" (${val}) must be <= ${def.max}`);
  }
}

function validateMeta(meta) {
  assertPureJson(meta, "meta");
  if (!isPlainObject(meta)) {
    throw new TemplateError("TEMPLATE_CONTRACT", "Template export \"meta\" must be a plain object");
  }
  assertClosedKeys(meta, META_KEYS, "meta");
  for (const k of META_KEYS) {
    if (!isNonEmptyString(meta[k])) {
      throw new TemplateError("TEMPLATE_CONTRACT", `Template meta.${k} must be a non-empty string`);
    }
  }
}

function validateParamsSchema(paramsSchema) {
  assertPureJson(paramsSchema, "paramsSchema");
  if (!isPlainObject(paramsSchema)) {
    throw new TemplateError("TEMPLATE_CONTRACT", 'Template export "paramsSchema" must be a plain object');
  }
  for (const name of Object.getOwnPropertyNames(paramsSchema)) {
    if (FORBIDDEN_PROTO_KEYS.has(name)) {
      throw new TemplateError("TEMPLATE_PROTO_POLLUTION", `Forbidden param name "${name}" in paramsSchema`);
    }
    const def = paramsSchema[name];
    if (!isPlainObject(def)) {
      throw new TemplateError("TEMPLATE_CONTRACT", `paramsSchema.${name} must be a plain object`);
    }
    assertClosedKeys(def, PARAM_DEF_KEYS, `paramsSchema.${name}`);
    if (!PARAM_TYPES.has(def.type)) {
      throw new TemplateError("TEMPLATE_CONTRACT", `paramsSchema.${name}.type must be one of: string, number, integer, boolean`);
    }
    if ("required" in def && typeof def.required !== "boolean") {
      throw new TemplateError("TEMPLATE_CONTRACT", `paramsSchema.${name}.required must be a boolean`);
    }
    if ("description" in def && typeof def.description !== "string") {
      throw new TemplateError("TEMPLATE_CONTRACT", `paramsSchema.${name}.description must be a string`);
    }
    if ("min" in def && (typeof def.min !== "number" || !Number.isFinite(def.min))) {
      throw new TemplateError("TEMPLATE_CONTRACT", `paramsSchema.${name}.min must be a finite number`);
    }
    if ("max" in def && (typeof def.max !== "number" || !Number.isFinite(def.max))) {
      throw new TemplateError("TEMPLATE_CONTRACT", `paramsSchema.${name}.max must be a finite number`);
    }
    if ("min" in def && "max" in def && def.min > def.max) {
      throw new TemplateError("TEMPLATE_CONTRACT", `paramsSchema.${name}.min cannot exceed max`);
    }
    if ("enum" in def) {
      if (!Array.isArray(def.enum) || def.enum.length === 0) {
        throw new TemplateError("TEMPLATE_CONTRACT", `paramsSchema.${name}.enum must be a non-empty array`);
      }
      for (const item of def.enum) {
        validateParamValue(`${name}.enum[]`, item, { type: def.type });
      }
    }
    if ("default" in def) {
      validateParamValue(`${name}.default`, def.default, def);
    }
  }
}

export async function loadTemplate(ref, { baseDir = process.cwd() } = {}) {
  const resolved = resolveTemplateRef(ref, baseDir);
  const href = `${pathToFileURL(resolved.resolvedPath).href}?v=${resolved.mtimeMs}-${resolved.size}`;
  let mod;
  try {
    mod = await import(href);
  } catch (err) {
    throw new TemplateError("TEMPLATE_LOAD_ERROR", `Failed to import template "${ref}": ${err.message}`);
  }

  validateMeta(mod.meta);
  validateParamsSchema(mod.paramsSchema);
  assertSyncFunction(mod.compile, "compile");
  assertSyncFunction(mod.validate, "validate");
  if (mod.renderSection !== undefined) {
    assertSyncFunction(mod.renderSection, "renderSection");
  }

  return {
    ref: resolved.ref,
    kind: resolved.kind,
    resolvedPath: resolved.resolvedPath,
    meta: structuredClone(mod.meta),
    paramsSchema: structuredClone(mod.paramsSchema),
    compile: mod.compile,
    validate: mod.validate,
    renderSection: mod.renderSection ?? null,
  };
}

export async function inspectTemplate(ref, { baseDir = process.cwd() } = {}) {
  // Strictly validates exports only; NEVER invokes compile/validate/renderSection.
  const loaded = await loadTemplate(ref, { baseDir });
  return {
    ref: loaded.ref,
    resolvedPath: loaded.resolvedPath,
    meta: loaded.meta,
    paramsSchema: loaded.paramsSchema,
    hasRenderSection: typeof loaded.renderSection === "function",
  };
}

function validateSafeZonesThreshold(sz) {
  if (!isPlainObject(sz)) {
    throw new TemplateError("TEMPLATE_CONTRACT", "compiled.thresholds.safe_zones must be a plain object");
  }
  assertClosedKeys(sz, SAFE_ZONES_KEYS, "compiled.thresholds.safe_zones");
  for (const side of ["top", "right", "bottom", "left"]) {
    if (typeof sz[side] !== "number" || !Number.isFinite(sz[side]) || sz[side] < 0 || sz[side] >= 1) {
      throw new TemplateError("TEMPLATE_CONTRACT", `compiled.thresholds.safe_zones.${side} must be in [0, 1)`);
    }
  }
  if (sz.left + sz.right >= 1) {
    throw new TemplateError("TEMPLATE_CONTRACT", "compiled.thresholds.safe_zones left + right must be < 1");
  }
  if (sz.top + sz.bottom >= 1) {
    throw new TemplateError("TEMPLATE_CONTRACT", "compiled.thresholds.safe_zones top + bottom must be < 1");
  }
}

export function compileTemplate(loaded, rawParams = {}) {
  if (!isPlainObject(rawParams)) {
    throw new TemplateError("INVALID_PARAM", "Template params must be a plain JSON object");
  }
  assertPureJson(rawParams, "params");

  const schema = loaded.paramsSchema;
  for (const key of Object.getOwnPropertyNames(rawParams)) {
    if (!Object.prototype.hasOwnProperty.call(schema, key)) {
      throw new TemplateError("INVALID_PARAM", `Unknown template param "${key}"`);
    }
  }

  const resolvedParams = {};
  for (const [name, def] of Object.entries(schema)) {
    if (Object.prototype.hasOwnProperty.call(rawParams, name)) {
      validateParamValue(name, rawParams[name], def);
      resolvedParams[name] = rawParams[name];
    } else if ("default" in def) {
      resolvedParams[name] = def.default;
    } else if (def.required) {
      throw new TemplateError("MISSING_PARAM", `Missing required template param "${name}"`);
    }
  }

  let compiled;
  try {
    compiled = loaded.compile(structuredClone(resolvedParams));
  } catch (err) {
    if (err instanceof TemplateError) throw err;
    throw new TemplateError("TEMPLATE_RUNTIME_ERROR", `Template compile() threw: ${err.message}`);
  }

  if (isThenable(compiled)) {
    throw new TemplateError("TEMPLATE_ASYNC_FORBIDDEN", "Template compile() returned a Promise; must be synchronous");
  }
  assertPureJson(compiled, "compiled");
  if (!isPlainObject(compiled)) {
    throw new TemplateError("TEMPLATE_CONTRACT", "Template compile() must return a plain JSON object");
  }
  assertClosedKeys(compiled, COMPILED_KEYS, "compiled");

  if ("thresholds" in compiled && compiled.thresholds !== null) {
    if (!isPlainObject(compiled.thresholds)) {
      throw new TemplateError("TEMPLATE_CONTRACT", "compiled.thresholds must be a plain object");
    }
    assertClosedKeys(compiled.thresholds, THRESHOLD_KEYS, "compiled.thresholds");
    for (const numKey of ["zh_cps", "en_wpm", "max_shot_sec", "warn_shot_sec", "min_beat_sec"]) {
      if (numKey in compiled.thresholds) {
        const v = compiled.thresholds[numKey];
        if (typeof v !== "number" || !Number.isFinite(v) || v <= 0) {
          throw new TemplateError("TEMPLATE_CONTRACT", `compiled.thresholds.${numKey} must be a positive finite number`);
        }
      }
    }
    if (
      typeof compiled.thresholds.max_shot_sec === "number" &&
      typeof compiled.thresholds.warn_shot_sec === "number" &&
      compiled.thresholds.warn_shot_sec > compiled.thresholds.max_shot_sec
    ) {
      throw new TemplateError("TEMPLATE_CONTRACT", "compiled.thresholds.warn_shot_sec cannot exceed max_shot_sec");
    }
    if ("safe_zones" in compiled.thresholds && compiled.thresholds.safe_zones !== null) {
      validateSafeZonesThreshold(compiled.thresholds.safe_zones);
    }
  }

  if ("required_fields" in compiled) {
    if (!Array.isArray(compiled.required_fields)) {
      throw new TemplateError("TEMPLATE_CONTRACT", "compiled.required_fields must be an array of strings");
    }
    const seen = new Set();
    for (const field of compiled.required_fields) {
      if (!isNonEmptyString(field) || FORBIDDEN_PROTO_KEYS.has(field)) {
        throw new TemplateError("TEMPLATE_CONTRACT", `Invalid required_fields entry "${String(field)}"`);
      }
      if (seen.has(field)) {
        throw new TemplateError("TEMPLATE_CONTRACT", `Duplicate required_fields entry "${field}"`);
      }
      seen.add(field);
    }
  }

  return {
    meta: structuredClone(loaded.meta),
    params: structuredClone(resolvedParams),
    compiled: structuredClone(compiled),
  };
}

function validateFindingList(list, label) {
  if (!Array.isArray(list)) {
    throw new TemplateError("TEMPLATE_CONTRACT", `validate().${label} must be an array`);
  }
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (!isPlainObject(item)) {
      throw new TemplateError("TEMPLATE_CONTRACT", `validate().${label}[${i}] must be a plain object`);
    }
    assertClosedKeys(item, FINDING_KEYS, `validate().${label}[${i}]`);
    for (const k of FINDING_KEYS) {
      if (!isNonEmptyString(item[k])) {
        throw new TemplateError("TEMPLATE_CONTRACT", `validate().${label}[${i}].${k} must be a non-empty string`);
      }
    }
  }
}

export function runTemplateValidate(loaded, spec, compiled) {
  let result;
  try {
    result = loaded.validate(structuredClone(spec), structuredClone(compiled));
  } catch (err) {
    if (err instanceof TemplateError) throw err;
    throw new TemplateError("TEMPLATE_RUNTIME_ERROR", `Template validate() threw: ${err.message}`);
  }
  if (isThenable(result)) {
    throw new TemplateError("TEMPLATE_ASYNC_FORBIDDEN", "Template validate() returned a Promise; must be synchronous");
  }
  assertPureJson(result, "validateResult");
  if (!isPlainObject(result)) {
    throw new TemplateError("TEMPLATE_CONTRACT", "Template validate() must return a plain object { hardErrors, reviewRequired, advisories }");
  }
  assertClosedKeys(result, VALIDATE_KEYS, "validateResult");
  for (const key of VALIDATE_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(result, key)) {
      throw new TemplateError("TEMPLATE_CONTRACT", `Template validate() missing required key "${key}"`);
    }
    validateFindingList(result[key], key);
  }
  return structuredClone(result);
}

export function runTemplateRenderSection(loaded, spec, compiled) {
  if (typeof loaded.renderSection !== "function") {
    return null;
  }
  let output;
  try {
    output = loaded.renderSection(structuredClone(spec), structuredClone(compiled));
  } catch (err) {
    if (err instanceof TemplateError) throw err;
    throw new TemplateError("TEMPLATE_RUNTIME_ERROR", `Template renderSection() threw: ${err.message}`);
  }
  if (isThenable(output)) {
    throw new TemplateError("TEMPLATE_ASYNC_FORBIDDEN", "Template renderSection() returned a Promise; must be synchronous");
  }
  if (output === null) return null;
  if (typeof output !== "string") {
    throw new TemplateError("TEMPLATE_CONTRACT", "Template renderSection() must return a Markdown string or null");
  }
  return output;
}
