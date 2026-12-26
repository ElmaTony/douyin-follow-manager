let queueJob={running:false,rows:[],message:''}, queueMode='preview', previewRows=[], retryScope=false;
let requesting=false, openingQueue=false, statusRequest=null, pollFailed=false;
let lastJobVersion=null, lastReceiptsVersion=null, pollTimer=null;
const onlineQueue=typeof window.guanxuUnfollow==='function';
const deferredKey='guanxu:queue-defer:'+new URL('.',location.href).href+':';
const unresolved=code=>['failed','unverified','unstarted'].includes(code);
function candidates() { return union.filter(d=>!completed(d.sec_uid) && markOf(d.sec_uid)==='unf'); }
function pendingRows() {
  const revisions=retryScope ? new Map(queueJob.rows.filter(d=>unresolved(d.code)).map(d=>[d.sec,d.rev])) : null;
  return candidates().map(d=>({...d,rev:recordFor(d.sec_uid)?.rev || 'legacy'}))
    .filter(d=>!revisions || (queueJob.stamp===snapshotAt && revisions.get(d.sec_uid)===d.rev));
}
function selectedRows() {
  return [...$('queueRows').querySelectorAll('input:checked')].map(box=>previewRows[Number(box.dataset.index)]);
}
function setQueueBusy(flag) {
  requesting=flag;
  $('queueSelect').disabled=flag || !previewRows.length;
  $('queuePrevious').disabled=flag;
  for (const box of $('queueRows').querySelectorAll('input')) box.disabled=flag;
  if (queueMode==='preview') countSelected();
  else $('queueConfirm').disabled=flag;
}
function countSelected() {
  const n=$('queueRows').querySelectorAll('input:checked').length;
  $('queueSelect').hidden=!previewRows.length;
  $('queueSelect').disabled=requesting;
  $('queueSelect').textContent=n?'全不选':'全选';
  $('queueConfirm').disabled=requesting || !onlineQueue || !n;
  $('queueConfirm').textContent=n?'确认取关这 '+n+' 位':'请选择要取关的博主';
}
function drawPreview(rows,previous) {
  previewRows=rows;
  $('queueRows').innerHTML=rows.map((d,i)=>{
    let saved=null;
    try { saved=localStorage.getItem(deferredKey+d.sec_uid); } catch {}
    const checked=saved!==JSON.stringify([snapshotAt,d.rev]) && (!previous || previous.get(d.sec_uid)===d.rev);
    return '<li><label><input type="checkbox" '+(checked?'checked ':'')+'data-index="'+i+'"><span><strong>'+esc(d.nickname)+'</strong><small>抖音号 '+esc(d.douyin_id || '—')+'</small></span></label></li>';
  }).join('');
  $('queueConfirm').hidden=!rows.length;
  countSelected();
}
function ensureQueueFocus() {
  if (!$('queue').open) return;
  const active=document.activeElement;
  if (!active || !$('queue').contains(active) || active.disabled || active.hidden || active.offsetParent===null) {
    ($('queueRows').querySelector('input:not(:disabled)') || $('queueReturn') || $('queueClose'))?.focus({preventScroll:true});
  }
}
function updateQueueButton() {
  const size=candidates().length;
  $('openQueue').textContent=queueJob.running?'查看取关进度':size?'处理待取关（'+size+'）':queueJob.rows.length?'查看取关结果':'待取关（0）';
  if (!$('queue').open) return;
  if (queueMode==='result') { if (!requesting) showQueueResult(); return; }
  if (queueMode!=='preview' || requesting) return;
  $('queuePrevious').hidden=!queueJob.rows.length;
  const current=pendingRows();
  if (current.length===previewRows.length && current.every((d,i)=>d.sec_uid===previewRows[i].sec_uid && d.rev===previewRows[i].rev)) return;
  const listEl=$('queueRows'), prevScroll=listEl.scrollTop;
  drawPreview(current,new Map(selectedRows().map(d=>[d.sec_uid,d.rev])));
  listEl.scrollTop=prevScroll;
  $('queueHint').textContent=retryScope
    ? (current.length ? '仅列出上批未完成、仍标为待取关的同一笔决定。' : '上批未完成项已无仍标为「待取关」的记录。')
    : (current.length ? '三个画廊合并去重。取消勾选会在本次快照内保留。确认后将从大号取关。' : '在博主卡片或作品预览中标为「待取关」，就会出现在这里。');
  $('queueMessage').textContent=current.length ? '审阅标记已更新，请核对当前勾选。' : '审阅标记已更新，当前已无待取关账号。';
  ensureQueueFocus();
}
function previewQueue(onlyRetry=false,previous=null) {
  queueMode='preview'; retryScope=onlyRetry; state=readMarks();
  const rows=pendingRows();
  $('queuePrevious').hidden=!queueJob.rows.length;
  $('queuePrevious').textContent='上批结果';
  $('queueTitle').textContent=onlyRetry?'核对上批未完成项':'核对待取关名单';
  $('queueHint').textContent=onlyRetry
    ? (rows.length ? '仅列出上批未完成、仍标为待取关的同一笔决定。' : '上批未完成项已无仍标为「待取关」的记录。')
    : (rows.length ? '三个画廊合并去重。取消勾选会在本次快照内保留。确认后将从大号取关。' : '在博主卡片或作品预览中标为「待取关」，就会出现在这里。');
  $('queueMessage').textContent=onlineQueue
    ? (!queueJob.rows.length && queueJob.message ? queueJob.message : '')
    : '要在这里执行取关，请从关序工作台打开此画廊。';
  drawPreview(rows,previous);
  ensureQueueFocus();
}
function queueRowClass(code) {
  if (code==='done' || code==='absent') return 'q-ok';
  if (unresolved(code)) return 'q-err';
  if (code==='skipped') return 'q-skip';
  return 'q-run';
}
function showQueueResult() {
  queueMode='result';
  $('queueSelect').hidden=true;
  const rows=queueJob.rows;
  const done=rows.filter(d=>d.code==='done' || d.code==='absent').length;
  const skipped=rows.filter(d=>d.code==='skipped').length;
  const failed=rows.filter(d=>unresolved(d.code)).length;
  const pending=new Set(candidates().map(d=>d.sec_uid));
  const retry=queueJob.stamp===snapshotAt && rows.some(d=>unresolved(d.code) && pending.has(d.sec) && (recordFor(d.sec)?.rev || 'legacy')===d.rev);
  $('queueTitle').textContent=queueJob.running?'正在处理取关':'上批取关结果';
  $('queueHint').textContent='共 '+rows.length+' 位 · 已确认未关注 '+done+' 位'+(skipped?' · 已跳过 '+skipped+' 位':'')+(failed?' · 未完成 '+failed+' 位':'');
  const listEl=$('queueRows'), prevScroll=listEl.scrollTop;
  listEl.innerHTML=rows.map(d=>'<li><span><strong>'+esc(d.name)+'</strong><small>抖音号 '+esc(d.id || '—')+'</small></span><em class="'+queueRowClass(d.code)+'">'+esc(d.detail || (d.code==='working'?'正在核对':'等待处理'))+'</em></li>').join('');
  listEl.scrollTop=prevScroll;
  $('queueMessage').textContent=queueJob.message || (queueJob.running?'可以继续审阅或切换画廊。请保持审阅浏览器打开。':'已核实的结果已写入本机取关登记表。');
  $('queuePrevious').hidden=queueJob.running || !retry;
  $('queuePrevious').textContent='全部待取关';
  $('queueConfirm').hidden=queueJob.running || !pending.size;
  $('queueConfirm').disabled=requesting;
  $('queueConfirm').dataset.scope=retry?'retry':'all';
  $('queueConfirm').textContent=retry?'只核对上批未完成项':'核对全部待取关';
  ensureQueueFocus();
}
function pollQueue() {
  if (!onlineQueue) return;
  if (statusRequest) return statusRequest;
  statusRequest=window.guanxuUnfollow('status').then(data=>{
    const {receipts:fresh,jobVersion,receiptsVersion,...job}=data;
    const hasVersions=Number.isInteger(jobVersion) && Number.isInteger(receiptsVersion);
    const firstPoll=lastReceiptsVersion===null;
    const changed=(!hasVersions || firstPoll)
      ? JSON.stringify(receipts)!==JSON.stringify(fresh)
      : receiptsVersion!==lastReceiptsVersion;
    const progress=(!hasVersions || lastJobVersion===null)
      ? JSON.stringify(queueJob)!==JSON.stringify(job)
      : jobVersion!==lastJobVersion;
    const recovered=pollFailed;
    pollFailed=false;
    if (hasVersions) { lastJobVersion=jobVersion; lastReceiptsVersion=receiptsVersion; }
    receipts=fresh; queueJob=job;
    let renderedResult=false;
    if (changed) {
      refreshDecisions('receipt');
      if ($('queue').open && queueMode==='result' && !requesting) renderedResult=true;
    } else if (progress) {
      updateQueueButton();
      if ($('queue').open && queueMode==='result' && !requesting) renderedResult=true;
    }
    if ($('queue').open && !renderedResult && !requesting) {
      if ((queueMode==='result' || job.running) && (progress || changed || recovered)) showQueueResult();
      else if (recovered && !changed && queueMode==='preview' && $('queueMessage').textContent.includes('无法读取')) $('queueMessage').textContent='';
    }
  }).catch(()=>{
    pollFailed=true;
    if ($('queue').open) $('queueMessage').textContent='无法读取处理进度，请检查工作台连接。';
  }).finally(()=>{ statusRequest=null; });
  return statusRequest;
}
function scheduleQueuePoll() {
  clearTimeout(pollTimer);
  if (!onlineQueue) return;
  const interval=(queueJob.running || $('queue').open) ? 1200 : document.hidden ? 5000 : 2500;
  pollTimer=setTimeout(async()=>{
    if (!document.hidden || queueJob.running) await pollQueue();
    scheduleQueuePoll();
  },interval);
}
$('openQueue').onclick=async()=>{
  if (requesting || openingQueue || (typeof lbEl !== 'undefined' && lbEl?.open)) return;
  openingQueue=true;
  try {
    await pollQueue();
    if (typeof lbEl !== 'undefined' && lbEl?.open) return;
    if (queueJob.running || (queueJob.rows.length && (!candidates().length || queueJob.message))) showQueueResult(); else previewQueue();
    if (pollFailed) $('queueMessage').textContent='无法读取最新处理进度，当前显示本地缓存，请检查工作台连接。';
    if (!$('queue').open) {
      $('queue').showModal();
      document.body.style.overflow='hidden';
      ensureQueueFocus();
      scheduleQueuePoll();
    }
  } finally { openingQueue=false; }
};
function rememberChoice(box) {
  const d=previewRows[Number(box.dataset.index)];
  if (!d) return;
  try {
    if (box.checked) localStorage.removeItem(deferredKey+d.sec_uid);
    else localStorage.setItem(deferredKey+d.sec_uid,JSON.stringify([snapshotAt,d.rev]));
  } catch {}
}
$('queueRows').addEventListener('change',event=>{
  if (queueMode!=='preview' || requesting || event.target?.tagName!=='INPUT' || event.target.type!=='checkbox') return;
  rememberChoice(event.target);
  countSelected();
});
$('queueSelect').onclick=()=>{
  if (queueMode!=='preview' || requesting) return;
  const check=!$('queueRows').querySelector('input:checked');
  for (const box of $('queueRows').querySelectorAll('input')) {
    if (box.checked===check) continue;
    box.checked=check;
    rememberChoice(box);
  }
  countSelected();
};
window.addEventListener('storage',event=>{
  if (event.storageArea!==localStorage || requesting || !$('queue').open || queueMode!=='preview') return;
  if (event.key===null) {
    for (const [i,d] of previewRows.entries()) {
      const box=$('queueRows').querySelector('[data-index="'+i+'"]');
      if (!box) continue;
      let saved=null;
      try { saved=localStorage.getItem(deferredKey+d.sec_uid); } catch {}
      box.checked=saved!==JSON.stringify([snapshotAt,d.rev]);
    }
    countSelected();
    return;
  }
  if (!event.key.startsWith(deferredKey)) return;
  const i=previewRows.findIndex(d=>deferredKey+d.sec_uid===event.key);
  if (i>=0) {
    const box=$('queueRows').querySelector('[data-index="'+i+'"]');
    if (box) {
      box.checked=event.newValue!==JSON.stringify([snapshotAt,previewRows[i].rev]);
      countSelected();
    }
  }
});
$('queueConfirm').onclick=async()=>{
  if (requesting) return;
  if (queueMode==='result') { previewQueue($('queueConfirm').dataset.scope==='retry'); return; }
  const selected=selectedRows();
  if (!selected.length || !onlineQueue) return;
  setQueueBusy(true);
  try {
    await window.guanxuUnfollow('start',{stamp:snapshotAt,rows:selected.map(d=>({sec:d.sec_uid,rev:d.rev}))});
    queueMode='result';
    if (statusRequest) await statusRequest;
    await pollQueue(); showQueueResult(); scheduleQueuePoll();
  } catch (err) {
    const msg=String(err.message).split('\n')[0].replace(/^.*?Error: /,'');
    if (msg.includes('已有取关任务')) {
      if (statusRequest) await statusRequest;
      await pollQueue();
      if (queueJob.running) showQueueResult();
      else { previewQueue(retryScope,new Map(selected.map(d=>[d.sec_uid,d.rev]))); $('queueMessage').textContent=msg; }
    } else {
      previewQueue(retryScope,new Map(selected.map(d=>[d.sec_uid,d.rev])));
      $('queueMessage').textContent=msg;
    }
    if (!$('queue').open) toast(msg);
  } finally { setQueueBusy(false); if (queueMode==='preview') countSelected(); else showQueueResult(); }
};
$('queuePrevious').onclick=()=>{ if (requesting) return; if (queueMode==='result') previewQueue(); else showQueueResult(); };
$('queueClose').onclick=$('queueReturn').onclick=()=>$('queue').close();
let queueBackdropDown = false;
$('queue').addEventListener('pointerdown', e => {
  if (e.target !== $('queue') || requesting) { queueBackdropDown = false; return; }
  const rect = $('queue').getBoundingClientRect();
  queueBackdropDown = e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom;
});
$('queue').addEventListener('click', e => {
  if (!queueBackdropDown || e.target !== $('queue') || requesting) { queueBackdropDown = false; return; }
  queueBackdropDown = false;
  const rect = $('queue').getBoundingClientRect();
  if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) $('queue').close();
});
$('queue').addEventListener('close',()=>{
  queueBackdropDown = false;
  if (typeof lbEl === 'undefined' || !lbEl?.open) {
    document.body.style.overflow='';
    if (!document.activeElement || document.activeElement===document.body) $('openQueue')?.focus({preventScroll:true});
  }
  scheduleQueuePoll();
});
if (onlineQueue) {
  void pollQueue();
  scheduleQueuePoll();
  document.addEventListener('visibilitychange',()=>{ if (!document.hidden) { void pollQueue(); scheduleQueuePoll(); } });
}
