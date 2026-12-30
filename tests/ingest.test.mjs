import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  IngestError,
  parseCsv,
  parseMdTable,
  parseSrt,
  ingestContent,
  ingestFile,
} from '../skills/turbo-studio/scripts/lib/ingest.mjs';
import { lockHash } from '../skills/turbo-studio/scripts/lib/hashes.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const CLI_PATH = path.join(REPO_ROOT, 'skills', 'turbo-studio', 'scripts', 'turbo-studio.mjs');
const RAW_DIR = path.join(__dirname, 'fixtures', 'raw');

const tempDirs = [];

function makeTempDir(prefix = 'ts-ingest-') {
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

function runCli(args = []) {
  try {
    const stdout = execFileSync(process.execPath, [CLI_PATH, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    return { status: 0, stdout, stderr: '' };
  } catch (err) {
    return {
      status: typeof err.status === 'number' ? err.status : 1,
      stdout: typeof err.stdout === 'string' ? err.stdout : '',
      stderr: typeof err.stderr === 'string' ? err.stderr : '',
    };
  }
}

describe('ingest: all 5 raw input fixture formats', () => {
  it('ingests raw CSV fixture with quoted commas, stage cues, silent row, and authentic baseline_hash', () => {
    const file = path.join(RAW_DIR, 'bicycle-spoke-script.csv');
    const { format, locked_source } = ingestFile(file);
    assert.equal(format, 'csv');
    assert.equal(locked_source.source_file, 'bicycle-spoke-script.csv');
    assert.equal(locked_source.check_locked_copy, false);
    assert.equal(locked_source.rows.length, 5);
    assert.equal(locked_source.rows[0].row_id, '1');
    assert.equal(locked_source.rows[0].duration_sec, 4);
    assert.match(locked_source.rows[0].text, /\[停顿\]/);
    assert.equal(locked_source.rows[2].text, ''); // silent row retained
    assert.equal(locked_source.rows[2].duration_sec, 3);
    assert.match(locked_source.rows[2].visual_note, /纯声画空镜/);
    assert.equal(locked_source.baseline_hash, lockHash(locked_source));
  });

  it('ingests raw Markdown table fixture with silent beat and visual notes', () => {
    const file = path.join(RAW_DIR, 'sourdough-ferment-script.md');
    const { format, locked_source } = ingestFile(file);
    assert.equal(format, 'md-table');
    assert.equal(locked_source.rows.length, 4);
    assert.equal(locked_source.rows[0].row_id, '1');
    assert.equal(locked_source.rows[1].duration_sec, 10);
    assert.equal(locked_source.rows[2].text, '');
    assert.equal(locked_source.rows[2].duration_sec, 3);
    assert.equal(locked_source.baseline_hash, lockHash(locked_source));
  });

  it('ingests raw SRT fixture preserving exact time windows and real silence gaps', () => {
    const file = path.join(RAW_DIR, 'lighthouse-lens-timed.srt');
    const { format, locked_source } = ingestFile(file);
    assert.equal(format, 'srt');
    assert.equal(locked_source.rows.length, 4);
    assert.deepEqual(
      locked_source.rows.map((r) => [r.row_id, r.start_sec, r.end_sec]),
      [
        ['R01', 1, 5.5],
        ['R02', 8.5, 14],
        ['R03', 17, 23.5],
        ['R04', 23.5, 26.5],
      ],
    );
    // Real silence gaps exist between R01->R02 (3.0s) and R02->R03 (3.0s)
    assert.equal(locked_source.rows[1].start_sec - locked_source.rows[0].end_sec, 3);
    assert.equal(locked_source.rows[2].start_sec - locked_source.rows[1].end_sec, 3);
  });

  it('ingests raw plain text fixture without persisting fake estimated durations', () => {
    const file = path.join(RAW_DIR, 'tea-roaster-narration.txt');
    const { format, locked_source } = ingestFile(file);
    assert.equal(format, 'text');
    assert.equal(locked_source.rows.length, 3);
    for (const row of locked_source.rows) {
      assert.equal('duration_sec' in row, false, 'Untimed plain text must not persist estimated duration_sec');
      assert.equal('start_sec' in row, false);
      assert.equal('end_sec' in row, false);
    }
  });

  it('ingests pre-extracted rows-json fixture (simulating upstream .xlsx normalization)', () => {
    const file = path.join(RAW_DIR, 'watchmaker-rows.rows.json');
    const { format, locked_source } = ingestFile(file);
    assert.equal(format, 'rows-json');
    assert.equal(locked_source.rows.length, 4);
    assert.equal(locked_source.rows[0].row_id, 'W01');
    assert.equal(locked_source.rows[0].duration_sec, 5);
    assert.match(locked_source.rows[0].translation, /blued hairspring/);
    assert.equal(locked_source.rows[2].text, ''); // silent row W03
    assert.equal(locked_source.rows[2].duration_sec, 3);
  });
});

describe('ingest: boundary cases, CRLF/BOM, RFC-4180 CSV, aliases, and timecodes', () => {
  it('handles UTF-8 BOM, CRLF line endings, quoted newlines, and escaped double quotes in RFC-4180 CSV', () => {
    const bomCrlfCsv =
      '\uFEFF编号,口播,视觉备注,时长（秒）\r\n' +
      'A1,"第一行含""双引号""与,逗号\r\n第二行换行","特写,镜头",6.5秒\r\n' +
      'A2,"收尾句","远景",3.5s\r\n';
    const parsedRows = parseCsv(bomCrlfCsv);
    assert.equal(parsedRows.length, 3);
    assert.equal(parsedRows[1][1], '第一行含"双引号"与,逗号\n第二行换行');

    const { format, locked_source } = ingestContent(bomCrlfCsv, { format: 'csv' });
    assert.equal(format, 'csv');
    assert.equal(locked_source.rows.length, 2);
    assert.equal(locked_source.rows[0].row_id, 'A1');
    assert.equal(locked_source.rows[0].text, '第一行含"双引号"与,逗号\n第二行换行');
    assert.equal(locked_source.rows[0].visual_note, '特写,镜头');
    assert.equal(locked_source.rows[0].duration_sec, 6.5);
    assert.equal(locked_source.rows[1].duration_sec, 3.5);
  });

  it('supports explicit --vo-col / --visual-col / --duration-col overrides and avoids bilingual column collision', () => {
    const customCsv =
      '行号,客户朗读栏,导演画面提示,目标拍长\n' +
      '1,"风从山口吹过。","低角广角拍草坡",4\n';
    assert.throws(
      () => ingestContent(customCsv, { format: 'csv' }),
      (err) => err instanceof IngestError && err.code === 'VO_COLUMN_NOT_FOUND',
    );
    const ok = ingestContent(customCsv, {
      format: 'csv',
      voCol: '客户朗读栏',
      visualCol: '导演画面提示',
      durationCol: '目标拍长',
    });
    assert.equal(ok.locked_source.rows[0].text, '风从山口吹过。');
    assert.equal(ok.locked_source.rows[0].visual_note, '低角广角拍草坡');
    assert.equal(ok.locked_source.rows[0].duration_sec, 4);

    // Bilingual table with voCol='en' and sibling 'zh' column must not map 'en' to both text and translation
    const bilingualCsv = 'id,en,zh\nR01,Hello harbor,你好港口\n';
    const biRes = ingestContent(bilingualCsv, { format: 'csv', voCol: 'en' });
    assert.equal(biRes.locked_source.rows[0].text, 'Hello harbor');
    assert.equal(biRes.locked_source.rows[0].translation, '你好港口');
  });

  it('parses Markdown tables with escaped pipes, preamble text, and timecode ranges', () => {
    const md = [
      '# Production Script',
      '',
      'Some introductory paragraph before the table.',
      '',
      '| Seq | Script | Scene | Timecode |',
      '| :--- | --- | --- | ---: |',
      '| S1 | Keep \\| pipe literal | Close on brass bell | 00:00:01.000 --> 00:00:04.500 |',
      '| S2 | Next beat | Pull back | 00:05.0 - 00:09.0 |',
      '',
      'Trailing notes outside table.',
    ].join('\r\n');

    const raw = parseMdTable(md);
    assert.equal(raw.length, 3);
    assert.equal(raw[1][1], 'Keep | pipe literal');

    const { format, locked_source } = ingestContent(md, { format: 'auto' });
    assert.equal(format, 'md-table');
    assert.equal(locked_source.rows.length, 2);
    assert.equal(locked_source.rows[0].text, 'Keep | pipe literal');
    assert.equal(locked_source.rows[0].start_sec, 1);
    assert.equal(locked_source.rows[0].end_sec, 4.5);
    assert.equal(locked_source.rows[1].start_sec, 5);
    assert.equal(locked_source.rows[1].end_sec, 9);
  });

  it('parses SRT with BOM, CRLF, dot milliseconds, and multi-line cue text', () => {
    const srt =
      '\uFEFF1\r\n00:00:00.500 --> 00:00:03.250\r\nFirst line\r\nSecond line\r\n\r\n' +
      '2\r\n00:01:02,000 --> 00:01:05,500\r\nMinute boundary cue\r\n';
    const rows = parseSrt(srt);
    assert.equal(rows.length, 2);
    assert.equal(rows[0].start_sec, 0.5);
    assert.equal(rows[0].end_sec, 3.25);
    assert.equal(rows[0].text, 'First line\nSecond line');
    assert.equal(rows[1].start_sec, 62);
    assert.equal(rows[1].end_sec, 65.5);
  });

  it('accepts rows-json as a bare array as well as { rows: [...] }', () => {
    const raw = JSON.stringify([
      { text: 'First row', start_sec: 0, end_sec: 4, duration_sec: 4 },
      { text: '', visual_note: 'Silent hold', start_sec: 4, end_sec: 7 },
    ]);
    const { format, locked_source } = ingestContent(raw, { format: 'rows-json' });
    assert.equal(format, 'rows-json');
    assert.equal(locked_source.rows.length, 2);
    assert.equal(locked_source.rows[0].row_id, 'R01');
    assert.equal(locked_source.rows[1].row_id, 'R02');
  });
});

describe('ingest: .xlsx rejection and malformed error inputs', () => {
  it('rejects .xlsx / .xls files AND renamed ZIP/OOXML binary archives with UNSUPPORTED_EXCEL (exit 2 via CLI)', () => {
    const tmp = makeTempDir('ts-xlsx-');
    const xlsxFile = path.join(tmp, 'client-script.xlsx');
    fs.writeFileSync(xlsxFile, Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]));

    assert.throws(
      () => ingestFile(xlsxFile),
      (err) => err instanceof IngestError && err.code === 'UNSUPPORTED_EXCEL',
    );

    // Renamed .xlsx masquerading as .csv must still be rejected via ZIP magic bytes
    const disguisedCsv = path.join(tmp, 'disguised.csv');
    fs.writeFileSync(disguisedCsv, Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x06, 0x00]));
    assert.throws(
      () => ingestFile(disguisedCsv),
      (err) => err instanceof IngestError && err.code === 'UNSUPPORTED_EXCEL',
    );

    // Verify CLI subprocess returns exit code 2 and JSON error envelope
    const cliRes = runCli(['ingest', xlsxFile, '--json']);
    assert.equal(cliRes.status, 2);
    const payload = JSON.parse(cliRes.stdout);
    assert.equal(payload.ok, false);
    assert.equal(payload.exitCode, 2);
    assert.equal(payload.error.code, 'UNSUPPORTED_EXCEL');
  });

  it('rejects malformed CSV, broken SRT, invalid timecodes, duplicate row_ids, and mismatched rows-json', () => {
    // Unclosed quote CSV
    assert.throws(
      () => ingestContent('id,vo\n1,"unclosed quote\n', { format: 'csv' }),
      (err) => err instanceof IngestError && err.code === 'MALFORMED_CSV',
    );

    // Broken SRT (end <= start and out-of-range seconds)
    assert.throws(
      () => parseSrt('1\n00:00:05,000 --> 00:00:03,000\nBackwards\n'),
      (err) => err instanceof IngestError && err.code === 'MALFORMED_SRT',
    );
    assert.throws(
      () => parseSrt('1\n00:00:65,000 --> 00:01:10,000\nBad seconds\n'),
      (err) => err instanceof IngestError && err.code === 'INVALID_TIMECODE',
    );

    // Duplicate row_id in CSV
    assert.throws(
      () => ingestContent('id,vo\nR1,One\nR1,Two\n', { format: 'csv' }),
      (err) => err instanceof IngestError && err.code === 'DUPLICATE_ROW_ID',
    );

    // Duration conflicting with start/end window in rows-json
    assert.throws(
      () => ingestContent(JSON.stringify([{ row_id: 'R1', text: 'Hi', start_sec: 0, end_sec: 4, duration_sec: 6 }]), { format: 'rows-json' }),
      (err) => err instanceof IngestError && err.code === 'INVALID_ROWS_JSON',
    );

    // Unpaired start_sec without end_sec in rows-json
    assert.throws(
      () => ingestContent(JSON.stringify([{ row_id: 'R1', text: 'Hi', start_sec: 0 }]), { format: 'rows-json' }),
      (err) => err instanceof IngestError && err.code === 'INVALID_ROWS_JSON',
    );

    // Empty input & invalid format
    assert.throws(
      () => ingestContent('   \r\n  ', { format: 'text' }),
      (err) => err instanceof IngestError && err.code === 'EMPTY_INPUT',
    );
    assert.throws(
      () => ingestContent('hello', { format: 'docx' }),
      (err) => err instanceof IngestError && err.code === 'INVALID_FORMAT',
    );
  });

  it('handles multi-table Markdown docs, <br> cell breaks, CSV spaces around quotes, 1-digit SRT hours, and HTML tags', () => {
    const multiMd = [
      '# Brief Header',
      '',
      '| 项目 | 平台 | 时长 |',
      '| --- | --- | --- |',
      '| 极静轴 V2 | 小红书 | 25s |',
      '',
      '## 正式分镜脚本',
      '',
      '| 行号 | 口播正文 | 画面备注 | 时长 |',
      '| --- | --- | --- | --- |',
      '| R1 | 第一句。<br>第二句。 | 台灯键盘特写 | 6s |',
    ].join('\n');
    const mdRes = ingestContent(multiMd, { format: 'md-table', voCol: '口播正文' });
    assert.equal(mdRes.locked_source.rows.length, 1);
    assert.equal(mdRes.locked_source.rows[0].text, '第一句。\n第二句。');
    assert.equal(mdRes.locked_source.rows[0].visual_note, '台灯键盘特写');

    const spacedCsv = 'id, vo, duration\nR01, "Hello, world" , 4s\n';
    const csvRes = ingestContent(spacedCsv, { format: 'csv' });
    assert.equal(csvRes.locked_source.rows[0].text, 'Hello, world');
    assert.equal(csvRes.locked_source.rows[0].duration_sec, 4);

    const srt = '1\n0:00:01,000 --> 0:00:04,50\n<i>Whispered</i> {\\an8}line\n';
    const srtRes = ingestContent(srt, { format: 'auto' });
    assert.equal(srtRes.format, 'srt');
    assert.equal(srtRes.locked_source.rows[0].text, 'Whispered line');
    assert.equal(srtRes.locked_source.rows[0].start_sec, 1);
    assert.equal(srtRes.locked_source.rows[0].end_sec, 4.5);
  });

  it('rejects non-UTF8 (GBK), UTF-16, OLE2 .xls binaries, and mid-text invisible Unicode at ingest', () => {
    const tmp = makeTempDir('ts-enc-');

    const gbkFile = path.join(tmp, 'gbk.csv');
    fs.writeFileSync(
      gbkFile,
      Buffer.concat([Buffer.from('id,vo\r\n1,', 'ascii'), Buffer.from([0xb2, 0xe2, 0xca, 0xd4]), Buffer.from('\r\n')]),
    );
    assert.throws(
      () => ingestFile(gbkFile),
      (err) => err instanceof IngestError && err.code === 'INVALID_ENCODING',
    );

    const utf16File = path.join(tmp, 'utf16.csv');
    fs.writeFileSync(utf16File, Buffer.from([0xff, 0xfe, 0x69, 0x00, 0x64, 0x00]));
    assert.throws(
      () => ingestFile(utf16File),
      (err) => err instanceof IngestError && err.code === 'INVALID_ENCODING',
    );

    const ole2File = path.join(tmp, 'disguised-xls.csv');
    fs.writeFileSync(ole2File, Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0x00]));
    assert.throws(
      () => ingestFile(ole2File),
      (err) => err instanceof IngestError && err.code === 'UNSUPPORTED_EXCEL',
    );

    assert.throws(
      () => ingestContent('正常旁白\u200B零宽空格', { format: 'text' }),
      (err) => err instanceof IngestError && err.code === 'INVISIBLE_UNICODE',
    );
  });

  it('refuses --out overwriting the input file via CLI (exit 2)', () => {
    const tmp = makeTempDir('ts-ingest-ow-');
    const txtPath = path.join(tmp, 'notes.txt');
    fs.writeFileSync(txtPath, '第一句旁白。\n\n第二句旁白。\n', 'utf8');

    const res = runCli(['ingest', txtPath, '--out', txtPath, '--json']);
    assert.equal(res.status, 2);
    const data = JSON.parse(res.stdout);
    assert.equal(data.error.code, 'OUTPUT_OVERWRITES_INPUT');
  });
});
