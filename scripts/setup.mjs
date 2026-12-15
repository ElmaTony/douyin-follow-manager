import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { launch } from './lib.mjs';
import { selfInfo } from './account-checks.mjs';
import { COMMON } from './douyin-api.mjs';
import { writeJson } from './core.mjs';
import { binding, dataDir, initialize } from './local-state.mjs';

const args = process.argv.slice(2);
const role = args.find((a) => a === 'main' || a === 'alt');
if (!role) throw new Error('用法：node scripts/setup.mjs main|alt [--login|--inspect|--confirm <编号>]');
initialize();
const label = role === 'main' ? '目标大号' : '来源小号';
const modeLogin = args.includes('--login');
const modeInspect = args.includes('--inspect');
const confirmIdx = args.indexOf('--confirm');
const confirmArg = args.find((a) => a.startsWith('--confirm='));
const modeConfirm = confirmIdx >= 0 || Boolean(confirmArg);
if (confirmIdx >= 0 && confirmArg) throw new Error('重复指定了确认参数');
const expectedShortId = confirmArg ? confirmArg.slice('--confirm='.length) : (confirmIdx >= 0 ? args[confirmIdx + 1] : '');

if ([modeLogin, modeInspect, modeConfirm].filter(Boolean).length > 1) {
  throw new Error('只能同时指定一种设置模式');
}
if (modeConfirm && (!expectedShortId || expectedShortId.startsWith('--'))) {
  throw new Error('缺少待确认的账号编号');
}

function validateUser(user) {
  if (user?.status_code !== 0 || !user.sec_uid || !user.short_id || user.short_id === '0') {
    throw new Error('无法确认登录身份，请检查浏览器中的账号后重试。');
  }
  const other = binding(role === 'main' ? 'alt' : 'main');
  if (other?.sec_uid === user.sec_uid) throw new Error('两个角色必须属于不同账号。');
  const current = binding(role);
  if (current && current.sec_uid !== user.sec_uid) {
    throw new Error('此目录已绑定另一账号。请用新的程序目录管理另一组账号。');
  }
  return current;
}

function saveBinding(user) {
  writeJson(path.join(dataDir, 'account.' + role + '.json'), {
    short_id: user.short_id,
    sec_uid: user.sec_uid,
    nickname: user.nickname || '',
    douyin_id: user.unique_id || user.short_id,
  });
}

if (modeLogin) {
  const browser = await launch(role);
  const closed = new Promise((resolve) => browser.context.once('close', resolve));
  try {
    await browser.page.goto('https://www.douyin.com/', { waitUntil: 'domcontentloaded' }).catch(() => {});
    console.log('请在打开的浏览器中登录' + label + '，确认已登录主页后关闭该浏览器窗口继续。');
    await closed;
  } finally {
    await browser.context.close().catch(() => {});
  }
} else if (modeInspect) {
  const browser = await launch(role, { background: true });
  try {
    const user = await selfInfo(browser, COMMON);
    const current = validateUser(user);
    console.log(JSON.stringify({
      role,
      alreadyBound: Boolean(current && current.sec_uid === user.sec_uid),
      short_id: user.short_id,
      sec_uid: user.sec_uid,
      nickname: user.nickname || '',
      douyin_id: user.unique_id || user.short_id,
    }));
  } finally {
    await browser.context.close().catch(() => {});
  }
} else if (modeConfirm) {
  const browser = await launch(role, { background: true });
  try {
    const user = await selfInfo(browser, COMMON);
    validateUser(user);
    if (user.short_id !== expectedShortId.trim()) {
      throw new Error('编号不符，绑定已取消。');
    }
    saveBinding(user);
    console.log(label + '身份已确认：' + (user.nickname || user.short_id) + ' (' + (user.unique_id || user.short_id) + ')');
  } finally {
    await browser.context.close().catch(() => {});
  }
} else {
  const browser = await launch(role);
  const terminal = createInterface({ input: stdin, output: stdout });
  try {
    await browser.page.goto('https://www.douyin.com/', { waitUntil: 'domcontentloaded' });
    await terminal.question('请在浏览器中自行登录' + label + '，完成后回到此处按回车。');
    const user = await selfInfo(browser, COMMON);
    validateUser(user);
    const entered = await terminal.question(label + '：' + user.nickname + '。请输入显示的账号编号 ' + user.short_id + ' 以确认绑定：');
    if (entered.trim() !== user.short_id) throw new Error('编号不符，绑定已取消。');
    saveBinding(user);
    console.log(label + '身份已确认。');
  } finally {
    terminal.close();
    await browser.context.close().catch(() => {});
  }
}
