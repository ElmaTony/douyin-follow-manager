/**
 * 抖音关注转移主脚本 (UI 点击版, 绕过签名):
 *   对台账里每个待处理的博主:
 *     1) 大号(main)打开主页(sec_uid 直访) -> 身份核对(路径sec_uid + 页面抖音号 + 标题)
 *     2) 读 follow_status(main); 若为0则 UI 关注 -> 复查确认已关注(1/2) -> main_follow=done; 若已关注则 main_follow=already
 *     3) 仅当大号已关注: 小号(alt)打开主页 -> 身份核对 -> 读 follow_status(应为1/2) -> UI 取关 -> 复查=0 -> alt_unfollow=done
 *   全程限速 + 风控暂停 + 断点续跑(基于 ledger 状态)。
 *
 * 用法: node scripts/transfer.mjs [BATCH]   默认每轮处理 5 个
 */
import { launch, log, sleep, randInt, loadLedger, saveLedger } from './lib.mjs';
import fs from 'node:fs';
import { confirmedStatus, isOwner, selfInfo } from './account-checks.mjs';
import { isFollowingStatus, isLedgerDone, isLedgerPending, isPlainObject, normText } from './core.mjs';
import {
  COMMON,
  FOLLOW_ACTION_RE,
  FOLLOW_BTN_SELECTOR,
  FOLLOWING_BTN_RE,
  RISK_PATTERNS,
  fetchProfileOther,
  inspectProfileDom,
  waitProfileHydrated,
} from './douyin-api.mjs';

const args = process.argv.slice(2);
const UNFOLLOW_ONLY = args.includes('--unfollow-only'); // 只处理大号已关注的(小号取关), 不尝试新关注
const BATCH = Math.max(1, parseInt(args.find((a) => /^\d+$/.test(a)) || '5', 10));
log(`模式: ${UNFOLLOW_ONLY ? 'unfollow-only(仅取关, 跳过需新关注的)' : 'normal'} | 每轮 ${BATCH} 个`);
const SKIP_FAIL = args.includes('--skip-follow-fail');
const rows = loadLedger();
// --ids=80,83,92 只处理指定 idx(用于跳过已确认受限的账号)
const IDS = (args.find((a) => a.startsWith('--ids=')) || '').replace('--ids=', '');
let todo;
if (IDS) {
  const idSet = new Set(IDS.split(',').map((s) => s.trim()).filter(Boolean));
  todo = rows.filter((r) => idSet.has(String(r.idx)) && isLedgerPending(r));
} else {
  todo = rows.filter(isLedgerPending);
}
if (SKIP_FAIL) todo = todo.filter((r) => r.main_follow !== 'follow_fail');
log(`本轮目标: ${BATCH} 个 (台账未完成共 ${todo.length} 个)`);

