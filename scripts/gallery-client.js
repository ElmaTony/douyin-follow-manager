const { data: DATA, union, receipts: initialReceipts, key: KEY, rowKey: ROWKEY, groups: GROUPS, presetKeep, protectedIds, filters: FILTERS, snapshotAt, timeZone, defaultTheme: DEFAULT_THEME = 'auto' } =
  JSON.parse(document.getElementById('gallery-data').textContent);
const currentGallery = document.querySelector('nav [aria-current="page"]').getAttribute('href');
const byId = new Map(DATA.map(d => [d.sec_uid, d]));
const protectedSet = new Set(protectedIds);
const $ = id => document.getElementById(id);
const esc = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const profile = sec => 'https://www.douyin.com/user/' + encodeURIComponent(sec);
let receipts = initialReceipts || {};
const completed = sec => Date.parse(receipts[sec]?.at)>=Date.parse(snapshotAt);
const fixedLabel = d => (completed(d.sec_uid) ? '已取关登记' : '') || d.badgeFix || (protectedSet.has(d.sec_uid) ? '名单保留' : '');
const fmt = n => n >= 10000 ? (n / 10000).toFixed(1) + '万' : String(n ?? '—');

const themeKey = 'guanxu:theme:' + new URL('.', location.href).href;
const themeLabels = { auto: '跟随系统', light: '浅色宣纸', dark: '深色松烟' };
const fallbackTheme = DEFAULT_THEME === 'light' || DEFAULT_THEME === 'dark' ? DEFAULT_THEME : 'auto';
function readThemePref() {
  try {
    const val = localStorage.getItem(themeKey);
    if (val === 'light' || val === 'dark' || val === 'auto') return val;
    return fallbackTheme;
  } catch { return fallbackTheme; }
}
let currentThemeMode = readThemePref();
function applyTheme(mode) {
  const normalized = mode === 'light' || mode === 'dark' ? mode : 'auto';
  currentThemeMode = normalized;
  if (normalized === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = normalized;
  const btn = $('themeToggle');
  if (btn) {
    btn.dataset.mode = normalized;
    const label = btn.querySelector('.theme-label');
    if (label) label.textContent = themeLabels[normalized];
    const sysDark = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const activeDesc = normalized === 'auto' ? ('跟随系统，当前' + (sysDark ? '深色松烟' : '浅色宣纸')) : themeLabels[normalized];
    btn.setAttribute('aria-label', '切换画廊主题（当前：' + activeDesc + '）');
    btn.title = '当前主题：' + activeDesc + '（点击切换：跟随系统 / 浅色宣纸 / 深色松烟）';
  }
}
applyTheme(currentThemeMode);
if (typeof window.matchMedia === 'function') {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
    if (currentThemeMode === 'auto') applyTheme('auto');
  });
}
$('themeToggle')?.addEventListener('click', () => {
  const current = currentThemeMode;
  const sysDark = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const order = sysDark ? ['auto', 'light', 'dark'] : ['auto', 'dark', 'light'];
  const next = order[(order.indexOf(current) + 1) % order.length];
  try {
    if (next === 'auto' && fallbackTheme === 'auto') localStorage.removeItem(themeKey);
    else localStorage.setItem(themeKey, next);
  } catch {}
  applyTheme(next);
});

