/**
 * gen_suspect_gallery — 卖号/改名/转行嫌疑画廊（读 suspects_latest, 处罚号剔除）
 */
import fs from 'node:fs';
import { isPlainObject, isValidSnapshot, readJson, writeTextAtomic } from './core.mjs';
import { buildGallery } from './gallery.mjs';

const all = readJson('data/suspects_latest.json');
if (!Array.isArray(all)) { console.error('缺少或损坏 suspects_latest.json, 先跑 build_suspects_latest.mjs'); process.exit(1); }
const snap = readJson('data/snapshot_latest.json');
if (!isValidSnapshot(snap)) { console.error('缺少或损坏 snapshot_latest.json'); process.exit(1); }
const snapAccounts = snap.accounts;
const bans = JSON.parse(fs.readFileSync('data/ban_latest.json', 'utf8'));
if (!Array.isArray(bans)) throw new Error('处罚核验文件 ban_latest.json 格式错误');
const keepRaw = JSON.parse(fs.readFileSync('data/user_keep_list.json', 'utf8'));
if (!isPlainObject(keepRaw) || !Array.isArray(keepRaw.keeps)) throw new Error('保留名单 user_keep_list.json 格式错误');
const banned = new Set(bans.filter((b) => b.status === 'banned').map((b) => b.sec_uid));
const pendRaw = readJson('data/review_pending.json');
const pend = new Set((Array.isArray(pendRaw?.pending) ? pendRaw.pending : []).map((p) => p?.sec_uid).filter(Boolean));

const data = all
  .filter((x) => !banned.has(x.sec_uid) && (!snapAccounts || Object.hasOwn(snapAccounts, x.sec_uid)))
  .map((x) => {
    const caps = (x.new_captions || []).filter(Boolean).slice(0, 2);
    const lines = [];
    if (x.renamed) lines.push({ text: `${x.nickname_first}  →  ${x.nickname_now}`, cls: 'warn' });
    if (x.evidence) lines.push({ text:x.evidence });
    if (x.old_captions) lines.push({ text: '旧文案: ' + x.old_captions });
    if (caps.length) lines.push({ text: '新文案: ' + caps.join(' ⏐ ') });
    return {
      sec_uid: x.sec_uid, nickname: x.nickname_now, douyin_id: x.douyin_id,
      recentRename:Boolean(x.recentRename), previousName: x.nickname_first, renamed: Boolean(x.renamed), contentShift: Boolean(x.content_shift),
      works: x.works_now, followers: x.followers,
      covers: x.covers || [], captions: x.new_captions || [],
      tags: [
        x.tier === 'high' ? '改名+内容转向' : (x.renamed ? '昵称有变化' : '内容变化线索'),
        ...(x.renamed ? [x.recentRename ? '较上次改名' : '历史名称不同'] : []),
        ...(pend.has(x.sec_uid) ? ['本轮暂缓'] : []),
      ],
      noneText: '无封面(可点主页看最新内容)',
      extraLines: lines,
      tier: x.tier,
    };
  })
  .sort((a, b) => (a.tier === 'high' ? 0 : 1) - (b.tier === 'high' ? 0 : 1) || (b.followers ?? 0) - (a.followers ?? 0));

const snapshotAt = snap.exported_at || '';
const html = buildGallery({
  title: '改名与内容变更审阅',
  date: snapshotAt.slice(0, 10), snapshotAt,
  protectedIds: keepRaw.keeps.map(k => k.sec_uid),
  key: 'suspect_state_v1', rowKey: 'suspect_row_cursor',
  data,
  filters: [
    { id: 'all', label: '全部' },
    { id: 'high', label: '改名+转向' },
    { id: 'mid', label: '仅一项变化' },
    { id: 'renamed', label: '有改名' },
    { id: 'recentRename', label: '上次以来改名' },
    { id: 'shift', label: '有内容转向' },
  ],
});
writeTextAtomic('data/suspect_gallery.html', html);
console.log(`嫌疑画廊: ${data.length} 人`);
