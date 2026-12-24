import { sleep } from './lib.mjs';
import { isFollowingStatus } from './core.mjs';
import { binding } from './local-state.mjs';

export { isFollowingStatus };

export function isOwner(user, which) {
  const owner = binding(which);
  const other = binding(which === 'main' ? 'alt' : 'main');
  return Boolean(owner?.sec_uid && owner.short_id && other?.sec_uid !== owner.sec_uid &&
    user?.status_code === 0 && user.short_id === owner.short_id && user.sec_uid === owner.sec_uid);
}

export function confirmedStatus(response, secUid) {
  const status = response?.follow_status;
  if (response?.status_code !== 0 || response.sec_uid !== secUid || (status !== 0 && !isFollowingStatus(status))) {
    throw new Error('无法确认目标账号的关注状态，已停止');
  }
  return status;
}

export async function selfInfo(ctx, common) {
  await ctx.page.goto('https://www.douyin.com/', { waitUntil: 'domcontentloaded' }).catch(() => {});
  const first = await currentOwner(ctx.page, common).catch(() => null);
  if (first?.status_code === 0 && first.sec_uid && first.short_id && first.short_id !== '0') return first;
  await sleep(3000);
  return currentOwner(ctx.page, common);
}

export function currentOwner(page, common) {
  return page.evaluate(async (common) => {
    const qs = new URLSearchParams({ ...common, source_type: '1', publish_video_strategy_type: '2' });
    const ac = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ac ? setTimeout(() => ac.abort(), 20000) : null;
    let d;
    try {
      const r = await fetch('https://www.douyin.com/aweme/v1/web/user/profile/self/?' + qs, {
        headers: { accept: 'application/json', referer: 'https://www.douyin.com/' },
        credentials: 'include',
        ...(ac ? { signal: ac.signal } : {}),
      });
      try {
        d = await r.json();
      } catch {
        throw new Error('接口返回非 JSON 内容（可能触发平台验证或登录失效）');
      }
    } finally {
      if (timer != null) clearTimeout(timer);
    }
    return {
      status_code: d?.status_code, nickname: d?.user?.nickname, sec_uid: d?.user?.sec_uid,
      short_id: d?.user?.short_id ? String(d.user.short_id) : '',
      unique_id: d?.user?.unique_id ? String(d.user.unique_id) : '',
      uid: d?.user?.uid,
      following_count: d?.user?.following_count,
    };
  }, common);
}
