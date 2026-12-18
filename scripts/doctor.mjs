/**
 * doctor.mjs — 项目自检（只读, 不改任何数据）
 *  用法: node run.mjs check [--browser]
 *  检查: 环境 / 核心数据完整性 / 画廊产物与功能标记 / 脚本集合 / 交叉对账
 *  退出码: 0 全通过(可含 WARN), 1 有 FAIL
 */
import fs from 'node:fs';
import path from 'node:path';
import { initialize } from './local-state.mjs';
initialize();
import { CHROME, PROJ, DATA } from './lib.mjs';

import { galleryPayload, isLedgerHeld, isLedgerPending, parseCsv, snapshotTime, staleAtSnapshot, writeTextAtomic } from './core.mjs';

const results = [];
const add = (level, name, detail) => results.push({ level, name, detail });
const j = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } };

// ---------- 1. 环境 ----------
add(fs.existsSync(CHROME) ? 'PASS' : 'FAIL', 'Chrome 可执行', CHROME);
const nodeMajor = Number(process.versions.node.split('.')[0]);
add(nodeMajor >= 20 ? 'PASS' : 'FAIL', 'Node 运行时', `${process.version} (要求 >=20)`);
const validBindings = {};
for (const a of ['main', 'alt']) {
  const p = path.join(PROJ, 'profiles', a);
  const bindFile = path.join(DATA, 'account.' + a + '.json');
  if (!fs.existsSync(bindFile)) {
    add('WARN', a + ' 账号绑定', a === 'alt' ? '未绑定（仅双账号迁移需要）' : '请先运行账号设置');
    continue;
  }
  const bound = j(bindFile);
  const valid = Boolean(
    bound &&
      typeof bound === 'object' &&
      !Array.isArray(bound) &&
      typeof bound.sec_uid === 'string' &&
      bound.sec_uid.trim() &&
      typeof bound.short_id === 'string' &&
      bound.short_id.trim()
  );
  if (!valid) {
    add('FAIL', a + ' 账号绑定', '绑定文件损坏或缺少账号标识');
    continue;
  }
  validBindings[a] = bound;
  if (fs.existsSync(p)) add('PASS', a + ' 账号绑定', '已绑定');
  else add('WARN', a + ' 账号绑定', '已绑定但缺少浏览器目录 profiles/' + a);
}
if (validBindings.main && validBindings.alt && validBindings.main.sec_uid === validBindings.alt.sec_uid) {
  add('FAIL', '账号角色隔离', 'main 与 alt 不能绑定同一账号');
}

// ---------- 2. 核心数据 ----------
const ledger = j(path.join(DATA, 'ledger.json'));
if (Array.isArray(ledger)) {
  const idxs = ledger.map((r) => r?.idx).filter((n) => Number.isInteger(n));
  const dup = ledger.length - new Set(idxs).size;
  const dupSec = ledger.length - new Set(ledger.map((r) => r?.sec_uid).filter(Boolean)).size;
  const badRows = ledger.filter((r) => !r || typeof r !== 'object' || !r.sec_uid || !r.idx).length;
  add(dup === 0 && dupSec === 0 && badRows === 0 ? 'PASS' : 'FAIL', '台账 ledger.json',
    `${ledger.length} 条, 重复idx ${dup}, 重复账号 ${dupSec}, 缺字段 ${badRows}, 最大idx ${idxs.reduce((m, x) => (x > m ? x : m), 0)}`);
  const pending = ledger.filter(isLedgerPending);
  const held = ledger.filter(isLedgerHeld);
  const heldNote = held.length ? ` (另有 ${held.length} 条受限/挂起)` : '';
  add(pending.length === 0 ? 'PASS' : 'WARN', '台账待处理', `${pending.length} 条未完成${heldNote}`);
} else add('FAIL', '台账 ledger.json', '缺失或解析失败');

const reg = j(path.join(DATA, 'unfollow_registry.json'));
if (reg && reg.entries && typeof reg.entries === 'object' && !Array.isArray(reg.entries)) {
  const n = Object.keys(reg.entries).length;
  const alerts = Array.isArray(reg.refollow_alerts) ? reg.refollow_alerts.length : 0;
  add(alerts > 0 ? 'WARN' : 'PASS', '已取关登记表', alerts > 0 ? `${n} 人 (疑似重新关注 ${alerts} 人)` : `${n} 人`);
} else add('FAIL', '已取关登记表', 'unfollow_registry.json 缺失或格式错误');

