// A per-author entry prevents edits to two different authors from overwriting one another.
const decisionPrefix = 'guanxu:decision:'+new URL('.',location.href).href+':';
const legacyKeys = ['review_state_v2','stale_state_v1','suspect_state_v1'];
const legacyNames = ['低作品','停更','改名与内容变更'];
let legacyRecords = [];
const legacyRawCache = legacyKeys.map(() => ({ raw: undefined, parsed: {} }));
const recordRawCache = new Map();
const decided = mark => mark === 'keep' || mark === 'unf';
function readLegacy() {
  const result = Object.create(null);
  legacyRecords = legacyKeys.map((key, i) => {
    let raw = null;
    try { raw = localStorage.getItem(key); } catch { return {}; }
    if (legacyRawCache[i].raw === raw) return legacyRawCache[i].parsed;
    let parsed = {};
    try {
      const value = JSON.parse(raw);
      parsed = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    } catch { parsed = {}; }
    legacyRawCache[i].raw = raw;
    legacyRawCache[i].parsed = parsed;
    return parsed;
  });
  for (const records of legacyRecords) {
    for (const [sec,mark] of Object.entries(records)) {
      if (!decided(mark)) continue;
      result[sec] = result[sec] && result[sec] !== mark ? 'conflict' : mark;
    }
  }
  return result;
}
function conflictDetail(sec) {
  return legacyRecords.flatMap((records,i)=>decided(records[sec]) ?
    [legacyNames[i]+'：'+(records[sec]==='keep'?'保留':'取关')] : []).join('，');
}
function recordFor(sec) {
  let raw = null;
  try { raw = localStorage.getItem(decisionPrefix+sec); } catch { return null; }
  const cached = recordRawCache.get(sec);
  if (cached && cached.raw === raw) return cached.parsed;
  let parsed = null;
  try {
    const r = JSON.parse(raw);
    const validMark = r && typeof r === 'object' && !Array.isArray(r) &&
      (r.mark === 'keep' || r.mark === 'unf' || r.mark === 'none');
    parsed = validMark ? r : null;
  } catch { parsed = null; }
  recordRawCache.set(sec, { raw, parsed });
  return parsed;
}
function readMarks(ids=union.map(d=>d.sec_uid)) {
  const marks = Object.create(null);
  try {
    const legacy = readLegacy();
    for (const sec of ids) {
      const record = recordFor(sec);
      const mark = record?.mark ?? legacy[sec];
      const receipt = Object.hasOwn(receipts, sec) ? receipts[sec] : null;
      if (mark==='unf' && receipt && (completed(sec) || (receipt.rev && receipt.rev===record?.rev) ||
          !record?.at || Date.parse(record.at)<=Date.parse(receipt.at))) continue;
      if (mark) marks[sec] = mark;
    }
  } catch { /* The next attempted mark reports a storage failure. */ }
  return marks;
}
function readHistory() {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(undoKey));
    return Array.isArray(parsed) ? parsed.filter(e => e && typeof e === 'object' && typeof e.sec === 'string') : [];
  } catch { return []; }
}
function persistHistory() {
  try { sessionStorage.setItem(undoKey,JSON.stringify(historyStack)); } catch {}
}
function latestUndo() {
  return historyStack.findLast(entry=>byId.has(entry.sec) && !fixedLabel(byId.get(entry.sec)) &&
    (!linkedAccount || entry.sec===linkedAccountId));
}
// Web Locks serialize the read/check/write for edits and undo across Chrome tabs.
async function withDecisionLock(sec,action) {
  const run = async () => {
    try { return await action(); }
    catch (err) {
      if (err?.name === 'QuotaExceededError' || err?.name === 'SecurityError') {
        toast('标记未能保存，请检查浏览器的本地存储权限');
        return false;
      }
      throw err;
    }
  };
  if (typeof navigator?.locks?.request !== 'function') {
    try { return await run(); }
    catch { toast('标记未能保存，请检查浏览器的本地存储权限'); return false; }
  }
  try { return await navigator.locks.request(decisionPrefix+sec, run); }
  catch { toast('标记未能保存，请检查浏览器的本地存储权限'); return false; }
}
