/** Import a decision file. Without --execute this command only reads the live status. */
import fs from 'node:fs';
import path from 'node:path';
import { launch, sleep } from './lib.mjs';
import { normText, reportCsvText, writeJson, writeTextAtomic } from './core.mjs';
import { loadUnfollowList } from './unfollow_list.mjs';
import { processUnfollow, verifyMain, readRegistry } from './unfollow-action.mjs';

const args = process.argv.slice(2);
function option(name, fallback) {
  const index = args.indexOf(name);
  if (index >= 0) {
    if (!args[index + 1] || args[index + 1].startsWith('--')) throw new Error(name + ' 缺少参数值');
    return args[index + 1];
  }
  return args.find((arg) => arg.startsWith(name + '='))?.slice(name.length + 1) ?? fallback;
}
function numberOption(name, fallback) {
  const raw = option(name, null);
  if (raw == null) return fallback;
  const n = Number(raw);
  if (!Number.isSafeInteger(n) || n < 1) throw new Error(name + ' 必须为正整数');
  return n;
}
const LIST = option('--list', '');
const EXECUTE = args.includes('--execute');
const LIMIT = numberOption('--limit', 0);

const STATE = option('--state', 'data/unfollow_state.json');
const REPORT = option('--report', EXECUTE ? 'data/unfollow_report.csv' : 'data/unfollow_dry_report.csv');

if (!LIST) { console.error('用法: node scripts/batch_unfollow.mjs --list <清单csv> [--execute] [--limit N]'); process.exit(1); }

let rawState = null;
if (EXECUTE && fs.existsSync(STATE)) {
  try {
    rawState = JSON.parse(fs.readFileSync(STATE, 'utf8'));
    if (!rawState || typeof rawState !== 'object' || Array.isArray(rawState)) throw new Error('invalid');
  } catch {
    throw new Error('断点状态文件格式损坏，请检查或清理后重试：' + STATE);
  }
}
const listPath = path.resolve(LIST);
const sameList = Boolean(rawState?.listFile) && (process.platform === 'win32'
  ? String(rawState.listFile).toLowerCase() === listPath.toLowerCase()
  : rawState.listFile === listPath);
const state = sameList ? {
  done: rawState?.done && typeof rawState.done === 'object' && !Array.isArray(rawState.done) ? rawState.done : {},
  skipped: rawState?.skipped && typeof rawState.skipped === 'object' && !Array.isArray(rawState.skipped) ? rawState.skipped : {},
  failed: rawState?.failed && typeof rawState.failed === 'object' && !Array.isArray(rawState.failed) ? rawState.failed : {},
  listFile: listPath,
} : { done: {}, skipped: {}, failed: {}, listFile: listPath };
const completedIds = EXECUTE && !args.includes('--rerun-done') && sameList
  ? new Set([...Object.keys(state.done), ...Object.keys(state.skipped)])
  : null;
const list = loadUnfollowList(LIST, LIMIT, { completedIds });
const items = list.items;
console.log(
  '清单总行数 ' + list.total + ' | 重复 ' + list.duplicate + ' | 标记保留跳过 ' + list.excluded + ' 条' +
  (list.completed ? ' | 已完成跳过 ' + list.completed + ' 条' : '') + ' | 待处理 ' + items.length + ' 条'
);
if (args.includes('--preview')) {
  for (const item of items) console.log(item.nickname + '　' + item.douyin_id);
  process.exit(0);
}
if (!items.length) { console.log('当前名单没有可处理账号'); process.exit(0); }
if (EXECUTE && items.some((item) => !normText(item.nickname) || !String(item.douyin_id || '').trim())) throw new Error('执行名单中有空的昵称或抖音号');

function toReportCsv(rows) {
  const cols = ['昵称', '抖音号', 'sec_uid', '结果', '说明'];
  return reportCsvText(cols, rows.map((r) => [r.nickname, r.douyin_id, r.sec_uid, r.result, r.detail]));
}

if (EXECUTE) readRegistry();
const report = [];
fs.mkdirSync(path.dirname(REPORT), { recursive: true });
const m = await launch('main', { background: true });
try {
  await verifyMain(m.page);
  for (const item of items) {
    const { code, detail } = await processUnfollow(m.page, item, { execute: EXECUTE });
    report.push({ ...item, result: code === 'done' ? '取关成功' : code === 'absent' ? '本就未关注' : detail, detail });
    if (report.length % 10 === 0) writeTextAtomic(REPORT, toReportCsv(report));
    if (EXECUTE) {
      for (const key of ['done', 'skipped', 'failed']) delete state[key][item.sec_uid];
      const key = code === 'done' ? 'done' : code === 'absent' ? 'skipped' : 'failed';
      state[key][item.sec_uid] = code === 'done' ? new Date().toISOString() : detail;
      writeJson(STATE, state);
      await sleep(1500);
    }
    console.log(report.length + '/' + items.length + ' ' + detail);
    if (code === 'failed') process.exitCode = 1;
  }
} finally {
  if (report.length > 0) writeTextAtomic(REPORT, toReportCsv(report));
  await m.context.close().catch(() => {});
}