let state = readMarks();
const preset = new Set(presetKeep);
function effectiveMark(sec,stored) {
  return stored==='none' ? '' : stored || (preset.has(sec) ? 'keep' : '');
}
const markOf = sec => effectiveMark(sec,state[sec]);
let linkedAccount = false, linkedAccountId = '';
let cursor = 0;
try {
  const revisionKey = ROWKEY + ':snapshot';
  const previous = localStorage.getItem(revisionKey);
  if (previous && previous !== snapshotAt) localStorage.setItem(ROWKEY,'0');
  if (snapshotAt) localStorage.setItem(revisionKey,snapshotAt);
} catch {}
const viewKey = ROWKEY + ':view';
let filter = 'all';
function restoreView() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(viewKey)); } catch {}
  try { cursor = Math.max(0,parseInt(localStorage.getItem(ROWKEY),10) || 0); } catch { cursor = 0; }
  filter = FILTERS.some(f=>f.id === saved?.filter) ? saved.filter : 'all';
  for (const id of ['sortOrder','markFilter']) {
    const select = $(id);
    select.value = [...select.options].some(o=>o.value === saved?.[id]) ? saved[id] : select.options[0].value;
  }
  if ($('markFilter').value === 'conflict' && !DATA.some(d => !fixedLabel(d) && markOf(d.sec_uid) === 'conflict')) {
    $('markFilter').value = 'all';
  }
  $('search').value = typeof saved?.search === 'string' ? saved.search : '';
  $('multiOnly').checked = saved?.multiOnly === true;
  $('changedOnly').checked = !$('changedOnly').disabled && saved?.changedOnly === true;
}
let visible = [];
let copyingBatch = false;
let markingInViewer = false;
let replayBatch = false;
let undoing = false;
let searchComposing = false;
const activeDecisions = new Set();
const sessionKey = KEY+':review-session:'+new URL('.',location.href).href;
let savedSession;
try { savedSession = JSON.parse(sessionStorage.getItem(sessionKey)); } catch {}
if (!savedSession || savedSession.snapshot !== snapshotAt) savedSession = {snapshot:snapshotAt};
const undoKey = decisionPrefix+'undo:'+snapshotAt;
let historyStack = readHistory();
function saveSession() {
  try { sessionStorage.setItem(sessionKey,JSON.stringify(savedSession)); } catch {}
}
function updateUndo() {
  const last = latestUndo();
  const busyInLb = typeof markingInViewer !== 'undefined' && markingInViewer;
  for (const id of ['undo','lbUndo']) {
    $(id).disabled = !last || undoing || (id==='lbUndo' && busyInLb);
    $(id).textContent = linkedAccount ? '撤销此博主标记' : id==='undo' ? '撤销上次标记' : '撤销上一笔';
    $(id).title = last ? '撤销对 '+byId.get(last.sec).nickname+' 的标记（三个画廊同步，快捷键 Z）' : '这次浏览还没有可撤销的标记';
  }
}
updateUndo();
function viewSignature() {
  return JSON.stringify([filter,$('search').value,$('markFilter').value,$('sortOrder').value,$('multiOnly').checked,$('changedOnly').checked]);
}
function rememberPosition() {
  if (linkedAccount) return;
  const limit = Math.max(document.querySelector('.mast').getBoundingClientRect().bottom,
    document.querySelector('.controls').getBoundingClientRect().bottom,0);
  const row = [...document.querySelectorAll('.card')].find(el=>el.getBoundingClientRect().bottom>limit);
  savedSession.position = {signature:viewSignature(),y:scrollY,sec:row?.dataset.sec,top:row?.getBoundingClientRect().top};
  saveSession();
}
function restorePosition() {
  const pos = savedSession.position;
  if (!pos || pos.signature!==viewSignature() || linkedAccount) return;
  const card = pos.sec && $('content').querySelector('[data-sec="'+CSS.escape(pos.sec)+'"]');
  window.scrollTo(0,card && pos.y>300 ? scrollY+card.getBoundingClientRect().top-pos.top : pos.y);
}
window.addEventListener('pagehide',rememberPosition);
const searchText = new Map(DATA.map(d => [d.sec_uid, [
  d.sec_uid, d.nickname, d.previousName, d.douyin_id, ...(d.posts || []).map(p=>p.caption), ...(d.captions || []), ...(d.extraLines || []).map(line => line.text)
].filter(Boolean).join(' ').normalize('NFKC').toLowerCase()]));
function clearAccountLink({ keepSearch = false } = {}) {
  if (!linkedAccount) return;
  if (!keepSearch && $('search').value === linkedAccountId) {
    try {
      const saved = JSON.parse(localStorage.getItem(viewKey));
      $('search').value = typeof saved?.search === 'string' ? saved.search : '';
    } catch {
      $('search').value = '';
    }
  }
  linkedAccount = false;
  linkedAccountId = '';
  $('returnToList').hidden = true;
  $('backToSource').hidden = true;
  $('linkNotice').hidden = true;
  const url = new URL(location.href);
  url.hash = '';
  history.replaceState(history.state,'',url);
}
function changeView({ keepSearch = false } = {}) {
  replayBatch = false;
  clearAccountLink({ keepSearch });
  setCursor(0);
  try { localStorage.setItem(viewKey, JSON.stringify({
    filter, changedOnly: $('changedOnly').checked, multiOnly: $('multiOnly').checked, sortOrder: $('sortOrder').value, markFilter: $('markFilter').value, search: $('search').value
  })); } catch {}
  render();
}
let toastTimer, lbToastTimer;
function syncLbReviewStatus() {
  if (typeof lbEl === 'undefined' || !lbEl?.open) return;
  const d = byId.get(lb.sec);
  if (!d) return;
  const locked = fixedLabel(d);
  const mark = markOf(d.sec_uid);
  const statusEl = $('lbReviewStatus');
  statusEl.textContent = locked || ({ keep: '已标保留', unf: '已标取关', conflict: '旧标记冲突 · 请重新选择' }[mark] || '未标记');
  statusEl.dataset.state = locked ? 'locked' : (mark || 'none');
  $('lbKeep')?.setAttribute('aria-pressed', String(!locked && mark === 'keep'));
  $('lbUnf')?.setAttribute('aria-pressed', String(!locked && mark === 'unf'));
}
function hideLbToast() {
  clearTimeout(lbToastTimer);
  lbToastTimer = null;
  $('lbToast')?.classList.remove('on');
}
function flashLbStatus(message) {
  if (typeof lbEl === 'undefined' || !lbEl?.open) return;
  const toastEl = $('lbToast');
  if (!toastEl) return;
  toastEl.textContent = message;
  toastEl.classList.add('on');
  clearTimeout(lbToastTimer);
  lbToastTimer = setTimeout(() => {
    lbToastTimer = null;
    toastEl.classList.remove('on');
  }, 2800);
}
function toast(message) {
  if (typeof lbEl !== 'undefined' && lbEl?.open) {
    flashLbStatus(message);
    return;
  }
  if ($('queue')?.open) $('queueMessage').textContent = message;
  $('toast').textContent = message;
  $('toast').classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('on'), 2800);
}
function setCursor(value) {
  cursor = value;
  if (linkedAccount) return;
  try { localStorage.setItem(ROWKEY, String(cursor)); } catch {}
}
function matches(d) {
  if ($('changedOnly').checked && !d.changes?.length) return false;
  if ($('multiOnly').checked && !d.alsoIn?.length) return false;
  const status = $('markFilter').value;
  const unmarkedNoCover = status === 'none-no-cover';
  if (unmarkedNoCover && d.covers?.length) return false;
  if (status !== 'all' && (fixedLabel(d) || (markOf(d.sec_uid) || 'none') !== (unmarkedNoCover ? 'none' : status))) return false;
  switch (filter) {
    case 'all': return true;
    case 'cand': return !fixedLabel(d);
    case 'few': return !fixedLabel(d) && d.works >= 1 && d.works <= 5;
    case 'some': return !fixedLabel(d) && d.works >= 6 && d.works < 20;
    case 'renamed': return d.renamed;
    case 'recentRename': return d.recentRename;
    case 'shift': return d.contentShift;
    case 'zero': return !fixedLabel(d) && d.works === 0;
    case 'banned': return d.banned;
    case 'uncertain': return d.uncertain;
    case 'high': case 'mid': return d.tier === filter;
    default: return d.group === filter;
  }
}
function counters() {
  let none = 0, keep = 0, unf = 0, conflicts = 0;
  for (const d of DATA) {
    if (fixedLabel(d)) continue;
    const mark = markOf(d.sec_uid);
    if (mark === 'keep') keep++;
    else if (mark === 'unf') unf++;
    else if (mark === 'conflict') conflicts++;
    else if (!mark) none++;
  }
  $('cNone').textContent = none;
  $('conflicts').hidden = !conflicts;
  $('conflicts').textContent = '旧标记有冲突（'+conflicts+' 位）';
  $('markFilter').querySelector('[value="conflict"]').hidden = !conflicts && $('markFilter').value!=='conflict';
  $('cKeep').textContent = keep;
  $('cUnf').textContent = unf;
}
function covers(d) {
  const srcs = (d.covers || []).slice(0, 3);
  const works = d.posts?.filter(p=>p.cover);
  if (!srcs.length) return `<div class="no-cover"><i class="frame-icon"></i>${esc(d.noneText || '暂无封面')}</div>`;
  return `<div class="covers">${srcs.map((src, i) => `<button class="cover" data-i="${i}" aria-label="查看第 ${i + 1} 张封面">
    <span class="fallback" hidden><i class="frame-icon"></i>封面暂不可用</span>
    <img loading="lazy" src="${esc(src)}" data-alternate="${esc(works?.[i]?.alternateCover || '')}" alt=""><span class="idx">${i + 1} / ${d.covers.length}</span></button>`).join('')}</div>`;
}
function workUrl(p) {
  return p && /^\d+$/.test(p.id) ? 'https://www.douyin.com/'+(p.type==='note'?'note/':'video/')+p.id : '';
}
const workCalendar = new Intl.DateTimeFormat('zh-CN',{timeZone});
function workDate(p) {
  return p.time > 1e9 && p.time < 4.1e9 ? workCalendar.format(new Date(p.time*1000)) : '';
}
function workItems(d) {
  return d.posts.map(p => {
    const url = workUrl(p), title = esc(p.caption || '无文案');
    return '<li><time>'+esc(workDate(p))+'</time> '+(url ? '<a href="'+url+'" target="_blank" rel="noopener noreferrer">'+title+' ↗</a>' : title)+'</li>';
  }).join('');
}
function workList(d) {
  return d.posts?.length ? '<details class="works"><summary>近期可见作品（'+d.posts.length+'）</summary></details>' : '';

}
const galleryFiles = new Set([...document.querySelectorAll('nav a')].map(a=>a.getAttribute('href')));
function sourceTrail(params) {
  const trail=(params.get('via') || params.get('from') || '').split(',');
  return trail.every(name=>galleryFiles.has(name)) ? trail.slice(-12) : [];
}
function authorLink(file,sec,trail,rootFocused) {
  const hash=new URLSearchParams({account:sec,at:snapshotAt});
  if (trail.length) {
    hash.set('from',trail.at(-1)); hash.set('via',trail.join(','));
    if (rootFocused) hash.set('focused','1');
  }
  return file+'#'+hash;
}
let incomingTrail=[], rootFocused=false;
function badgeTone(text) {
  if (text.includes('旧标记冲突') || text === '异常保留' || text === '改名+内容转向') return 'b-warn';
  if (text === '已取关登记') return 'b-done';
  if (text === '名单保留' || text === '已标保留') return 'b-keep';
  if (text === '私密' || text === '本轮暂缓' || text.includes('待核')) return 'b-muted';
  if (text.includes('变化') || text.includes('改名') || text.includes('回退') || text.includes('新增关注') || text.includes('无可见日期') || text.includes('历史名称不同')) return 'b-change';
  return '';
}
function card(d) {
  const locked = fixedLabel(d), mark = markOf(d.sec_uid), url = profile(d.sec_uid);
  const badges = [...(d.tags || []).filter(t => !(locked && t === '已标保留'))].map(text => ({ text, cls: badgeTone(text) }));
  for (const label of d.changes || []) {
    if (!badges.some(b => b.text === label)) badges.push({ text: label, cls: 'b-change' });
  }
  if (!locked && mark==='conflict') badges.push({ text: '旧标记冲突 · 请重新选择', cls: 'b-warn' });
  if (d.secret) badges.push({ text: '私密', cls: 'b-muted' });
  if (locked) badges.push({ text: locked, cls: badgeTone(locked) });
  const lines = d.extraLines || [];
  const detailsForCard = !locked && mark==='conflict' ? [{cls:'warn',text:conflictDetail(d.sec_uid)},...lines] : lines;
  const extras = detailsForCard.filter(x => x?.text).map(x =>
    `<p class="extra ${x.cls === 'warn' ? 'warn' : x.cls === 'bad' ? 'bad' : ''}" title="${esc(x.text)}">${esc(x.text)}</p>`).join('');
  const details = [d.works != null ? '作品 ' + esc(d.works) : '', d.followers != null ? '粉丝 ' + esc(fmt(d.followers)) : ''].filter(Boolean);
  if (d.dateStr) details.push((d.fromHistory ? '最近已知发布（上次曾看到） ' : '最近可见发布 ') + esc(d.dateStr) + '（距快照 ' + esc(d.gap) + ' 天）');
  return `<article class="card ${locked ? 'fixed' : mark === 'keep' ? 'keep' : mark === 'unf' ? 'unf' : ''}" data-sec="${esc(d.sec_uid)}">
    <div class="info"><div class="row1"><a class="nick" data-profile="${esc(d.sec_uid)}" href="${url}" target="_blank" rel="noopener noreferrer">${esc(d.nickname)}</a><a class="plink" data-profile="${esc(d.sec_uid)}" href="${url}" target="_blank" rel="noopener noreferrer">${profileLabel(d.sec_uid)}</a></div>
    <div class="account-id">抖音号 ${esc(d.douyin_id || '—')}</div></div>
    ${covers(d)}
    <div class="body"><div class="meta">${details.join('　·　')}</div>
    ${badges.length ? '<div class="badges">' + badges.map(b => '<span' + (b.cls ? ' class="' + b.cls + '"' : '') + '>' + esc(b.text) + '</span>').join('') + '</div>' : ''}
    ${(d.changeFacts || []).map(f=>'<p class="meta">'+esc(f)+'</p>').join('')}${extras}${workList(d)}
    ${(d.alsoIn || []).map(g=>'<a class="other-gallery" href="'+esc(authorLink(g.href,d.sec_uid,[...incomingTrail,currentGallery],rootFocused))+'">'+esc(g.name)+(g.note ? ' · '+esc(g.note) : '')+' ↗</a>').join('')}</div>
    <div class="ops">${locked ? `<button class="b-lock" disabled>${esc(locked)} · 不可标记</button>` :
      `<button class="b-unf" data-mark="unf" aria-pressed="${mark === 'unf'}">待取关</button>
       <button class="b-keep" data-mark="keep" aria-pressed="${mark === 'keep'}">保留</button>
       <button class="b-reset" data-mark="none" ${mark ? '' : 'disabled'} title="移出已决定名单，回到未标记队列">移回未审</button>`}</div></article>`;
}
function render() {
  const params = new URLSearchParams(location.hash.slice(1));
  incomingTrail = linkedAccount ? sourceTrail(params) : [];
  rootFocused = linkedAccount && (!incomingTrail.length || params.get('focused')==='1');
  updateUndo();
  const query = $('search').value.trim().normalize('NFKC').toLowerCase();
  const terms = query ? query.split(/\s+/).filter(Boolean) : [];
  visible = DATA.filter(d => {
    if (!matches(d)) return false;
    if (linkedAccount) return d.sec_uid === linkedAccountId;
    if (!terms.length) return true;
    const text = searchText.get(d.sec_uid);
    return terms.every(term => text.includes(term));
  });
  const order = $('sortOrder').value;
  if (order === 'oldest') visible.sort((a, b) => (b.gap ?? -1) - (a.gap ?? -1));
  if (order === 'followers') visible.sort((a,b) => (b.followers ?? -1) - (a.followers ?? -1));
  if (cursor > visible.length) setCursor(visible.length);
  const grid = rows => '<div class="grid">' + rows.map(card).join('') + '</div>';
  let html = '';
  if (linkedAccount && !byId.has(linkedAccountId)) html='<div class="empty"><strong>当前快照中，这位博主没有命中本画廊</strong><p>可返回来源画廊，或查看本画廊原列表。</p></div>';
  else if (!DATA.length) html = '<div class="empty"><strong>这次快照没有需要在此审阅的账号</strong></div>';
  else if (!visible.length) html = '<div class="empty"><strong>没有匹配的账号</strong><p>可更换筛选条件或搜索词。</p></div>';
  else if (order === 'default' && filter === 'all' && GROUPS.length) {
    for (const group of GROUPS) {
      const rows = visible.filter(d => d.group === group.id);
      if (rows.length) html += `<div class="group"><h2>${esc(group.name)}</h2><span>${rows.length} 人 · 粉丝升序</span></div>${grid(rows)}`;
    }
  } else html = grid(visible);
  $('content').innerHTML = html;
  $('clearFilters').hidden = linkedAccount || !(query || filter !== 'all' || $('markFilter').value !== 'all' ||
    $('multiOnly').checked || $('changedOnly').checked || order !== 'default');
  updateExport();
  $('resultCount').textContent = `当前结果　${visible.length} 人`;
  document.querySelectorAll('[data-f]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.f === filter)));
  counters();
  rowPos();
}
document.addEventListener('error', event => {
  const img = event.target;
  if (img.tagName !== 'IMG') return;
  if (img.dataset.alternate) {
    const url = img.dataset.alternate;
    delete img.dataset.alternate;
    img.src = url;
    return;
  }
  const fallback = img.parentElement?.querySelector('.fallback,.missing');
  if (fallback) { img.hidden = true; fallback.hidden = false; }
}, true);
$('content').addEventListener('toggle', e => {
  const details = e.target;
  if (details.matches('details.works') && details.open && !details.querySelector('ol')) {
    details.insertAdjacentHTML('beforeend','<ol>'+workItems(byId.get(details.closest('.card').dataset.sec))+'</ol>');
  }
},true);
let lastPointerDecision;
$('content').addEventListener('keydown',e=>{
  if (e.repeat && ['Enter',' '].includes(e.key) && e.target.closest('[data-mark]')) e.preventDefault();
});
$('content').addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  const row = button.closest('.card');
  if (!row) return;
  const sec = row.dataset.sec;
  if (button.classList.contains('cover')) { openLb(sec, Number(button.dataset.i)); return; }
  const mark = button.dataset.mark;
  if (!mark || event.detail>1 || fixedLabel(byId.get(sec))) return;
  if (event.detail>0) {
    const last=lastPointerDecision;
    if (last && last.sec!==sec && event.timeStamp-last.time<400 &&
        Math.hypot(event.clientX-last.x,event.clientY-last.y)<5) return;
    lastPointerDecision={sec,time:event.timeStamp,x:event.clientX,y:event.clientY};
  }
  void applyDecision(sec,mark);
});
async function applyDecision(sec,mark) {
  if (activeDecisions.has(sec)) return false;
  activeDecisions.add(sec);
  try {
    const seen = markOf(sec);
    return await withDecisionLock(sec,()=>{
      const previous = recordFor(sec);
      const current = previous?.mark ?? readLegacy()[sec] ?? '';
      const effective = effectiveMark(sec,readMarks([sec])[sec]);
      if (effective !== seen) {
        state = readMarks(); render(); toast('此账号刚在其他页更改，请核对后再标记'); return false;
      }
      if (mark === 'none' && seen === '' && !current) return true;
      if (seen === mark && (current === mark || (mark === 'keep' && !current && preset.has(sec)))) return true;
      const rev = crypto.randomUUID();
      localStorage.setItem(decisionPrefix+sec,JSON.stringify({mark,rev,at:new Date().toISOString()}));
      state[sec] = mark;
      historyStack.push({sec,previous,rev,index:lbEl.open && lb.sec===sec ? lb.idx : 0});
      if (historyStack.length>50) historyStack.shift();
      persistHistory(); updateUndo();
      const row = $('content').querySelector('.card[data-sec="'+CSS.escape(sec)+'"]');
      if (row && current!=='conflict') updateMarkedRow(row,sec,markOf(sec),mark);
      else {
        const conflictIdx = visible.findIndex(d => d.sec_uid === sec);
        const hadFocus = Boolean(row && row.contains(document.activeElement));
        render();
        if (hadFocus && (typeof lbEl === 'undefined' || !lbEl.open)) {
          if (visible.length) {
            const nextSec = visible[Math.min(Math.max(0, conflictIdx), visible.length - 1)].sec_uid;
            const targetMark = mark === 'none' ? 'none' : (markOf(sec) || 'keep');
            const nextCard = $('content').querySelector('[data-sec="' + CSS.escape(nextSec) + '"]');
            (nextCard?.querySelector('[data-mark="' + targetMark + '"]:not(:disabled)') ||
              nextCard?.querySelector('.b-keep:not(:disabled), .b-unf:not(:disabled), .cover'))?.focus({preventScroll:true});
          } else $('markFilter').focus({preventScroll:true});
        }
      }
      return true;
    });
  } finally {
    activeDecisions.delete(sec);
  }
}
function updateMarkedRow(row,sec,mark,actionMark=mark,{ preserveFocus = false }={}) {
  const rowHadFocus = row.contains(document.activeElement);
  const shouldMoveFocus = !preserveFocus || rowHadFocus;
  if (!matches(byId.get(sec))) {
    const index = visible.findIndex(d => d.sec_uid === sec);
    if (index < 0) { render(); return; }
    if (index < cursor) setCursor(Math.max(0, cursor - 1));
    visible = visible.filter((_, i) => i !== index);
    const grid = row.parentElement;
    row.remove();
    if (!visible.length) {
      render();
      if (shouldMoveFocus && (typeof lbEl === 'undefined' || !lbEl.open)) $('markFilter').focus({preventScroll:true});
      return;
    }
    const heading = grid.previousElementSibling;
    if (heading?.classList.contains('group')) {
      if (grid.childElementCount) heading.querySelector('span').textContent = grid.childElementCount + ' 人 · 粉丝升序';
      else { heading.remove(); grid.remove(); }
    }
    $('resultCount').textContent = '当前结果　' + visible.length + ' 人';
    rowPos();
    updateExport();
    counters();
    const nextSec = visible[Math.min(index,visible.length - 1)].sec_uid;
    if (shouldMoveFocus && (typeof lbEl === 'undefined' || !lbEl.open)) {
      const targetMark = actionMark === 'none' ? 'none' : (mark || 'keep');
      const nextCard = $('content').querySelector('[data-sec="' + CSS.escape(nextSec) + '"]');
      (nextCard?.querySelector('[data-mark="' + targetMark + '"]:not(:disabled)') ||
        nextCard?.querySelector('.b-keep:not(:disabled), .b-unf:not(:disabled), .cover'))?.focus({preventScroll:true});
    }
  } else {
    row.classList.toggle('keep', mark === 'keep');
    row.classList.toggle('unf', mark === 'unf');
    const resetBtn = row.querySelector('.b-reset');
    if (document.activeElement === resetBtn && !mark) {
      row.querySelector('.b-unf:not(:disabled), .b-keep:not(:disabled), .cover')?.focus({preventScroll:true});
    }
    resetBtn.disabled=!mark;
    row.querySelectorAll('.b-keep,.b-unf').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mark === mark)));
    counters(); updateExport();
  }
}
async function undoDecision(showInViewer) {
  if (undoing) return;
  const last = latestUndo();
  if (!last) return;
  undoing = true;
  updateUndo();
  try {
    await withDecisionLock(last.sec,()=>{
      if (!historyStack.includes(last)) return;
      const same = recordFor(last.sec)?.rev === last.rev;
      if (same) {
        if (last.previous) localStorage.setItem(decisionPrefix+last.sec,JSON.stringify(last.previous));
        else localStorage.removeItem(decisionPrefix+last.sec);
      }
      historyStack.splice(historyStack.indexOf(last),1);
      if (typeof skippedInPreview !== 'undefined') skippedInPreview.delete(last.sec);
      persistHistory();
      state = readMarks(); render();
      const author = byId.get(last.sec);
      const message = same ? '已撤销：'+author.nickname : '此决定已有更新，已保留较新的标记';
      if (showInViewer && lbEl.open && same && visible.includes(author) && author.covers?.length) {
        openLb(last.sec,last.index || 0);
        flashLbStatus(message);
        return;
      }
      if (lbEl.open) {
        if (visible.includes(byId.get(lb.sec))) {
          renderLb();
          flashLbStatus(message);
        } else {
          closeLb();
          toast(message);
        }
      } else {
        toast(message);
        if (document.activeElement === $('undo') && !latestUndo()) {
          const restoredCard = $('content').querySelector('.card[data-sec="'+CSS.escape(last.sec)+'"]');
          (restoredCard?.querySelector('.b-unf:not(:disabled), .b-keep:not(:disabled), .cover') || $('markFilter'))?.focus({preventScroll:true});
        }
      }
    });
  } finally {
    undoing = false;
    updateUndo();
  }
}
$('undo').addEventListener('click',e=>{ if(e.detail<=1) undoDecision(false); });
function refreshDecisions(reason='other-tab') {
  const active = document.activeElement;
  const activeCard = active?.closest?.('.card');
  const activeSec = activeCard?.dataset?.sec || '';
  const activeIdx = activeSec ? visible.findIndex(d => d.sec_uid === activeSec) : -1;
  const activeMark = active?.dataset?.mark || '';
  const activeIsCover = Boolean(active?.classList?.contains('cover'));
  const activeCoverIdx = activeIsCover ? active.dataset.i : '';
  state = readMarks(); historyStack = readHistory(); updateUndo(); render();
  if (lbEl.open) {
    if (visible.includes(byId.get(lb.sec))) renderLb();
    else { closeLb(); toast(reason==='receipt' ? '此账号已登记取关' : '此账号的标记已在其他窗口更改'); }
  } else if (activeSec && (!document.activeElement || document.activeElement === document.body)) {
    let targetCard = $('content').querySelector('.card[data-sec="'+CSS.escape(activeSec)+'"]');
    if (!targetCard && visible.length) {
      const nextSec = visible[Math.min(Math.max(0, activeIdx), visible.length - 1)].sec_uid;
      targetCard = $('content').querySelector('.card[data-sec="'+CSS.escape(nextSec)+'"]');
    }
    const targetEl = targetCard && (
      (activeMark && targetCard.querySelector('[data-mark="'+activeMark+'"]:not(:disabled)')) ||
      (activeIsCover && (targetCard.querySelector('.cover[data-i="'+activeCoverIdx+'"]') || targetCard.querySelector('.cover'))) ||
      targetCard.querySelector('.b-unf:not(:disabled), .b-keep:not(:disabled), .cover')
    );
    (targetEl || $('markFilter'))?.focus({preventScroll:true});
  }
}
window.addEventListener('storage', e => {
  if (e.storageArea!==localStorage) return;
  if (e.key===null || e.key===themeKey) {
    applyTheme(readThemePref());
    if (e.key===themeKey) return;
  }
  if (e.key?.startsWith(decisionPrefix)) {
    const sec=e.key.slice(decisionPrefix.length);
    if (typeof skippedInPreview !== 'undefined') skippedInPreview.delete(sec);
    if (!byId.has(sec)) { state=readMarks(); updateExport(); return; }
    const row=$('content').querySelector('.card[data-sec="'+CSS.escape(sec)+'"]');
    if (row && !fixedLabel(byId.get(sec))) {
      const old=markOf(sec); state=readMarks();
      const mark=markOf(sec);
      if (old!=='conflict' && mark!=='conflict') {
        updateMarkedRow(row,sec,mark,mark,{ preserveFocus: true });
        updateUndo();
        if (lbEl.open) {
          if (visible.includes(byId.get(lb.sec))) renderLb();
          else { closeLb(); toast('此账号的标记已在其他窗口更改'); }
        }
        return;
      }
    }
  }
  if (e.key===null || e.key.startsWith(decisionPrefix) || legacyKeys.includes(e.key)) refreshDecisions();
});
window.addEventListener('pageshow',e=>{
  if (e.persisted) {
    refreshDecisions();
    if (typeof onlineQueue !== 'undefined' && onlineQueue && typeof pollQueue === 'function') void pollQueue();
  }
});
$('conflicts').addEventListener('click',()=>{
  filter='all'; $('search').value=''; $('multiOnly').checked=$('changedOnly').checked=false;
  $('markFilter').value='conflict'; changeView();
});
$('search').addEventListener('compositionstart', () => { searchComposing = true; });
$('search').addEventListener('compositionend', () => { searchComposing = false; changeView({ keepSearch: true }); });
$('search').addEventListener('input', e => { if (!searchComposing && !e?.isComposing) changeView({ keepSearch: true }); });
$('search').addEventListener('keydown', e => {
  if (e.key !== 'Escape' || searchComposing) return;
  e.preventDefault();
  if ($('search').value) {
    $('search').value = '';
    changeView({ keepSearch: true });
  } else {
    $('search').blur();
  }
});
$('sortOrder').addEventListener('change', changeView);
$('markFilter').addEventListener('change', changeView);
$('multiOnly').addEventListener('change', changeView);
$('changedOnly').addEventListener('change', changeView);
document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  if (lbEl?.open || $('queue')?.open) return;
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable) return;
  if (e.key === '/') {
    e.preventDefault();
    $('search').focus();
    $('search').select();
  } else if (e.key.toLowerCase() === 'z' && !$('undo').disabled) {
    e.preventDefault();
    void undoDecision(false);
  }
});
const backTopBtn = $('backTop');
if (backTopBtn) {
  let backTopTick = false;
  const syncBackTop = () => { backTopTick = false; backTopBtn.hidden = scrollY <= 600; };
  window.addEventListener('scroll', () => {
    if (backTopTick) return;
    backTopTick = true;
    requestAnimationFrame(syncBackTop);
  }, { passive: true });
  backTopBtn.addEventListener('click', () => {
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  });
  syncBackTop();
}
function followAccountLink() {
  if (typeof lbEl !== 'undefined' && lbEl?.open) closeLb();
  replayBatch = false;
  const params = new URLSearchParams(location.hash.slice(1));
  const id = params.get('account');
  linkedAccount = Boolean(id);
  linkedAccountId = id || '';
  const notice=$('linkNotice');
  notice.hidden = !linkedAccount || !params.get('at') || params.get('at')===snapshotAt;
  if (!notice.hidden) notice.textContent='来源画廊和本页的快照时间不同，请以本页显示的数据日期为准。';
  $('returnToList').hidden = !linkedAccount;
  const trail=sourceTrail(params);
  const source=[...document.querySelectorAll('nav a')].find(a=>a.getAttribute('href')===trail.at(-1) && !a.hasAttribute('aria-current'));
  const back=$('backToSource');
  back.hidden=!(source && linkedAccount);
  if (!back.hidden) {
    const file=source.getAttribute('href'), root=params.get('focused')==='1';
    back.href=(trail.length>1 || root) ? authorLink(file,id,trail.slice(0,-1),root) : file;
    back.textContent='返回'+source.textContent;
  }
  if (!linkedAccount) { restoreView(); render(); restorePosition(); return; }
  try {
    const saved = JSON.parse(localStorage.getItem(viewKey));
    const sortEl = $('sortOrder');
    sortEl.value = [...sortEl.options].some(o => o.value === saved?.sortOrder) ? saved.sortOrder : sortEl.options[0].value;
  } catch {}
  filter = 'all'; $('markFilter').value = 'all'; $('multiOnly').checked = false; $('changedOnly').checked = false;
  $('search').value = id; setCursor(0); render();
}
window.addEventListener('hashchange',followAccountLink);
$('returnToList').addEventListener('click',()=>{
  replayBatch = false;
  clearAccountLink();
  restoreView();
  render(); restorePosition();
});
$('clearFilters').addEventListener('click',()=>{
  filter = 'all';
  $('search').value = '';
  $('markFilter').value = 'all';
  $('sortOrder').value = 'default';
  $('changedOnly').checked = $('multiOnly').checked = false;
  changeView();
  $('search').focus();
});
$('seg').addEventListener('click', e => {
  const button = e.target.closest('[data-f]');
  if (button) { filter = button.dataset.f; changeView(); }
});
function exportRows(scope) {
  if (scope==='combined') return union.filter(d=>!completed(d.sec_uid) && decided(markOf(d.sec_uid)));
  return scope==='all' ? DATA.filter(d=>!fixedLabel(d)) : visible.filter(d=>!fixedLabel(d));
}
function updateExport() {
  updateQueueButton();
  const scope = $('exportScope');
  const visibleRows = visible.filter(d=>!fixedLabel(d));
  const allRows = exportRows('all');
  const combinedRows = exportRows('combined');
  scope.options[0].textContent = '当前结果（'+visibleRows.length+' 位）';
  scope.options[1].textContent = '整个画廊（'+allRows.length+' 位）';
  scope.options[2].textContent = '三个画廊已标记（'+combinedRows.length+' 位）';
  const rows = scope.value==='combined' ? combinedRows : scope.value==='all' ? allRows : visibleRows;
  const totals={keep:0,unf:0,conflict:0,none:0};
  for (const d of rows) {
    const mark = markOf(d.sec_uid);
    totals[mark || 'none']++;
  }
  $('exportSummary').textContent='待导出：取关 '+totals.unf+' · 保留 '+totals.keep+
    (totals.none?' · 未审 '+totals.none:'')+(totals.conflict?' · 待复核 '+totals.conflict:'');
  $('btnCopy').disabled = $('btnDown').disabled = !rows.length;
}
$('exportScope').addEventListener('change',updateExport);
function decisionList() {
  const field = value => String(value ?? '').replace(/[\t\r\n]+/g, ' ');
  // Refresh the filter as well as the values if another tab just wrote a mark.
  const fresh = readMarks();
  if (Object.keys(fresh).length!==Object.keys(state).length || Object.keys(fresh).some(sec=>fresh[sec]!==state[sec])) {
    state=fresh; render();
  }
  const scope = $('exportScope').value;
  const rows = exportRows(scope);
  return rows.map(d => {
    const mark = markOf(d.sec_uid);
    return [d.sec_uid, d.nickname, d.douyin_id,
      mark === 'keep' ? '保留' : mark === 'unf' ? '取关' : mark === 'conflict' ? '待复核' : '未审'].map(field).join('\t');
  }).join('\n');
}
$('btnCopy').addEventListener('click', async () => {
  const text = decisionList();
  if (!text) { toast('当前导出范围内已无可用记录'); return; }
  try { await navigator.clipboard.writeText(text); toast('决定名单已复制'); }
  catch { toast('复制失败，可使用下载按钮保存名单'); }
});
$('btnDown').addEventListener('click', () => {
  const text = decisionList();
  if (!text) { toast('当前导出范围内已无可用记录'); return; }
  const url = URL.createObjectURL(new Blob([text], {type:'text/plain;charset=utf-8'}));
  const link = document.createElement('a');
  const scope=$('exportScope').value, gallery=document.querySelector('nav [aria-current]').textContent;
  const label=scope==='combined' ? '三个画廊已标记' : gallery+'-'+(scope==='all'?'整个画廊':'当前结果');
  const now=new Date(), pad=n=>String(n).padStart(2,'0');
  const stamp=now.getFullYear()+'-'+pad(now.getMonth()+1)+'-'+pad(now.getDate())+'_'+
    pad(now.getHours())+pad(now.getMinutes())+pad(now.getSeconds());
  link.href=url; link.download='decisions-'+label+'-快照'+document.querySelector('.dateline time').textContent+'-导出'+stamp+'.txt';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