const keep = j(path.join(DATA, 'user_keep_list.json'));
add(Array.isArray(keep?.keeps) ? 'PASS' : 'FAIL', '保留名单', Array.isArray(keep?.keeps) ? `${keep.keeps.length} 人` : 'user_keep_list.json 缺失或格式错误');

const snapFile = path.join(DATA, 'snapshot_latest.json');
const snapLatest = j(snapFile);
const snapValid = Boolean(
  snapLatest &&
    typeof snapLatest === 'object' &&
    !Array.isArray(snapLatest) &&
    Number.isFinite(Date.parse(snapLatest.exported_at)) &&
    snapLatest.accounts &&
    typeof snapLatest.accounts === 'object' &&
    !Array.isArray(snapLatest.accounts)
);
if (snapValid) {
  const hours = (Date.now() - Date.parse(snapLatest.exported_at)) / 3600000;
  add(hours < 72 ? 'PASS' : 'WARN', '最新快照', `${Object.keys(snapLatest.accounts).length} 人, ${hours.toFixed(1)} 小时前`);
} else if (fs.existsSync(snapFile)) {
  add('FAIL', '最新快照', 'snapshot_latest.json 格式损坏');
} else {
  add('WARN', '最新快照', 'snapshot_latest.json 缺失');
}
const susFile = path.join(DATA, 'suspects_latest.json');
const susRaw = j(susFile);
const susLatest = Array.isArray(susRaw) ? susRaw : [];
add(Array.isArray(susRaw) ? 'PASS' : (fs.existsSync(susFile) ? 'FAIL' : 'WARN'), '嫌疑库(新)', Array.isArray(susRaw) ? `${susRaw.length} 条` : (fs.existsSync(susFile) ? '格式错误' : '缺失'));
const banRaw = j(path.join(DATA, 'ban_latest.json'));
const banOk = Array.isArray(banRaw);
const banLatest = banOk ? banRaw : [];
add(banOk ? 'PASS' : 'FAIL', '处罚核验(新)', banOk ? `${banLatest.length} 人, 处罚 ${banLatest.filter((b) => b.status === 'banned').length}` : 'ban_latest.json 缺失或格式错误');
const verifiedAccounts = new Map(banLatest.map((b) => [b.sec_uid, b]));
const bannedLatest = new Set(banLatest.filter((b) => b.status === 'banned').map((b) => b.sec_uid));
const accs = Object.entries(snapValid ? snapLatest.accounts : {});

// ---------- 3. 画廊产物 ----------
const asOf = snapValid ? snapshotTime(snapLatest) : null;
const freshWorks = new Map(banLatest.map((b) => [b.sec_uid, b.works_fresh]));
const expReview = accs.filter(([sec, a]) => {
  const f = freshWorks.get(sec);
  const w = Number.isInteger(f) ? f : a.works; // 与生成器同口径: 优先 profile 核验值
  return w == null || w < 20;
}).length;
const expSuspect = (susLatest || []).filter((x) => !bannedLatest.has(x.sec_uid) && (!snapValid || Object.hasOwn(snapLatest.accounts, x.sec_uid))).length;
const prevRaw = j(path.join(DATA, 'snapshot_previous.json'));
const previousAccounts = prevRaw?.accounts && typeof prevRaw.accounts === 'object' && !Array.isArray(prevRaw.accounts) ? prevRaw.accounts : {};
const expStale = asOf === null ? null : accs.filter(([sec, account]) =>
  !bannedLatest.has(sec) && staleAtSnapshot(account, asOf, verifiedAccounts.get(sec), previousAccounts[sec])
).length;
const gallerySpec = [
  { file: 'review_gallery.html', key: 'review_state_v2', expect: expReview, src: 'snapshot <20' },
  { file: 'suspect_gallery.html', key: 'suspect_state_v1', expect: expSuspect, src: 'suspects_latest' },
  { file: 'stale_gallery.html', key: 'stale_state_v1', expect: expStale, src: 'snapshot stale>30' },
];
for (const g of gallerySpec) {
  const p = path.join(DATA, g.file);
  if (!fs.existsSync(p)) { add(snapValid ? 'FAIL' : 'WARN', `画廊 ${g.file}`, '文件缺失'); continue; }
  const h = fs.readFileSync(p, 'utf8');
  let count = null;
  try { count = galleryPayload(h).data.length; } catch {}
  const feats = ['btnCopy', 'btnDown', 'btnRow', 'btnRowReset', 'id="search"', `"${g.key}"`, 'data-f='];
  const miss = feats.filter((f) => !h.includes(f));
  const okCount = count !== null && count === g.expect;
  add(okCount && !miss.length ? 'PASS' : (okCount ? 'WARN' : 'FAIL'), `画廊 ${g.file}`,
    `${count} 张卡 (期望 ${g.expect})${miss.length ? ' | 缺功能: ' + miss.join(',') : ''} | ${(h.length / 1024).toFixed(0)}KB`);
}

