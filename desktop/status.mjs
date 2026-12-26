import fs from 'node:fs';
import path from 'node:path';
import { galleryPayload, isLedgerDone, isLedgerHeld, isLedgerPending, isLedgerRetryable, isPlainObject, isValidBinding, isValidSnapshot } from '../scripts/core.mjs';

import { binding, dataDir, initialize } from '../scripts/local-state.mjs';

initialize();
const warnings = [];
const formatOwner = (role) => {
  const b = binding(role);
  if (b === null) return null;
  if (!isValidBinding(b)) throw new Error('绑定文件损坏或缺少账号标识');
  const id = b.douyin_id || b.short_id;
  return b.nickname ? `${b.nickname} (${id})` : id;
};
const mainOwner = read('大号绑定', () => formatOwner('main'));
const altOwner = read('小号绑定', () => formatOwner('alt'));
if (!mainOwner && !fs.existsSync(path.join(dataDir, 'account.main.json'))) {
  warnings.push('首次使用请按 README 的「快速开始」或点击「登录 / 绑定大号」完成绑定。');
}
const dir = dataDir;
const pending = fs.existsSync(path.join(dir,'.review-ready'));
if (pending) warnings.push('上次发布中断。请点击「在线更新审阅数据」完成发布。');
const json = file => JSON.parse(fs.readFileSync(path.join(dir,file),'utf8'));
function read(label, fn) {
  try { return fn(); } catch (error) { warnings.push(label + '读取失败：' + error.message.split('\n')[0]); return null; }
}
const ledger = read('迁移台账', () => {
  const rows = json('ledger.json');
  if (!Array.isArray(rows)) throw new Error('台账格式错误');
  return rows.map(r => {
    if (!isPlainObject(r)) throw new Error('台账行格式错误');
    return {
      Id:r.idx, Name:r.nickname, Account:r.douyin_id, Main:r.main_follow || '', Alt:r.alt_unfollow || '', Note:r.note || '',
      Done: isLedgerDone(r), Held: isLedgerHeld(r), Retryable: isLedgerRetryable(r), Pending: isLedgerPending(r),
    };
  });
});
const snapshot = !fs.existsSync(path.join(dir,'snapshot_latest.json')) ? null : read('关注快照', () => {
  const s = json('snapshot_latest.json');
  if (!isValidSnapshot(s)) {
    throw new Error('快照格式错误');
  }
  const date = new Date(s.exported_at);
  return {date:date.toISOString(),count:Object.keys(s.accounts).length};
});
if (fs.existsSync(path.join(dir,'.snapshot-progress.json'))) read('采集进度', () => {
  const work = json('.snapshot-progress.json');
  const workTime = Date.parse(work?.exported_at);
  const age = Date.now() - workTime;
  if ((snapshot && workTime === Date.parse(snapshot.date)) || !(age >= 0 && age <= 6*3600000)) return;
  if (!isPlainObject(work.accounts)) throw new Error('采集进度格式错误');
  const rows = Object.values(work.accounts);
  const parts = ['本轮已保存 '+rows.filter(a=>a?.fetch==='ok').length+' / '+rows.length+' 位博主的作品采集结果'];
  if (fs.existsSync(path.join(dir,'.profile-progress.json'))) {
    try {
      const check = json('.profile-progress.json');
      if (isPlainObject(check) && Date.parse(check.exported_at) === workTime && isPlainObject(check.records))
        parts.push('主页已核验 '+Object.keys(check.records).length+(check.total ? ' / '+check.total : '')+' 位');
    } catch { }
  }
  warnings.push(parts.join('，')+'。');
});
let canCompare = false;
if (snapshot && !pending && fs.existsSync(path.join(dir,'snapshot_previous.json'))) {
  canCompare = Boolean(read('上次快照',()=>{
    const previous = json('snapshot_previous.json');
    return isValidSnapshot(previous) && Date.parse(previous.exported_at) < Date.parse(snapshot.date);
  }));
}
function readGalleryCount(filePath) {
  const buf = Buffer.alloc(1024);
  const fd = fs.openSync(filePath, 'r');
  let n = 0;
  try { n = fs.readSync(fd, buf, 0, buf.length, 0); } finally { fs.closeSync(fd); }
  const match = buf.toString('utf8', 0, n).match(/<meta name="guanxu-count" content="(\d+)">/);
  if (match) return Number(match[1]);
  return galleryPayload(fs.readFileSync(filePath, 'utf8')).data.length;
}
const galleries = {};
for (const n of ['review','stale','suspect']) galleries[n] = pending || !fs.existsSync(path.join(dir,n+'_gallery.html')) ? null : read(n+'_gallery', () =>
  readGalleryCount(path.join(dir,n+'_gallery.html')));
const report = read('最近自检', () => {
  const p = path.join(dir,'doctor_report.txt');
  if (!fs.existsSync(p)) return '尚未运行';
  const levels = fs.readFileSync(p,'utf8').trim().split(/\r?\n/).map(row => row.split('\t')[0]);
  if (!levels.every(level => ['PASS','WARN','FAIL'].includes(level))) throw new Error('自检报告格式错误');
  return ['PASS','WARN','FAIL'].map((v,i) => levels.filter(l=>l===v).length+' '+['通过','提醒','失败'][i]).join('　');
});
let refollowAlerts = 0;
const registry = read('取关登记表', () => {
  const reg = json('unfollow_registry.json');
  if (!reg || !reg.entries || typeof reg.entries !== 'object' || Array.isArray(reg.entries)) throw new Error('登记表格式错误');
  if (Array.isArray(reg.refollow_alerts) && reg.refollow_alerts.length > 0) {
    refollowAlerts = reg.refollow_alerts.length;
    warnings.push(
      '发现 ' + reg.refollow_alerts.length + ' 位已登记取关的博主重新出现在大号关注中：' +
      reg.refollow_alerts.slice(0, 4).map(x => x.current_nickname || x.nickname || x.sec_uid).join('、') +
      (reg.refollow_alerts.length > 4 ? ' 等' : '') + '。'
    );
  }
  return Object.keys(reg.entries).length;
});
const keepCount = read('保留名单', () => {
  const k = json('user_keep_list.json');
  if (!k || typeof k !== 'object' || Array.isArray(k) || !Array.isArray(k.keeps)) throw new Error('保留名单格式错误');
  return k.keeps.length;
});
console.log(JSON.stringify({mainOwner,altOwner,ledger,snapshot,canCompare,galleries,report,registry,refollowAlerts,keepCount,warnings}));