async function riskIn(page) {
  const txt = await page.evaluate(() => document.body?.innerText || '').catch(() => '');
  return RISK_PATTERNS.filter((p) => txt.includes(p));
}
async function openProfile(ctx, secUid) {
  await ctx.page.goto(`https://www.douyin.com/user/${secUid}`, { waitUntil: 'domcontentloaded' });
  await waitProfileHydrated(ctx.page, { fallbackMs: randInt(3000, 5000) });
  if (typeof ctx.page?.waitForFunction === 'function') await sleep(randInt(1000, 2200));
}
async function verifyIdentity(page, t) {
  const raw = await inspectProfileDom(page);
  const info = { pathSec: raw.sec, pageId: raw.id, title: raw.title };
  const secOk = info.pathSec === t.sec_uid;
  const idOk = !!info.pageId && (info.pageId === t.douyin_id || info.pageId === t.legacy_short_id);
  const nameOk = Boolean(normText(t.nickname)) && normText(info.title).includes(normText(t.nickname));
  return { secOk, idOk, nameOk, info };
}
async function readStatus(page, secUid) {
  const response = await fetchProfileOther(page, secUid, COMMON);
  confirmedStatus(response, secUid);
  return response;
}
async function confirmRenamedStatus(page, t, idCheck) {
  if (!idCheck.secOk || !idCheck.info.pageId || (idCheck.idOk && idCheck.nameOk)) return null;
  const profile = await readStatus(page, t.sec_uid);
  const idMatch =
    (t.douyin_id && (profile.unique_id === t.douyin_id || profile.short_id === t.douyin_id)) ||
    (t.legacy_short_id && profile.short_id === t.legacy_short_id);
  const domIdMatch = idCheck.info.pageId === profile.unique_id || idCheck.info.pageId === profile.short_id;
  const domNameMatch = Boolean(normText(profile.nickname)) && normText(idCheck.info.title).includes(normText(profile.nickname));
  const verified = idCheck.idOk ? Boolean(idMatch && profile.nickname) : Boolean(idMatch && domIdMatch && (idCheck.nameOk || domNameMatch));
  if (profile.sec_uid === t.sec_uid && verified) {
    const latestId = profile.unique_id || profile.short_id;
    if (latestId && latestId !== t.douyin_id) {
      log(`抖音号已更新: ${t.douyin_id} -> ${latestId}`);
      t.douyin_id = latestId;
    }
    if (profile.short_id && !t.legacy_short_id) t.legacy_short_id = profile.short_id;
    if (t.nickname && normText(t.nickname) !== normText(profile.nickname)) {
      log(`昵称已更新: ${t.nickname} -> ${profile.nickname}`);
      if (!Array.isArray(t.former_nicknames)) t.former_nicknames = [];
      if (!t.former_nicknames.some((n) => normText(n) === normText(t.nickname))) {
        t.former_nicknames.push(t.nickname);
      }
    }
    t.nickname = profile.nickname;
    idCheck.idOk = true;
    idCheck.nameOk = true;
    return profile;
  }
  return null;
}
async function clickFollow(page, mode) {
  const pattern = (mode === 'follow' ? FOLLOW_ACTION_RE : FOLLOWING_BTN_RE).source;
  return page.evaluate(({ sel, pattern }) => {
    const re = new RegExp(pattern);
    const btns = [...document.querySelectorAll(sel)].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
    if (!btns.length) return 'no-btn';
    const tx = (btns[0].textContent || '').trim();
    if (!re.test(tx)) return 'mismatch:' + tx;
    btns[0].click();
    return 'clicked';
  }, { sel: FOLLOW_BTN_SELECTOR, pattern });
}
async function clickConfirm(page) {
  return page.evaluate(() => {
    const isVisible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const explicitLabels = ['仍然取消关注', '确认取消关注'];
    const dialogLabels = ['仍然取消关注', '确认取消关注', '确认', '确定', '取消关注'];
    const rawDialogs = [...document.querySelectorAll('[role="dialog"], dialog[open], [class*="modal" i], [class*="dialog" i]')]
      .filter((dlg) => isVisible(dlg) && (dlg.textContent || '').includes('取消关注'));
    const dialogs = rawDialogs.filter((dlg) => !rawDialogs.some((other) => other !== dlg && dlg.contains(other)));
    for (const dlg of dialogs) {
      const candidates = [...dlg.querySelectorAll('button, [role="button"]')].filter((b) => isVisible(b));
      const explicitBtn = candidates.filter((b) => explicitLabels.includes((b.textContent || '').trim()));
      if (explicitBtn.length) {
        const target = explicitBtn[explicitBtn.length - 1];
        target.click();
        return (target.textContent || '').trim();
      }
      const btns = candidates.filter((b) => dialogLabels.includes((b.textContent || '').trim()));
      if (btns.length) {
        const target = btns[btns.length - 1];
        target.click();
        return (target.textContent || '').trim();
      }
    }
    const explicitBtns = [...document.querySelectorAll('button, [role="button"]')].filter((b) => {
      const tx = (b.textContent || '').trim();
      return explicitLabels.includes(tx) && isVisible(b);
    });
    if (explicitBtns.length) {
      const target = explicitBtns[explicitBtns.length - 1];
      target.click();
      return (target.textContent || '').trim();
    }
    return null;
  });
}

