import { lockHash, lockStatus, normalizeLockedText } from "./hashes.mjs";

const EPS = 1e-6;

function findFirstDiffContext(expected, actual) {
  const len = Math.min(expected.length, actual.length);
  let pos = 0;
  while (pos < len && expected[pos] === actual[pos]) pos++;
  const expSlice = expected.slice(Math.max(0, pos - 8), pos + 16);
  const actSlice = actual.slice(Math.max(0, pos - 8), pos + 16);
  return { pos, expSlice, actSlice };
}

// Keep Latin words and decimal literals atomic. Only a pause at an actual
// interior edit point may differ. No blanket punctuation or whitespace erasure.
function stitched(parts) {
  const tokens = [];
  const cuts = new Set();
  for (const part of parts) {
    const clean = normalizeLockedText(part);
    if (!clean) continue;
    if (tokens.length) cuts.add(tokens.length);
    for (const token of clean.match(/[A-Za-z]+(?:['’-][A-Za-z]+)*|\d+(?:[.,]\d+)*|[^\s]/gu)) tokens.push(token);
  }
  return { tokens, cuts };
}

function sameCopy(source, spoken) {
  const a = stitched(source);
  const b = stitched(spoken);
  const pause = t => /^[，,。.!！？?；;、]$/u.test(t);
  let i = 0, j = 0;
  while (i < a.tokens.length || j < b.tokens.length) {
    const left = a.tokens[i], right = b.tokens[j];
    if (left === right) { i++; j++; continue; }
    if (!i || !j || !left || !right) return false;
    const p = pause(left), q = pause(right);
    if (!(p || q) || !(a.cuts.has(i + Number(p)) || b.cuts.has(j + Number(q)))) return false;
    if (p) i++;
    if (q) j++;
  }
  return true;
}

export function validateLockedSource(spec) {
  const hardErrors = [];
  const advisories = [];
  const rowGroups = [];

  if (!spec || spec.entry_mode !== "from_script") {
    return { hardErrors, advisories, rowGroups };
  }

  const ls = spec.locked_source;
  if (!ls || typeof ls !== "object" || !Array.isArray(ls.rows) || ls.rows.length === 0) {
    return { hardErrors, advisories, rowGroups };
  }
  if (ls.rows.some(row => !row || typeof row !== "object")) return { hardErrors, advisories, rowGroups };
  const shots = Array.isArray(spec.shots) ? spec.shots : [];
  if (shots.length === 0) {
    return { hardErrors, advisories, rowGroups };
  }

  // 1. BASELINE hash verification
  const status = lockStatus(ls);
  if (status === "legacy") {
    advisories.push({ rule_id: "LEGACY_LOCK", target: "locked_source.baseline_hash",
      message: "Old hash excludes translations. Check source translations and use stamp --refresh-lock --reason to protect them." });
  } else if (status === "mismatch") {
    hardErrors.push({
      rule_id: "BASELINE",
      target: "locked_source.baseline_hash",
      message: `locked_source.baseline_hash mismatch (expected ${lockHash(ls).slice(0, 12)}..., got ${String(ls.baseline_hash ?? "null").slice(0, 12)}...). Run "stamp --refresh-lock --reason <why>" only after explicit user consent.`,
    });
  }

  // 2. ROW_MAP ordered contiguous coverage across all source rows (including silent rows)
  const rowIndexById = new Map();
  ls.rows.forEach((row, idx) => {
    if (typeof row?.row_id === "string") {
      rowIndexById.set(row.row_id, idx);
    }
  });

  let rowMapValid = true;
  const shotRanges = []; // { shotIdx, firstIdx, lastIdx, rowIds }

  for (let i = 0; i < shots.length; i++) {
    const shot = shots[i];
    const sp = `shots[${i}]`;
    const isPureSilentShot =
      shot?.voiceover === null &&
      (!Array.isArray(shot?.dialogue) || shot.dialogue.length === 0);
    const hasEmptyRowIds =
      shot?.source_row_ids === undefined ||
      (Array.isArray(shot?.source_row_ids) && shot.source_row_ids.length === 0);

    if (hasEmptyRowIds) {
      if (isPureSilentShot) {
        continue;
      }
      rowMapValid = false;
      hardErrors.push({
        rule_id: "ROW_MAP",
        target: `${sp}.source_row_ids`,
        message: 'Every spoken shot in "from_script" mode must declare non-empty source_row_ids',
      });
      continue;
    }

    if (!Array.isArray(shot?.source_row_ids)) {
      rowMapValid = false;
      hardErrors.push({
        rule_id: "ROW_MAP",
        target: `${sp}.source_row_ids`,
        message: 'source_row_ids must be an array of locked_source row_id strings',
      });
      continue;
    }

    const indices = [];
    const localSeen = new Set();
    let localOk = true;
    for (const rid of shot.source_row_ids) {
      if (!rowIndexById.has(rid)) {
        localOk = false;
        rowMapValid = false;
        hardErrors.push({
          rule_id: "ROW_MAP",
          target: `${sp}.source_row_ids`,
          message: `Unknown locked_source row_id "${rid}"`,
        });
        continue;
      }
      if (localSeen.has(rid)) {
        localOk = false;
        rowMapValid = false;
        hardErrors.push({
          rule_id: "ROW_MAP",
          target: `${sp}.source_row_ids`,
          message: `Duplicate row_id "${rid}" within ${sp}.source_row_ids`,
        });
        continue;
      }
      localSeen.add(rid);
      indices.push(rowIndexById.get(rid));
    }

    if (localOk) {
      for (let k = 1; k < indices.length; k++) {
        if (indices[k] !== indices[k - 1] + 1) {
          localOk = false;
          rowMapValid = false;
          hardErrors.push({
            rule_id: "ROW_MAP",
            target: `${sp}.source_row_ids`,
            message: `source_row_ids [${shot.source_row_ids.join(", ")}] must be contiguous and in source order`,
          });
          break;
        }
      }
    }

    // Validate optional voiceover.source_row_ids is an ordered subset of shot.source_row_ids
    if (localOk && shot.voiceover && Array.isArray(shot.voiceover.source_row_ids)) {
      const voRids = shot.voiceover.source_row_ids;
      let prevPos = -1;
      for (const rid of voRids) {
        const pos = shot.source_row_ids.indexOf(rid);
        if (pos === -1 || pos <= prevPos) {
          rowMapValid = false;
          hardErrors.push({
            rule_id: "ROW_MAP",
            target: `${sp}.voiceover.source_row_ids`,
            message: `voiceover.source_row_ids [${voRids.join(", ")}] must be an ordered subset of ${sp}.source_row_ids`,
          });
          break;
        }
        prevPos = pos;
      }
    }

    if (localOk) {
      shotRanges.push({
        shotIdx: i,
        firstIdx: indices[0],
        lastIdx: indices[indices.length - 1],
        rowIds: shot.source_row_ids,
      });
    }
  }

  if (rowMapValid && shotRanges.length === 0) {
    rowMapValid = false;
    hardErrors.push({
      rule_id: "ROW_MAP",
      target: "shots[0].source_row_ids",
      message: 'At least one shot in "from_script" mode must map locked_source rows via source_row_ids',
    });
  }

  if (rowMapValid && shotRanges.length > 0) {
    if (shotRanges[0].firstIdx !== 0) {
      rowMapValid = false;
      hardErrors.push({
        rule_id: "ROW_MAP",
        target: `shots[${shotRanges[0].shotIdx}].source_row_ids`,
        message: `First mapped shot must start at first locked_source row "${ls.rows[0].row_id}"`,
      });
    }
    for (let i = 1; i < shotRanges.length; i++) {
      const prev = shotRanges[i - 1];
      const cur = shotRanges[i];
      if (cur.firstIdx !== prev.lastIdx && cur.firstIdx !== prev.lastIdx + 1) {
        rowMapValid = false;
        hardErrors.push({
          rule_id: "ROW_MAP",
          target: `shots[${cur.shotIdx}].source_row_ids`,
          message: `Non-contiguous source_row_ids transition from "${ls.rows[prev.lastIdx].row_id}" to "${ls.rows[cur.firstIdx].row_id}"`,
        });
      }
    }
    const lastRange = shotRanges[shotRanges.length - 1];
    if (lastRange.lastIdx !== ls.rows.length - 1) {
      rowMapValid = false;
      hardErrors.push({
        rule_id: "ROW_MAP",
        target: `shots[${lastRange.shotIdx}].source_row_ids`,
        message: `Last mapped shot must cover through final locked_source row "${ls.rows[ls.rows.length - 1].row_id}"`,
      });
    }
  }

  if (!rowMapValid || shotRanges.length === 0) {
    return { hardErrors, advisories, rowGroups };
  }

  // Partition into minimal connected row-groups (supporting 1-to-1, 1-row-to-N-shots, N-rows-to-1-shot, and carryover)
  let currentGroup = {
    rowStart: shotRanges[0].firstIdx,
    rowEnd: shotRanges[0].lastIdx,
    shotIndices: [shotRanges[0].shotIdx],
  };
  const groups = [currentGroup];
  for (let i = 1; i < shotRanges.length; i++) {
    const cur = shotRanges[i];
    if (cur.firstIdx <= currentGroup.rowEnd) {
      currentGroup.rowEnd = Math.max(currentGroup.rowEnd, cur.lastIdx);
      currentGroup.shotIndices.push(cur.shotIdx);
    } else {
      currentGroup = {
        rowStart: cur.firstIdx,
        rowEnd: cur.lastIdx,
        shotIndices: [cur.shotIdx],
      };
      groups.push(currentGroup);
    }
  }

  // Precompute cumulative shot windows
  const shotWindows = [];
  let cursor = 0;
  for (let i = 0; i < shots.length; i++) {
    const dur = typeof shots[i]?.duration_sec === "number" && Number.isFinite(shots[i].duration_sec)
      ? shots[i].duration_sec
      : 0;
    shotWindows.push({ start: cursor, end: cursor + dur, dur });
    cursor += dur;
  }

  // Precompute per-row normalized text and per-shot effective VO row attribution
  const normalizedRowTexts = ls.rows.map((r) => normalizeLockedText(r.text));
  const voRowIndicesByShot = new Map(); // shotIdx -> number[]
  const voShotsByRowIdx = new Map(); // rowIdx -> number[]

  for (const sr of shotRanges) {
    const shot = shots[sr.shotIdx];
    const vo = shot?.voiceover;
    if (!vo || typeof vo !== "object") continue;
    const normVo = normalizeLockedText(vo.text ?? "");
    const effectiveRids = Array.isArray(vo.source_row_ids) && vo.source_row_ids.length > 0
      ? vo.source_row_ids
      : sr.rowIds;
    const rIndices = effectiveRids.map((rid) => rowIndexById.get(rid)).filter((x) => x !== undefined);

    if (rIndices.length > 0 && rIndices.every((rIdx) => normalizedRowTexts[rIdx] === "")) {
      hardErrors.push({
        rule_id: "VERBATIM",
        target: `shots[${sr.shotIdx}].voiceover`,
        message: `Silent locked_source row(s) [${effectiveRids.join(", ")}] cannot carry spoken voiceover ("${String(vo.text ?? "").slice(0, 24)}")`,
      });
      continue;
    }

    if (normVo !== "") {
      voRowIndicesByShot.set(sr.shotIdx, rIndices);
      for (const rIdx of rIndices) {
        if (!voShotsByRowIdx.has(rIdx)) voShotsByRowIdx.set(rIdx, []);
        voShotsByRowIdx.get(rIdx).push(sr.shotIdx);
      }
    }
  }

  // Every non-silent locked row must be attributed to at least one voiceover-bearing shot
  const uncoveredVoRowIds = [];
  for (let rIdx = 0; rIdx < ls.rows.length; rIdx++) {
    if (normalizedRowTexts[rIdx] !== "" && !voShotsByRowIdx.has(rIdx)) {
      uncoveredVoRowIds.push(ls.rows[rIdx].row_id);
    }
  }
  if (uncoveredVoRowIds.length > 0) {
    const firstMissingRowId = uncoveredVoRowIds[0];
    const mappedShot = shotRanges.find((sr) => sr.rowIds.includes(firstMissingRowId));
    hardErrors.push({
      rule_id: "VERBATIM",
      target: mappedShot ? `shots[${mappedShot.shotIdx}].voiceover` : "shots[0].voiceover",
      message: `Non-silent locked_source row(s) [${uncoveredVoRowIds.join(", ")}] have no spoken voiceover on their mapped shot(s)`,
    });
  }

  // Fine-grained VERBATIM check partitioned strictly across voiceover-bearing shots (prevents cross-row bleed via silent overlap)
  if (uncoveredVoRowIds.length === 0) {
    const voRanges = [];
    for (const [sIdx, rIndices] of voRowIndicesByShot.entries()) {
      const nonSilent = rIndices.filter((rIdx) => normalizedRowTexts[rIdx] !== "");
      if (nonSilent.length > 0) {
        voRanges.push({
          shotIdx: sIdx,
          firstIdx: Math.min(...nonSilent),
          lastIdx: Math.max(...nonSilent),
        });
      }
    }
    if (voRanges.length > 0) {
      let curVoGroup = {
        rowStart: voRanges[0].firstIdx,
        rowEnd: voRanges[0].lastIdx,
        shotIndices: [voRanges[0].shotIdx],
      };
      const voGroups = [curVoGroup];
      for (let i = 1; i < voRanges.length; i++) {
        const cur = voRanges[i];
        if (cur.firstIdx <= curVoGroup.rowEnd) {
          curVoGroup.rowEnd = Math.max(curVoGroup.rowEnd, cur.lastIdx);
          curVoGroup.shotIndices.push(cur.shotIdx);
        } else {
          curVoGroup = {
            rowStart: cur.firstIdx,
            rowEnd: cur.lastIdx,
            shotIndices: [cur.shotIdx],
          };
          voGroups.push(curVoGroup);
        }
      }

      for (const vg of voGroups) {
        const vgRows = ls.rows.slice(vg.rowStart, vg.rowEnd + 1);
        const voices = vg.shotIndices.map(i => shots[i].voiceover);
        const target = vg.shotIndices.length === 1
          ? `shots[${vg.shotIndices[0]}].voiceover`
          : `shots[${vg.shotIndices[0]}..${vg.shotIndices.at(-1)}].voiceover`;
        const fields = ["text"];
        if (spec.language === "bilingual" && vgRows.some(r => normalizeLockedText(r.translation))) {
          fields.push("translation");
        }
        for (const field of fields) {
          const source = vgRows.map(r => r[field]);
          const spoken = voices.map(v => v[field]);
          if (sameCopy(source, spoken)) continue;
          const diff = findFirstDiffContext(source.map(normalizeLockedText).join(" "), spoken.map(normalizeLockedText).join(" "));
          hardErrors.push({
            rule_id: "VERBATIM",
            target: field === "text" ? target : `${target}.translation`,
            message: `Locked ${field} mismatch for row(s) [${vgRows.map(r => r.row_id).join(", ")}] near char ${diff.pos}: expected "${diff.expSlice}", got "${diff.actSlice}". Check word boundaries and separate rows with missing translations.`,
          });
        }
      }
    }
  }

  // 3. VERBATIM stitching & 4. SOURCE_TIME verification per connected group
  for (const g of groups) {
    const rowsInGroup = ls.rows.slice(g.rowStart, g.rowEnd + 1);
    const rowIds = rowsInGroup.map((r) => r.row_id);
    const expectedText = rowsInGroup.map((r) => normalizeLockedText(r.text)).join("");
    const actualText = g.shotIndices
      .map((sIdx) => normalizeLockedText(shots[sIdx]?.voiceover?.text ?? ""))
      .join("");

    rowGroups.push({
      rowIds,
      shotIndices: g.shotIndices,
      expectedText,
      actualText,
    });

    const firstShotIdx = g.shotIndices[0];
    const lastShotIdx = g.shotIndices[g.shotIndices.length - 1];
    // SOURCE_TIME: check per-row timestamp windows and ensure spoken VO shots overlap real row window
    for (let rIdx = g.rowStart; rIdx <= g.rowEnd; rIdx++) {
      const row = ls.rows[rIdx];
      if (typeof row.start_sec === "number" && typeof row.end_sec === "number") {
        const coveringShotIndices = g.shotIndices.filter((sIdx) =>
          Array.isArray(shots[sIdx].source_row_ids) && shots[sIdx].source_row_ids.includes(row.row_id),
        );
        if (coveringShotIndices.length > 0) {
          const winStart = shotWindows[coveringShotIndices[0]].start;
          const winEnd = shotWindows[coveringShotIndices[coveringShotIndices.length - 1]].end;
          if (winStart > row.start_sec + EPS || winEnd < row.end_sec - EPS) {
            hardErrors.push({
              rule_id: "SOURCE_TIME",
              target: coveringShotIndices.length === 1
                ? `shots[${coveringShotIndices[0]}]`
                : `shots[${coveringShotIndices[0]}..${coveringShotIndices[coveringShotIndices.length - 1]}]`,
              message: `Shot window [${winStart.toFixed(3)}s, ${winEnd.toFixed(3)}s] fails to cover locked row "${row.row_id}" timecode [${row.start_sec.toFixed(3)}s, ${row.end_sec.toFixed(3)}s]`,
            });
          }
        }

        const voShots = voShotsByRowIdx.get(rIdx) ?? [];
        if (normalizedRowTexts[rIdx] !== "" && voShots.length > 0) {
          const anyOverlaps = voShots.some((sIdx) => {
            const vo = shots[sIdx]?.voiceover;
            const vStart = typeof vo?.start_sec === "number" ? vo.start_sec : shotWindows[sIdx].start;
            const vEnd = typeof vo?.end_sec === "number" ? vo.end_sec : shotWindows[sIdx].end;
            return Math.min(vEnd, row.end_sec) - Math.max(vStart, row.start_sec) > EPS;
          });
          if (!anyOverlaps) {
            const sIdx = voShots[0];
            hardErrors.push({
              rule_id: "SOURCE_TIME",
              target: `shots[${sIdx}].voiceover`,
              message: `Spoken voiceover shot [${shotWindows[sIdx].start.toFixed(3)}s, ${shotWindows[sIdx].end.toFixed(3)}s] does not overlap locked row "${row.row_id}" timecode [${row.start_sec.toFixed(3)}s, ${row.end_sec.toFixed(3)}s]`,
            });
          }
        }
      }
    }

    // If all rows in group have start_sec/end_sec, check explicit VO timestamps stay inside row window
    const allHaveTimestamps = rowsInGroup.every(
      (r) => typeof r.start_sec === "number" && typeof r.end_sec === "number",
    );
    if (allHaveTimestamps) {
      const groupRowStart = Math.min(...rowsInGroup.map((r) => r.start_sec));
      const groupRowEnd = Math.max(...rowsInGroup.map((r) => r.end_sec));
      for (const sIdx of g.shotIndices) {
        const vo = shots[sIdx]?.voiceover;
        if (vo && typeof vo.start_sec === "number" && typeof vo.end_sec === "number") {
          if (vo.start_sec < groupRowStart - EPS || vo.end_sec > groupRowEnd + EPS) {
            hardErrors.push({
              rule_id: "SOURCE_TIME",
              target: `shots[${sIdx}].voiceover`,
              message: `Voiceover window [${vo.start_sec.toFixed(3)}s, ${vo.end_sec.toFixed(3)}s] falls outside locked source window [${groupRowStart.toFixed(3)}s, ${groupRowEnd.toFixed(3)}s] for [${rowIds.join(", ")}]`,
            });
          }
        }
      }
    }

    // Real windows above are always binding. Untimed rows only contribute
    // a lower bound in mixed groups, since their neighbours can take the rest.
    const untimed = rowsInGroup.filter(r => r.start_sec === undefined);
    if (!untimed.some(r => typeof r.duration_sec === "number")) continue;
    const actual = g.shotIndices.reduce((sum, i) => sum + shotWindows[i].dur, 0);
    const planned = rowsInGroup.reduce((sum, r) => sum +
      (r.start_sec === undefined ? r.duration_sec ?? 0 : r.end_sec - r.start_sec), 0);
    const exact = rowsInGroup.every(r => r.start_sec === undefined && r.duration_sec !== undefined);
    const delta = exact ? Math.abs(actual - planned) : planned - actual;
    const strict = ls.duration_policy === "strict";
    if (delta > (strict ? 0 : 0.5) + EPS) {
      (strict ? hardErrors : advisories).push({
        rule_id: "SOURCE_TIME",
        target: firstShotIdx === lastShotIdx ? `shots[${firstShotIdx}]` : `shots[${firstShotIdx}..${lastShotIdx}]`,
        message: `Mapped ${actual.toFixed(3)}s vs ${strict ? "strict" : "reference"} ${exact ? "" : "minimum "}${planned.toFixed(3)}s for [${rowIds.join(", ")}].`,
      });
    }
  }

  return { hardErrors, advisories, rowGroups };
}
