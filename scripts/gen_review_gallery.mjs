/**
 * gen_review_gallery — 低作品审阅画廊（读最新快照, 作品<20）
 * 数据: snapshot_latest.json + ban_latest.json ｜ 处罚号固定保留不可标记
 */
import fs from 'node:fs';
import { isPlainObject, isValidSnapshot, readJson, lowWorksUncertainty, writeTextAtomic } from './core.mjs';
import { buildGallery } from './gallery.mjs';

const snap = readJson('data/snapshot_latest.json');
if (!isValidSnapshot(snap)) {
  console.error('缺少或损坏 snapshot_latest.json'); process.exit(1);
}
const bans = JSON.parse(fs.readFileSync('data/ban_latest.json', 'utf8'));
if (!Array.isArray(bans)) throw new Error('处罚核验文件 ban_latest.json 格式错误');
const banMap = new Map(bans.map((b) => [b.sec_uid, b]));
const keepRaw = JSON.parse(fs.readFileSync('data/user_keep_list.json', 'utf8'));
if (!isPlainObject(keepRaw) || !Array.isArray(keepRaw.keeps)) throw new Error('保留名单 user_keep_list.json 格式错误');
const pend = readJson('data/review_pending.json');
const pendSet = new Set((Array.isArray(pend?.pending) ? pend.pending : []).map((p) => p?.sec_uid).filter(Boolean));
let preset = [];
try {
  const parsed = JSON.parse(fs.readFileSync('data/gallery_preset_keep.json', 'utf8'));
  if (Array.isArray(parsed)) preset = parsed;
} catch {}

const candidates = Object.entries(snap.accounts).filter(([sec, a]) => {
  const fresh = banMap.get(sec)?.works_fresh;
  const works = Number.isInteger(fresh) ? fresh : a.works;
  return works == null || works < 20; // 优先用 profile 接口核验过的作品数
});
const nBanned = candidates.filter(([sec]) => banMap.get(sec)?.status === 'banned').length;

const data = candidates.map(([sec, a]) => {
  const b = banMap.get(sec) || {};
  const banned = b.status === 'banned';
  const worksEff = Number.isInteger(b.works_fresh) ? b.works_fresh : a.works;
  const uncertain = lowWorksUncertainty(a,b);
  const caps = (a.captions || []).slice(0, 2);
  return {
    sec_uid: sec, nickname: a.nickname, douyin_id: a.douyin_id,
    works: worksEff, followers: a.followers,
    covers: a.covers || [], captions: a.captions || [], secret: !!(b.secret || 0),
    tags: banned || uncertain ? [] : [...(worksEff === 0 ? ['0 作品'] : []), ...(pendSet.has(sec) ? ['本轮暂缓'] : [])],
    badgeFix: banned ? '异常保留' : uncertain,
    banned, uncertain:!banned && Boolean(uncertain),
    noneText: worksEff === 0 ? '无作品可见' : '封面未取到',
    extraLines: [
      ...(caps.length ? [{ text: caps.join(' ⏐ ') }] : []),
      ...(banned && b.punish_text ? [{ text: b.punish_text, cls: 'bad' }] : []),
    ],
  };
}).sort((x, y) => (x.badgeFix ? 1 : 0) - (y.badgeFix ? 1 : 0) || (x.works ?? -1) - (y.works ?? -1) || (y.followers ?? 0) - (x.followers ?? 0));

const html = buildGallery({
  title: '低作品审阅',
  date: snap.exported_at.slice(0, 10), snapshotAt: snap.exported_at,
  protectedIds: keepRaw.keeps.map(k => k.sec_uid),
  key: 'review_state_v2', rowKey: 'review_row_cursor',
  data, presetKeep: preset,
  filters: [
    { id: 'all', label: '全部' },
    { id: 'cand', label: '取关候选' },
    { id: 'zero', label: '0 作品' },
    { id: 'few', label: '1–5 作品' },
    { id: 'some', label: '6–19 作品' },
    { id: 'banned', label: '异常·保留' },
    { id: 'uncertain', label: '资料待核' },
  ],
  extraCount: { label: '异常保留', value: nBanned },
});
writeTextAtomic('data/review_gallery.html', html);
console.log(`低作品画廊: ${data.length} 张卡 (可操作前候选 ${data.filter(x=>!x.badgeFix).length} / 待核 ${data.filter(x=>x.uncertain).length}, 处罚 ${nBanned})`);