function clearNoteParts(note, side) {
  const patterns = side === 'main'
    ? [/^main身份核对失败:.*$/, /^重试\d+次仍失败$/, /^(?:main)?关注复查未变.*$/, /^关注重试\d+次仍失败.*$/, /^main风控:.*$/, /^unfollow-only跳过.*$/, /^关注按钮文案不符:.*$/, /^未找到关注按钮.*$/]
    : [/^alt身份核对失败.*$/, /^alt取关复查未变.*$/, /^小号取关重试\d+次仍失败.*$/, /^alt风控:.*$/, /^alt按钮文案不符:.*$/, /^alt未找到取关按钮.*$/, /^alt侧未关注\(异常\)$/];
  return String(note || '')
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s && !patterns.some((re) => re.test(s)))
    .join('; ');
}

// 抓取关注后的异常提示(toast, 约 2-3s 即消失), 用于判定博主自身是否被限制/禁言/注销
// 收紧判定: 真实 toast 都是 <=16 字且以固定前缀开头的短语, 避免把签名长文本(如"这个世界上不存在")误判成限制提示
const TOAST_RE = /无法关注|禁言|已被限制|违规|限制关注|关注失败|账号已?注销|不存在|该用户|内容涉及|对方已?设置|暂时无法|私号|不接收|开启关注验证/;
async function capturePostClickSignals(page, ms = 3000) {
  const deadline = Date.now() + ms;
  const toasts = [];
  const risks = [];
  do {
    const hit = await page.evaluate(({ reSrc, riskPatterns }) => {
      const re = new RegExp(reSrc);
      const pre = /^(该用户|无法|账号|用户|内容|对方|暂时|私号|不接收|开启|关注失败|已被|违规|限制|关注请求)/;
      const out = [];
      document.querySelectorAll('body *').forEach((n) => {
        const tx = (n.textContent || '').trim();
        if (re.test(tx) && tx.length <= 16 && pre.test(tx) && n.children.length <= 1) out.push(tx);
      });
      const bodyText = document.body?.innerText || '';
      const matchedRisks = riskPatterns.filter((p) => bodyText.includes(p));
      return { toasts: [...new Set(out)], risks: matchedRisks };
    }, { reSrc: TOAST_RE.source, riskPatterns: RISK_PATTERNS }).catch(() => ({ toasts: [], risks: [] }));
    if (hit.risks.length) risks.push(...hit.risks);
    if (hit.toasts.length) toasts.push(...hit.toasts);
    if (risks.length || toasts.length || Date.now() >= deadline) break;
    await sleep(400);
  } while (Date.now() < deadline);
  return { toasts: [...new Set(toasts)], risks: [...new Set(risks)] };
}
async function captureToast(page, ms = 3000) {
  return (await capturePostClickSignals(page, ms)).toasts;
}

let regRaw;
try {
  regRaw = JSON.parse(fs.readFileSync('data/unfollow_registry.json', 'utf8'));
} catch {
  throw new Error('取关登记表 data/unfollow_registry.json 缺失或解析失败');
}
if (!isPlainObject(regRaw) || !isPlainObject(regRaw.entries)) {
  throw new Error('取关登记表 data/unfollow_registry.json 格式错误');
}
const registry = regRaw.entries;
let keepRaw;
try {
  keepRaw = JSON.parse(fs.readFileSync('data/user_keep_list.json', 'utf8'));
} catch {
  throw new Error('保留名单 data/user_keep_list.json 缺失或解析失败');
}
if (!isPlainObject(keepRaw) || !Array.isArray(keepRaw.keeps)) {
  throw new Error('保留名单 data/user_keep_list.json 格式错误');
}
const keepIds = new Set(keepRaw.keeps.map((entry) => entry?.sec_uid).filter(Boolean));

