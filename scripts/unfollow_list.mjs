import fs from 'node:fs';
import path from 'node:path';
import { normText, parseCsv, writeJson } from './core.mjs';

const unescapeFormula = (s) => (/^'(?=\s*[=+@-])/.test(s) ? s.slice(1) : s);

function parseCsvItems(text) {
  const [header = [], ...rows] = parseCsv(text);
  const col = (exactNames, fallbackNames = exactNames) => {
    const exact = header.findIndex((cell) => exactNames.includes(cell.trim()));
    return exact >= 0 ? exact : header.findIndex((cell) => fallbackNames.some((name) => cell.trim().includes(name)));
  };
  const nick = col(['昵称', '本次昵称', 'nickname'], ['昵称', 'nickname']);
  const id = col(['抖音号', '本次抖音号', 'douyin_id'], ['抖音号', 'douyin_id']);
  const sec = col(['sec_uid', '稳定账号标识'], ['sec_uid']);
  const link = col(['主页链接', '链接', 'profile_url']);
  const keep = col(['保留', '保留(填1则跳过)'], ['保留']);
  if (nick < 0 || id < 0 || (sec < 0 && link < 0)) throw new Error('CSV 需要昵称、抖音号，以及 sec_uid 或主页链接列');
  const nonEmptyRows = rows
    .map((r, i) => ({ r, rowNo: i + 2 }))
    .filter(({ r }) => r.some((cell) => String(cell || '').trim() !== ''));
  const items = nonEmptyRows.map(({ r, rowNo }) => {
    const linkedId = (r[link] || '').trim().match(/^https?:\/\/(?:www\.)?douyin\.com\/user\/([\w-]+)\/?(?:[?#].*)?$/i)?.[1];
    const given = unescapeFormula((r[sec] || '').trim());
    if (given && linkedId && given !== linkedId) throw new Error('第 ' + rowNo + ' 行的链接与账号标识不符');
    const flag = (r[keep] || '').trim();
    if (!['', '0', '1'].includes(flag)) throw new Error('第 ' + rowNo + ' 行保留标记无效');
    return {
      sec_uid: given || linkedId,
      nickname: unescapeFormula((r[nick] || '').trim()),
      douyin_id: unescapeFormula((r[id] || '').trim()),
      keep: flag === '1',
      explicitUnfollow: flag === '0',
    };
  });
  return { items, hasKeepCol: keep >= 0 };
}

function decisionItems(text) {
  return text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((line) => line.trim()).map((line, i) => {
    const fields = line.split('\t');
    if (fields.length !== 4) {
      throw new Error('第 ' + (i + 1) + ' 行不是画廊导出的四列决定名单');
    }
    const sec_uid = fields[0].trim();
    const nickname = unescapeFormula(fields[1].trim());
    const douyin_id = unescapeFormula(fields[2].trim());
    const decision = fields[3].trim();
    if (!['保留', '取关', '未审', '未标', '待复核'].includes(decision)) {
      throw new Error('第 ' + (i + 1) + ' 行不是画廊导出的四列决定名单');
    }
    return { sec_uid, nickname, douyin_id, decision, keep: decision !== '取关' };
  });
}

export function loadUnfollowList(file, limit = 0, { completedIds = null } = {}) {
  const text = fs.readFileSync(file, 'utf8');
  const items = /\.(txt|tsv)$/i.test(file) ? decisionItems(text) : parseCsvItems(text).items;
  if (!items.length) throw new Error('名单为空');
  const keeps = JSON.parse(fs.readFileSync('data/user_keep_list.json', 'utf8'));
  const bans = JSON.parse(fs.readFileSync('data/ban_latest.json', 'utf8'));
  if (!Array.isArray(keeps?.keeps) || !Array.isArray(bans)) throw new Error('保护名单或核验文件格式错误');
  const protectedIds = new Set([...keeps.keeps.map((d) => d.sec_uid), ...bans.filter((d) => d.status === 'banned').map((d) => d.sec_uid)]);
  const unique = new Map();
  for (const item of items) {
    if (!item.sec_uid || !/^[\w-]+$/.test(item.sec_uid)) throw new Error('名单中有缺失或无效的 sec_uid');
    const existing = unique.get(item.sec_uid);
    if (existing && (normText(existing.nickname) !== normText(item.nickname) || existing.douyin_id !== item.douyin_id)) {
      throw new Error('同一账号出现了不一致的身份信息');
    }
    const normalized = {
      sec_uid: item.sec_uid,
      nickname: item.nickname,
      douyin_id: item.douyin_id,
      keep: Boolean(item.keep) || protectedIds.has(item.sec_uid) || Boolean(existing?.keep),
    };
    unique.set(item.sec_uid, normalized);
  }
  const active = [...unique.values()].filter((d) => !d.keep);
  const candidates = completedIds ? active.filter((d) => !completedIds.has(d.sec_uid)) : active;
  const completed = active.length - candidates.length;
  return { total: items.length, duplicate: items.length - unique.size, excluded: unique.size - active.length, completed, items: limit ? candidates.slice(0, limit) : candidates };
}

export function readKeepList(dataDir = 'data') {
  const file = path.join(dataDir, 'user_keep_list.json');
  const list = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { keeps: [] };
  if (!list || typeof list !== 'object' || Array.isArray(list) || !Array.isArray(list.keeps)) {
    throw new Error('保留名单 user_keep_list.json 格式错误');
  }
  return { file, list };
}

export function syncKeepEntries(entries, { dataDir = 'data' } = {}) {
  const { file, list } = readKeepList(dataDir);
  const bySec = new Map();
  for (const item of list.keeps) {
    if (item?.sec_uid && /^[\w-]+$/.test(item.sec_uid) && !bySec.has(item.sec_uid)) {
      bySec.set(item.sec_uid, { ...item });
    }
  }
  const touched = new Set();
  const countedAdded = new Set();
  const countedUpdated = new Set();
  let added = 0;
  let updated = 0;
  const now = new Date().toISOString();
  for (const entry of entries || []) {
    const sec = String(entry?.sec_uid || '').trim();
    if (!sec || !/^[\w-]+$/.test(sec)) throw new Error('保留名单中包含缺失或无效的 sec_uid');
    const nickname = String(entry?.nickname || '').trim();
    const douyin_id = String(entry?.douyin_id || '').trim();
    const existing = bySec.get(sec);
    if (existing) {
      let changed = false;
      if (nickname && existing.nickname !== nickname) { existing.nickname = nickname; changed = true; }
      if (douyin_id && existing.douyin_id !== douyin_id) { existing.douyin_id = douyin_id; changed = true; }
      if (changed && !countedAdded.has(sec) && !countedUpdated.has(sec)) {
        countedUpdated.add(sec);
        updated++;
      }
    } else {
      bySec.set(sec, { sec_uid: sec, nickname, douyin_id, added_at: now });
      countedAdded.add(sec);
      added++;
    }
    touched.add(sec);
  }
  if (added > 0 || updated > 0 || !fs.existsSync(file)) {
    writeJson(file, { ...list, keeps: [...bySec.values()] }, 2);
  }

  const regFile = path.join(dataDir, 'unfollow_registry.json');
  if (touched.size > 0 && fs.existsSync(regFile)) {
    const reg = JSON.parse(fs.readFileSync(regFile, 'utf8'));
    if (!reg || !reg.entries || typeof reg.entries !== 'object' || Array.isArray(reg.entries)) {
      throw new Error('登记表格式错误');
    }
    if (Array.isArray(reg.refollow_alerts)) {
      const nextAlerts = reg.refollow_alerts.filter((a) => !touched.has(a?.sec_uid));
      if (nextAlerts.length !== reg.refollow_alerts.length) {
        reg.refollow_alerts = nextAlerts;
        reg.updated = now;
        writeJson(regFile, reg);
      }
    }
  }
  return { added, updated, total: bySec.size };
}

export function importKeepFromFile(file, { dataDir = 'data' } = {}) {
  const text = fs.readFileSync(file, 'utf8');
  const isDecision = /\.(txt|tsv)$/i.test(file);
  let items;
  if (isDecision) {
    items = decisionItems(text);
    if (!items.length) throw new Error('名单为空');
  } else {
    const parsed = parseCsvItems(text);
    if (!parsed.hasKeepCol) throw new Error('CSV 缺少保留标记列（保留 或 保留(填1则跳过)）');
    items = parsed.items;
    if (!items.length) throw new Error('名单为空');
  }

  const seen = new Map();
  const kept = new Map();
  for (const item of items) {
    if (!item.sec_uid || !/^[\w-]+$/.test(item.sec_uid)) throw new Error('名单中有缺失或无效的 sec_uid');
    const prev = seen.get(item.sec_uid);
    if (prev && (normText(prev.nickname) !== normText(item.nickname) || prev.douyin_id !== item.douyin_id)) {
      throw new Error('同一账号出现了不一致的身份信息');
    }
    const wantKeep = isDecision ? item.decision === '保留' : item.keep;
    const wantUnfollow = isDecision ? item.decision === '取关' : Boolean(item.explicitUnfollow);
    if (prev && ((prev.wantKeep && wantUnfollow) || (prev.wantUnfollow && wantKeep))) {
      throw new Error('同一账号在名单中同时存在保留与取关决定');
    }
    seen.set(item.sec_uid, {
      nickname: item.nickname || prev?.nickname || '',
      douyin_id: item.douyin_id || prev?.douyin_id || '',
      wantKeep: Boolean(prev?.wantKeep || wantKeep),
      wantUnfollow: Boolean(prev?.wantUnfollow || wantUnfollow),
    });
    if (wantKeep) {
      kept.set(item.sec_uid, {
        sec_uid: item.sec_uid,
        nickname: item.nickname,
        douyin_id: item.douyin_id,
      });
    }
  }

  const matchedEntries = [...kept.values()];
  const stats = syncKeepEntries(matchedEntries, { dataDir });
  return { fileTotal: items.length, matched: matchedEntries.length, ...stats };
}

export function removeKeepIds(ids, { dataDir = 'data' } = {}) {
  const targetSet = new Set((ids || []).map((id) => String(id || '').trim()).filter(Boolean));
  const { file, list } = readKeepList(dataDir);
  const next = list.keeps.filter((k) => !targetSet.has(k?.sec_uid));
  const removed = list.keeps.length - next.length;
  if (removed > 0) writeJson(file, { ...list, keeps: next }, 2);
  return { removed, total: next.length };
}
