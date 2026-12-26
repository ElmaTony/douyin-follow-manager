#!/usr/bin/env node
/**
 * run.mjs — 项目统一入口（用当前 node 运行, 不依赖硬编码路径）
 *
 *   node run.mjs check [--browser]        项目自检(只读)
 *   node run.mjs gallery [review|suspect|stale|all]   重新生成画廊
 *   node run.mjs open                     打开审阅环境(画廊+抖音, 最大化窗口)
 *   node run.mjs transfer                 增量转移: 前置核对 → 合并 → 自适应驱动
 *   node run.mjs unfollow <csv> [--execute]   批量取关(默认干跑, --execute 才动手)
 *   node run.mjs registry                 刷新已取关登记表(顺带检查重新关注)
 *   node run.mjs reset-held [--include-protected]  重置台账中的可重试异常或挂起项
 */
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isLedgerDone, isLedgerHeld, isPlainObject, isValidSnapshot, readJson, RETRYABLE_HELD_ALT, writeJson } from './core.mjs';
import { acceptRefollows } from './update_registry.mjs';
import { importKeepFromFile, readKeepList, removeKeepIds, syncKeepEntries } from './unfollow_list.mjs';

const S = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(S, '..');
import { initialize } from './local-state.mjs';
initialize();

const run = (script, args = []) => {
  console.log(`\n▶ ${script} ${args.join(' ')}`);
  const r = spawnSync(process.execPath, [path.join(S, script), ...args], { stdio: 'inherit', cwd: ROOT, windowsHide:true });
  if (r.status !== 0) {
    console.error(`\n✗ ${script} 失败(退出码 ${r.status ?? r.signal ?? 1})`);
    process.exit(r.status || 1);
  }
};

const suspectsStale = (dataDir) => {
  const snapFile = path.join(dataDir, 'snapshot_latest.json');
  if (!fs.existsSync(snapFile)) return false;
  const suspectsFile = path.join(dataDir, 'suspects_latest.json');
  if (!fs.existsSync(suspectsFile)) return true;
  const susTime = fs.statSync(suspectsFile).mtimeMs;
  return ['snapshot_latest.json', 'snapshot_previous.json', 'ledger.json'].some((name) => {
    const file = path.join(dataDir, name);
    return fs.existsSync(file) && fs.statSync(file).mtimeMs > susTime;
  });
};

const syncExistingGalleries = (dataDir) => {
  const snap = readJson(path.join(dataDir, 'snapshot_latest.json'));
  if (!isValidSnapshot(snap)) return;
  const galleryScripts = [
    ['review_gallery.html', 'gen_review_gallery.mjs'],
    ['stale_gallery.html', 'gen_stale_gallery.mjs'],
    ['suspect_gallery.html', 'gen_suspect_gallery.mjs'],
  ].filter(([file]) => fs.existsSync(path.join(dataDir, file)));
  if (!galleryScripts.length) return;
  if (suspectsStale(dataDir)) {
    run('build_suspects_latest.mjs');
  }
  for (const [, script] of galleryScripts) run(script);
};