let m, a;
try {
  m = await launch('main');
  a = await launch('alt');
  if (!isOwner(await selfInfo(m, COMMON), 'main') || !isOwner(await selfInfo(a, COMMON), 'alt')) {
    log('!! 登录账号与预期不符，已停止');
    process.exitCode = 2;
  } else {
    let processed = 0, attempts = 0;
    const maxAttempts = Math.max(BATCH * 3, BATCH + 5);
    let paused = false;
    let needSkipDelay = false;
    const markFollowFail = (t, detail) => {
      t.main_follow = 'follow_fail';
      t.fail_count = (t.fail_count || 0) + 1;
      if (t.fail_count >= 5) {
        t.main_follow = 'skip_unknown';
        t.note = ['关注重试5次仍失败(无限制提示), 转人工', clearNoteParts(t.note, 'main')].filter(Boolean).join('; ');
      } else {
        t.note = [clearNoteParts(t.note, 'main'), `${detail}(第${t.fail_count}次, 继续下一个)`].filter(Boolean).join('; ');
      }
      log(`!! 大号${detail}, ${t.main_follow}`);
    };
    const markAltUnfollowFail = (t, detail) => {
      t.alt_fail_count = (t.alt_fail_count || 0) + 1;
      if (t.alt_fail_count >= 5) {
        t.alt_unfollow = 'skip_unknown';
        t.note = ['小号取关重试5次仍失败, 转人工', clearNoteParts(t.note, 'alt')].filter(Boolean).join('; ');
      } else {
        t.alt_unfollow = 'unfollow_fail';
        t.note = [clearNoteParts(t.note, 'alt'), `${detail}(第${t.alt_fail_count}次)`].filter(Boolean).join('; ');
      }
      log(`!! 小号${detail}, ${t.alt_unfollow}`);
    };
    for (const t of todo) {
      if (processed >= BATCH || attempts >= maxAttempts || paused) break;
      if (needSkipDelay) { await sleep(randInt(1500, 3000)); needSkipDelay = false; }
      attempts++;
      log(`--- [${processed + 1}/${BATCH}] ${t.nickname} (抖音号 ${t.douyin_id}) ---`);

      // ---- MAIN: 大号关注 ----
      await openProfile(m, t.sec_uid);
      const idM = await verifyIdentity(m.page, t);
      let sM = await confirmRenamedStatus(m.page, t, idM);
      if (!idM.secOk || !idM.idOk || !idM.nameOk) {
        const risk = await riskIn(m.page);
        if (risk.length) {
          log(`!! 大号风控提示: ${risk.join(',')} 本轮回合暂停, 驱动器短冷却后重试`);
          t.note = [clearNoteParts(t.note, 'main'), 'main风控:' + risk.join(',')].filter(Boolean).join('; ');
          t.main_follow = 'risk_paused';
          saveLedger(rows);
          paused = true;
          break;
        }
        // 账号可能已注销/不存在 -> 页面无昵称/抖音号; 经接口二次确认后永久跳过
        const pg = await m.page.evaluate(() => document.body?.innerText || '').catch(() => '');
        if (/不存在|注销/.test(pg)) {
          const probe = await fetchProfileOther(m.page, t.sec_uid, COMMON).catch(() => null);
          if (probe && probe.status_code !== 0 && /不存在|注销/.test(probe.status_msg || '')) {
            t.main_follow = 'skip_restricted';
            t.note = '账号不存在/已注销(大号侧): ' + pg.replace(/\s+/g, ' ').slice(0, 40);
            log(`!! 账号不存在/已注销, 跳过: ${t.note}`);
            saveLedger(rows);
            needSkipDelay = true;
            continue;
          }
        }
        log(`!! 大号身份核对失败: ${JSON.stringify(idM.info)} 跳过, 待人工复核`);
        t.note = [clearNoteParts(t.note, 'main'), 'main身份核对失败:' + (idM.info.pageId || '') + '/' + idM.info.title].filter(Boolean).join('; ');
        t.fail_count = (t.fail_count || 0) + 1;
        if (t.fail_count >= 3) { t.main_follow = 'id_check_fail'; t.note += '; 重试3次仍失败'; }
        saveLedger(rows);
        needSkipDelay = true;
        continue;
      }
      if (!sM) sM = await readStatus(m.page, t.sec_uid);
      if (sM.follow_status === 0) {
        if (Object.hasOwn(registry, t.sec_uid) || keepIds.has(t.sec_uid)) {
          t.main_follow = 'skip_protected';
          t.note = '目标在已取关登记表或保留名单中，已停止重新关注';
          saveLedger(rows);
          console.error('[WARN] 目标在已取关登记表或保留名单中，已停止重新关注: ' + t.nickname);
          needSkipDelay = true;
          continue;
        }
        if (UNFOLLOW_ONLY) {
          log(`[unfollow-only] ${t.nickname} 大号未关注, 跳过(待冷却后关注)`);
          t.note = [clearNoteParts(t.note, 'main'), 'unfollow-only跳过(待冷却关注)'].filter(Boolean).join('; ');
          saveLedger(rows);
          needSkipDelay = true;
          continue; // 不计 processed, 继续找下一个可安全取关的
        }
        const c = await clickFollow(m.page, 'follow');
        log(`大号点关注 => ${c}`);
        if (c.startsWith('mismatch:')) {
          await sleep(1500);
          const sMCheck = await readStatus(m.page, t.sec_uid);
          if (isFollowingStatus(sMCheck.follow_status)) {
            if (t.main_follow !== 'done') t.main_follow = 'already';
            t.fail_count = 0;
            t.note = clearNoteParts(t.note, 'main');
            saveLedger(rows);
            log(`大号复查已关注 (follow_status=${sMCheck.follow_status})`);
          } else {
            const risk = await riskIn(m.page);
            if (risk.length) {
              log(`!! 大号风控提示: ${risk.join(',')} 本轮回合暂停, 驱动器短冷却后重试`);
              t.note = [clearNoteParts(t.note, 'main'), 'main风控:' + risk.join(',')].filter(Boolean).join('; ');
              t.main_follow = 'risk_paused';
              saveLedger(rows);
              paused = true;
              break;
            }
            markFollowFail(t, '关注按钮文案不符:' + c.slice(9));
          }
        } else if (c === 'no-btn') {
          const risk = await riskIn(m.page);
          if (risk.length) {
            log(`!! 大号风控提示: ${risk.join(',')} 本轮回合暂停, 驱动器短冷却后重试`);
            t.note = [clearNoteParts(t.note, 'main'), 'main风控:' + risk.join(',')].filter(Boolean).join('; ');
            t.main_follow = 'risk_paused';
            saveLedger(rows);
            paused = true;
            break;
          }
          const toast = await captureToast(m.page, 1200);
          if (toast.length > 0) {
            t.main_follow = 'skip_restricted';
            t.note = '博主自身被限制/禁言(大号关注被拒): ' + toast.join(' | ');
            log(`!! 博主自身被限制/异常, 永久跳过: ${toast.join(' | ')}`);
          } else {
            markFollowFail(t, '未找到关注按钮');
          }
        } else {
          // 在等待窗口内先行采样捕获短时消失的风控与限制提示 Toast，同时保证满足原 3.5~5.5s 节奏
          const waitTotal = randInt(3500, 5500);
          const clickedAt = Date.now();
          await sleep(400);
          const earlySignals = await capturePostClickSignals(m.page, Math.min(3100, Math.max(0, waitTotal - 400)));
          const elapsed = Date.now() - clickedAt;
          if (elapsed < waitTotal) await sleep(waitTotal - elapsed);
          const sM2 = await readStatus(m.page, t.sec_uid);
          if (isFollowingStatus(sM2.follow_status)) {
            t.main_follow = 'done';
            t.main_follow_time = new Date().toISOString();
            t.fail_count = 0;
            t.note = clearNoteParts(t.note, 'main');
            saveLedger(rows);
            log(`大号关注成功 (follow_status=${sM2.follow_status})`);
          } else {
            const risk = [...new Set([...earlySignals.risks, ...(await riskIn(m.page))])];
            if (risk.length) {
              log(`!! 大号风控提示: ${risk.join(',')} 本轮回合暂停, 驱动器短冷却后重试`);
              t.note = [clearNoteParts(t.note, 'main'), 'main风控:' + risk.join(',')].filter(Boolean).join('; ');
              t.main_follow = 'risk_paused';
              saveLedger(rows);
              paused = true;
              break;
            }
            // 若点击后已抓到限制提示则立即跳过，否则再补采样一次
            const toast = earlySignals.toasts.length > 0 ? earlySignals.toasts : await captureToast(m.page, 1200);
            if (toast.length > 0) {
              t.main_follow = 'skip_restricted';
              t.note = '博主自身被限制/禁言(大号关注被拒): ' + toast.join(' | ');
              log(`!! 博主自身被限制/异常, 永久跳过: ${toast.join(' | ')}`);
            } else {
              // 二次诊断: 按钮实际文案 + 延迟复查(排除接口缓存/慢写), 全部为0才判失败
              const btnTxt = await m.page.evaluate((selector) => document.querySelector(selector)?.textContent?.trim() || null, FOLLOW_BTN_SELECTOR).catch(() => null);
              await sleep(5000);
              const sM3 = await readStatus(m.page, t.sec_uid);
              log(`诊断: 按钮="${btnTxt}" 延迟复查follow_status=${sM3.follow_status}`);
              if (isFollowingStatus(sM3.follow_status)) {
                t.main_follow = 'done';
                t.main_follow_time = new Date().toISOString();
                t.fail_count = 0;
                t.note = clearNoteParts(t.note, 'main');
                saveLedger(rows);
                log(`大号关注成功(延迟复查确认 follow_status=${sM3.follow_status})`);
              } else {
                markFollowFail(t, '关注复查未变');
              }
            }
          }
        }
      } else if (isFollowingStatus(sM.follow_status)) {
        if (t.main_follow !== 'done') t.main_follow = 'already';
        t.fail_count = 0;
        t.note = clearNoteParts(t.note, 'main');
        saveLedger(rows);
        log(`大号原本已关注 (follow_status=${sM.follow_status})`);
      }

      // ---- ALT: 小号取关 (仅当大号已关注) ----
      if (t.main_follow === 'done' || t.main_follow === 'already') {
        try {
          await openProfile(a, t.sec_uid);
          const idA = await verifyIdentity(a.page, t);
          let sA = await confirmRenamedStatus(a.page, t, idA);
          if (!idA.secOk || !idA.idOk || !idA.nameOk) {
            const risk = await riskIn(a.page);
            if (risk.length) {
              log(`!! 小号风控: ${risk.join(',')} 暂停`);
              t.note = [clearNoteParts(t.note, 'alt'), 'alt风控:' + risk.join(',')].filter(Boolean).join('; ');
              t.alt_unfollow = 'risk_paused';
              saveLedger(rows);
              paused = true;
              break;
            }
            const pg = await a.page.evaluate(() => document.body?.innerText || '').catch(() => '');
            if (/不存在|注销/.test(pg)) {
              const probe = await fetchProfileOther(a.page, t.sec_uid, COMMON).catch(() => null);
              if (probe && probe.status_code !== 0 && /不存在|注销/.test(probe.status_msg || '')) {
                t.alt_unfollow = 'skip_not_following';
                t.note = [clearNoteParts(t.note, 'alt'), '账号不存在/已注销(小号侧)'].filter(Boolean).join('; ');
                log(`小号侧账号不存在/已注销, 标记跳过`);
                saveLedger(rows);
                needSkipDelay = true;
                continue;
              }
            }
            log(`!! 小号身份核对失败: ${JSON.stringify(idA.info)} 跳过取关`);
            t.alt_fail_count = (t.alt_fail_count || 0) + 1;
            t.note = [clearNoteParts(t.note, 'alt'), 'alt身份核对失败' + (t.alt_fail_count >= 3 ? '(重试3次)' : '')].filter(Boolean).join('; ');
            if (t.alt_fail_count >= 3) t.alt_unfollow = 'skip_id_fail';
            saveLedger(rows);
            needSkipDelay = true;
            continue;
          }
          if (!sA) sA = await readStatus(a.page, t.sec_uid);
          if (isFollowingStatus(sA.follow_status)) {
            const c = await clickFollow(a.page, 'unfollow');
            log(`小号点取关 => ${c}`);
            if (c.startsWith('mismatch:')) {
              await sleep(1500);
              const sACheck = await readStatus(a.page, t.sec_uid);
              if (sACheck.follow_status === 0) {
                t.alt_unfollow = 'skip_not_following';
                t.note = [clearNoteParts(t.note, 'alt'), 'alt侧未关注(异常)'].filter(Boolean).join('; ');
              } else {
                const risk = await riskIn(a.page);
                if (risk.length) {
                  log(`!! 小号风控: ${risk.join(',')} 暂停`);
                  t.note = [clearNoteParts(t.note, 'alt'), 'alt风控:' + risk.join(',')].filter(Boolean).join('; ');
                  t.alt_unfollow = 'risk_paused';
                  saveLedger(rows);
                  paused = true;
                  break;
                }
                markAltUnfollowFail(t, 'alt按钮文案不符:' + c.slice(9));
              }
            } else if (c === 'no-btn') {
              const risk = await riskIn(a.page);
              if (risk.length) {
                log(`!! 小号风控: ${risk.join(',')} 暂停`);
                t.note = [clearNoteParts(t.note, 'alt'), 'alt风控:' + risk.join(',')].filter(Boolean).join('; ');
                t.alt_unfollow = 'risk_paused';
                saveLedger(rows);
                paused = true;
                break;
              }
              markAltUnfollowFail(t, 'alt未找到取关按钮');
            } else {
              await sleep(randInt(2500, 4000));
              const handled = await clickConfirm(a.page);
              if (handled) log(`取关确认弹窗 => ${handled}`);
              const waitAlt = randInt(3500, 5500);
              const altWaitStart = Date.now();
              await sleep(400);
              const earlyAltSignals = await capturePostClickSignals(a.page, Math.min(2800, Math.max(0, waitAlt - 400)));
              const altElapsed = Date.now() - altWaitStart;
              if (altElapsed < waitAlt) await sleep(waitAlt - altElapsed);
              const sA2 = await readStatus(a.page, t.sec_uid);
              if (sA2.follow_status === 0) {
                t.alt_unfollow = 'done';
                t.alt_unfollow_time = new Date().toISOString();
                t.alt_fail_count = 0;
                t.note = clearNoteParts(t.note, 'alt');
                log(`小号取关成功`);
              } else {
                const risk = [...new Set([...earlyAltSignals.risks, ...(await riskIn(a.page))])];
                if (risk.length) {
                  log(`!! 小号风控: ${risk.join(',')} 暂停`);
                  t.note = [clearNoteParts(t.note, 'alt'), 'alt风控:' + risk.join(',')].filter(Boolean).join('; ');
                  t.alt_unfollow = 'risk_paused';
                  saveLedger(rows);
                  paused = true;
                  break;
                }
                markAltUnfollowFail(t, 'alt取关复查未变');
              }
            }
          } else {
            t.alt_unfollow = 'skip_not_following';
            t.note = [clearNoteParts(t.note, 'alt'), 'alt侧未关注(异常)'].filter(Boolean).join('; ');
            log(`小号侧该人 follow_status=${sA.follow_status}, 跳过取关`);
          }
        } catch (err) {
          saveLedger(rows);
          throw err;
        }
      }

      saveLedger(rows);
      processed++;
      log(`${isLedgerDone(t) ? '✓ 完成' : '⏸ 结束'} ${t.nickname}: main=${t.main_follow} alt=${t.alt_unfollow}`);
      // 博主间仅留最小必要间隔(页面/请求缓冲), 限流由服务端时间窗口决定, 多等无益
      if (processed < BATCH && !paused) await sleep(randInt(8000, 15000));
    }

    log(`===== 本轮结束: 处理 ${processed} 个, 暂停=${paused} =====`);
  }
} finally {
  await m?.context?.close().catch(() => {});
  await a?.context?.close().catch(() => {});
}
process.exit(process.exitCode || 0);