// ---------- 4. 交付表格 ----------
for (const f of ['crosscheck.csv', 'ledger.csv', 'unfollow_report.csv']) {
  const p = path.join(DATA, f);
  if (!fs.existsSync(p)) { add('WARN', `表格 ${f}`, '缺失(需重新 finalize)'); continue; }
  const lines = parseCsv(fs.readFileSync(p, 'utf8')).length;
  add(lines > 1 ? 'PASS' : 'WARN', `表格 ${f}`, `${lines - 1} 行`);
}

// ---------- 5. 脚本集合 ----------
const must = ['lib.mjs', 'core.mjs', 'douyin-api.mjs', 'gallery.mjs', 'run.mjs', 'doctor.mjs', 'transfer.mjs', 'driver2.mjs',
  'batch_unfollow.mjs', 'unfollow_list.mjs', 'preflight_incremental.mjs', 'merge_incremental.mjs', 'final_verify.mjs', 'finalize.mjs',
  'update_registry.mjs', 'setup.mjs', 'gen_review_gallery.mjs', 'gen_suspect_gallery.mjs', 'gen_stale_gallery.mjs',
  'snapshot_main.mjs', 'scan_bans_latest.mjs', 'build_suspects_latest.mjs', 'compare_snapshots.mjs', 'recent-works.mjs', 'topic-change.mjs',
  'refresh_review.mjs', 'rebuild_latest.mjs', 'prep_suspect_unfollow.mjs', 'read_suspect_state.mjs', 'sync_marks.mjs',
  'local-state.mjs', 'open_review_env.mjs', 'profile-tab.mjs', 'gallery-unfollow.mjs', 'gallery-queue.js',
  'unfollow-action.mjs', 'gallery.css', 'gallery-client.js', 'gallery-profiles.js', 'gallery-decisions.js', 'gallery-lightbox.js', 'account-checks.mjs'];
const missScripts = must.filter((f) => !fs.existsSync(path.join(PROJ, 'scripts', f)));
add(missScripts.length ? 'FAIL' : 'PASS', '核心脚本齐全', missScripts.length ? '缺: ' + missScripts.join(',') : `${must.length} 个`);

// ---------- 6. 可选: 浏览器连通(dry-run) ----------
if (process.argv.includes('--browser')) {
  let browser;
  try {
    const { chromium } = await import('playwright-core');
    browser = await chromium.launch({ executablePath: CHROME, headless: true });
    const tab = await browser.newPage();
    await tab.setContent('<title>关序</title>');
    add((await tab.title()) === '关序' ? 'PASS' : 'FAIL', '浏览器启动', '本地页面');
  } catch (error) { add('FAIL', '浏览器启动', error.message.split('\n')[0]); }
  finally { if (browser) await browser.close(); }
}

// ---------- 输出 ----------
const icon = { PASS: '✅', WARN: '⚠️', FAIL: '❌' };
console.log('\n=== 项目自检报告 ===');
for (const r of results) console.log(`${icon[r.level]} [${r.level}] ${r.name} — ${r.detail}`);
const nF = results.filter((r) => r.level === 'FAIL').length;
const nW = results.filter((r) => r.level === 'WARN').length;
console.log(`\n汇总: ${results.length - nF - nW} 通过 / ${nW} 警告 / ${nF} 失败`);
const report = results.map((r) => `${r.level}\t${r.name}\t${r.detail}`).join('\n');
writeTextAtomic(path.join(DATA, 'doctor_report.txt'), report);
process.exit(nF ? 1 : 0);