const [cmd, ...rest] = process.argv.slice(2);
if (cmd && cmd !== 'refresh' && cmd !== 'help' && cmd !== '--help' && fs.existsSync(path.join(ROOT,'data','.review-ready'))) {
  console.error('上次在线更新的发布尚未完成，请先运行在线更新以完成发布。');
  process.exit(1);
}
switch (cmd) {
  case 'diff':
    run('compare_snapshots.mjs');
    break;
  case 'refresh':
    run('refresh_review.mjs');
    break;
  case 'check':
    run('doctor.mjs', rest);
    break;
  case 'setup':
    run('setup.mjs', rest);
    break;
  case 'gallery': {
    const which = rest[0] || 'all';
    const map = { review: 'gen_review_gallery.mjs', suspect: 'gen_suspect_gallery.mjs', stale: 'gen_stale_gallery.mjs' };
    if (which === 'all') { run('build_suspects_latest.mjs'); for (const s of Object.values(map)) run(s); }
    else if (map[which]) {
      if (suspectsStale(path.join(ROOT, 'data'))) {
        run('build_suspects_latest.mjs');
      }
      run(map[which]);
    }
    else { console.error('用法: node run.mjs gallery review|suspect|stale|all'); process.exit(1); }
    break;
  }
  case 'open':
    run('open_review_env.mjs', rest);
    break;
  case 'transfer': {
    const file = `data/.alt_following_${randomUUID()}.json`;
    try {
      run('preflight_incremental.mjs', [file]);
      run('merge_incremental.mjs', [file]);
    } finally {
      fs.rmSync(path.join(ROOT, file), { force: true });
    }
    run('driver2.mjs');
    run('final_verify.mjs', ['--incremental']);
    run('finalize.mjs');
    break;
  }
  case 'preview':
  case 'unfollow': {
    const pathFlags = new Set(['--list', '--state', '--report']);
    const hasListFlag = rest.some((a) => a === '--list' || a.startsWith('--list='));
    if (hasListFlag) {
      const resolvedArgs = [];
      for (let i = 0; i < rest.length; i++) {
        const arg = rest[i];
        if (pathFlags.has(arg) && rest[i + 1] && !rest[i + 1].startsWith('--')) {
          resolvedArgs.push(arg, path.resolve(rest[++i]));
        } else {
          const eq = arg.indexOf('=');
          const flag = eq > 0 ? arg.slice(0, eq) : '';
          if (pathFlags.has(flag) && arg.slice(eq + 1)) {
            resolvedArgs.push(`${flag}=${path.resolve(arg.slice(eq + 1))}`);
          } else {
            resolvedArgs.push(arg);
          }
        }
      }
      run('batch_unfollow.mjs', [...resolvedArgs, ...(cmd === 'preview' ? ['--preview'] : [])]);
      break;
    }
    let listArg = null;
    const passArgs = [];
    for (let i = 0; i < rest.length; i++) {
      const arg = rest[i];
      if ((arg === '--limit' || arg === '--state' || arg === '--report') && rest[i + 1] && !rest[i + 1].startsWith('--')) {
        const val = rest[++i];
        passArgs.push(arg, arg === '--limit' ? val : path.resolve(val));
      } else if (arg.startsWith('--state=') || arg.startsWith('--report=')) {
        const eq = arg.indexOf('=');
        const val = arg.slice(eq + 1);
        passArgs.push(val ? `${arg.slice(0, eq)}=${path.resolve(val)}` : arg);
      } else if (!arg.startsWith('-') && listArg === null) {
        listArg = arg;
      } else {
        passArgs.push(arg);
      }
    }
    if (!listArg) { console.error('用法: node run.mjs unfollow <清单csv> [--execute]'); process.exit(1); }
    run('batch_unfollow.mjs', ['--list', path.resolve(listArg), ...passArgs, ...(cmd === 'preview' ? ['--preview'] : [])]);
    break;
  }
  case 'keep': {
    const dataDir = path.join(ROOT, 'data');
    const [sub = 'list', ...subRest] = rest;
    if (sub === 'list') {
      const showAll = subRest.includes('--all');
      const { list } = readKeepList(dataDir);
      console.log(`永久保留名单共 ${list.keeps.length} 人：`);
      const items = showAll ? list.keeps : list.keeps.slice(0, 30);
      for (const k of items) {
        console.log(`  · ${k.nickname || k.sec_uid} (${k.douyin_id || k.sec_uid}) [${k.sec_uid}]`);
      }
      if (!showAll && list.keeps.length > 30) console.log(`  ... 其余 ${list.keeps.length - 30} 人（加 --all 查看全部）`);
    } else if (sub === 'import') {
      const target = subRest.find((a) => !a.startsWith('-'));
      if (!target) { console.error('用法: node run.mjs keep import <名单文件>'); process.exit(1); }
      const stats = importKeepFromFile(path.resolve(target), { dataDir });
      if (stats.added > 0 || stats.updated > 0) syncExistingGalleries(dataDir);
      console.log(`已从名单识别 ${stats.matched} 条保留项（文件共 ${stats.fileTotal} 行）：新增 ${stats.added} 人，更新 ${stats.updated} 人，当前永久保留共 ${stats.total} 人。`);
    } else if (sub === 'add') {
      const ids = subRest.filter((a) => !a.startsWith('-'));
      if (!ids.length) { console.error('用法: node run.mjs keep add <sec_uid...>'); process.exit(1); }
      const snapRaw = readJson(path.join(dataDir, 'snapshot_latest.json'))?.accounts;
      const snapAccounts = isPlainObject(snapRaw) ? snapRaw : {};
      const ledgerRows = readJson(path.join(dataDir, 'ledger.json'));
      const bySec = new Map(Array.isArray(ledgerRows) ? ledgerRows.filter((r) => isPlainObject(r) && r.sec_uid).map((r) => [r.sec_uid, r]) : []);
      const entries = ids.map((id) => {
        const snap = Object.hasOwn(snapAccounts, id) ? snapAccounts[id] : null;
        const row = bySec.get(id);
        return {
          sec_uid: id,
          nickname: snap?.nickname || row?.nickname || '',
          douyin_id: snap?.douyin_id || row?.douyin_id || '',
        };
      });
      const stats = syncKeepEntries(entries, { dataDir });
      if (stats.added > 0 || stats.updated > 0) syncExistingGalleries(dataDir);
      console.log(`已加入永久保留名单：新增 ${stats.added} 人，更新 ${stats.updated} 人，当前永久保留共 ${stats.total} 人。`);
    } else if (sub === 'remove') {
      const ids = subRest.filter((a) => !a.startsWith('-'));
      if (!ids.length) { console.error('用法: node run.mjs keep remove <sec_uid...>'); process.exit(1); }
      const stats = removeKeepIds(ids, { dataDir });
      if (stats.removed > 0) syncExistingGalleries(dataDir);
      console.log(`已从永久保留名单移出 ${stats.removed} 人，剩余 ${stats.total} 人。`);
    } else {
      console.error('用法: node run.mjs keep [list | import <名单文件> | add <sec_uid...> | remove <sec_uid...>]');
      process.exit(1);
    }
    break;
  }
  case 'rebuild':
    run('rebuild_latest.mjs');
    break;
  case 'registry':
    run('update_registry.mjs');
    break;
  case 'accept-refollow': {
    const all = rest.includes('--all');
    const ids = rest.filter((a) => !a.startsWith('--'));
    if (!all && !ids.length) {
      console.error('用法: node run.mjs accept-refollow --all | <sec_uid...>');
      process.exit(1);
    }
    const removed = acceptRefollows({ dataDir: path.join(ROOT, 'data'), ids: all ? null : ids });
    if (removed > 0) syncExistingGalleries(path.join(ROOT, 'data'));
    console.log(`已确认重新关注并从取关登记表移出 ${removed} 位博主。`);
    break;
  }
  case 'reset-held': {
    const ledgerFile = path.join(ROOT, 'data', 'ledger.json');
    const rows = readJson(ledgerFile);
    if (!Array.isArray(rows) || !rows.every(isPlainObject)) {
      console.error('台账缺失或格式错误，无法重置。');
      process.exit(1);
    }
    const includeProtected = rest.includes('--include-protected');
    const mainHeld = new Set(['skip_unknown', 'id_check_fail', 'follow_fail', 'risk_paused', ...(includeProtected ? ['skip_protected'] : [])]);
    const altHeld = new Set([...RETRYABLE_HELD_ALT, 'unfollow_fail', 'risk_paused']);
    let count = 0;
    for (const r of rows) {
      if (isLedgerDone(r)) continue;
      let changed = false;
      if (mainHeld.has(r.main_follow)) {
        r.main_follow = '';
        r.fail_count = 0;
        changed = true;
      }
      if (altHeld.has(r.alt_unfollow)) {
        r.alt_unfollow = '';
        r.alt_fail_count = 0;
        changed = true;
      }
      if (!isLedgerHeld(r)) {
        if ((r.fail_count || 0) > 0) { r.fail_count = 0; changed = true; }
        if ((r.alt_fail_count || 0) > 0) { r.alt_fail_count = 0; changed = true; }
      }
      if (changed) {
        r.note = '';
        count++;
      }
    }
    if (count > 0) writeJson(ledgerFile, rows, 2);
    console.log(`已重置 ${count} 条异常或挂起记录为待处理。`);
    break;
  }
  case undefined:
  case 'help':
  case '--help':
  default:
    console.log(`抖音关注管理 — 统一入口

用法: node run.mjs <命令>

  setup <main|alt>         登录并确认绑定大号或小号
  check [--browser]        项目自检(只读; --browser 会额外做一次浏览器干跑)
  gallery [review|suspect|stale|all]   重新生成审阅画廊
  open [review|stale|suspect] 打开审阅环境或指定画廊
  transfer                 增量转移: 前置核对 → 合并 → 自适应驱动 → 终验
  reset-held [--include-protected] 重置台账中的异常或挂起项为待处理
  diff                     比对最近两次快照并导出变化清单
  refresh                  在线更新快照、核验和三个画廊
  rebuild                  基于现有快照重建核验与三个画廊
  preview <名单>             本地预览 CSV / 画廊决定名单
  unfollow <名单> [--execute] 批量取关(默认在线核对)
  keep [list|import|add|remove] 管理永久保留名单
  registry                 刷新已取关登记表 + 检查重新关注
  accept-refollow --all    确认重新关注的账号并从取关登记表移出

当前 node: ${process.version}
项目根: ${ROOT}`);
    if (cmd && !['help', '--help'].includes(cmd)) process.exit(1);
}
