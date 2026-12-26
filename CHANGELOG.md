# 更新记录 / Changelog

## [v0.6.2](https://github.com/ElmaTony/douyin-follow-manager/releases/tag/v0.6.2) · 2026-12-26

### 全页面交互链路深层缺陷修复、双主题视觉精修与后端联动加固

- **审阅画廊全页面交互 BUG 修复**：
  - **灯箱缩放边界与独立通知解耦**：修复 `scripts/gallery-lightbox.js` 中 `maxTranslate()` 误乘 `(scale - 1.05) / 0.95` 导致 `1.0x–1.99x` 区间图片边缘被锁死无法拖出视口、且轻度放大时以指针为中心的缩放偏移异常的 BUG；补齐图片未加载完成时的缩放拦截与 `lostpointercapture` 拖拽兜底清理；在 `<dialog id="lb">` 内新增独立浮层通知 `#lbToast`，根除灯箱内撤销/失败提示直接覆写并永久粘死 `#lbReviewStatus` 状态胶囊的问题，同时为 `#lbKeep`/`#lbUnf` 同步 `aria-pressed` 选中态。
  - **待取关弹窗焦点、竞态与错误提示修复**：修复 `scripts/gallery-queue.js` 中 `previewQueue()` 覆写清空后端损坏记录恢复提示的 BUG；为 `showQueueResult()` 与弹窗打开/关闭补齐焦点恢复，防止结果视图隐藏复选框后焦点跌落到 `document.body`；防止灯箱与待取关弹窗双层模态叠加；修复 `pollQueue()` 提交瞬间旧轮询抢跑切换视图以及断连恢复误清刚刷新的审阅变更提示的竞态；支持点击弹窗外遮罩安全关闭并严格校验复选框 `change` 事件源。
  - **列表页键盘流、跨页同步与存储校验**：为画廊 `#search` 搜索框补齐 `Escape` 一键清空与二次 `Escape` 失焦；修复列表页撤销最后一笔标记及打开最后一批主页后因按钮禁用导致的焦点丢失；增强跨标签页完整重绘时的卡片焦点恢复与 `skippedInPreview` 清理，并修正剪贴板降级批量复制期间并发移除无关卡片漏推 `cursor` 的问题；在 `scripts/gallery-decisions.js` 的 `recordFor()` 中校验 `mark` 合法枚举，防止损坏记录导致账号从统计数字中蒸发。
- **WPF 桌面端全页面交互 BUG 修复**：
  - **台账右键安全命中与复制反馈**：修复 `desktop/Desk.cs` 右键命中非 `Visual` 节点（如 `Run`）时调用 `VisualTreeHelper.GetParent` 可能抛异常的风险；右击表头或滚动条时不再误清选中行或弹出全禁用菜单；台账行复制新增独立轻量内联提示 `LedgerNotice`（「已复制 ✓」）而不篡改底栏任务状态；消除 `ShowData()` 刷新台账时的双重过滤重排。
  - **任务记录滚底与快捷操作**：修复用户在「任务记录」上翻查看旧日志后启动新任务或点击「查看报告」时未自动滚到底部的问题（通过 `Flush(true)` 在布局完成后强制滚底），切入日志页立即刷出缓存行消除延迟感；新增 `Ctrl+1/2/3/4` 四页快捷切换，以及名单路径和上限输入框 `Esc` 一键清空。
  - **高对比度与配置持久化加固**：修复 `desktop/Theme.cs` 在切换至 Windows 高对比度模式后未将先前写入的 DWM 标题栏与边框颜色重置为系统默认值的 BUG；`SaveThemeMode()` 改为合并写入 `data/ui_prefs.json` 保留扩展字段并增加文件替换瞬时锁重试。
- **双主题视觉效果深度完善（浅色宣纸 / 深色松烟）**：
  - **桌面端**：消除所有自定义焦点环控件（`Button`、`RadioButton`、`CheckBox`、`ComboBox`、`DataGridRow`/`DataGridCell`）叠加 Win32 原生点状虚线焦点框的违和感；修复台账选中行 1px 列间细缝并让表头默认透明贴合顶部圆角；为台账语义徽章增加 1px 印章边框（`SageEdge`/`CautionEdge`/`DangerEdge`）；优化深浅宣纸/松烟纹理颗粒为暖象牙与茶褐微粒；统一顶栏三态主题图标为双层矢量（半圆明暗 / 太阳 / 实心弯月）；为画廊插图加柔和内描边、底栏状态圆点加语义光晕、搜索/路径清除按钮改用克制圆润样式，并为 `TextBox`/`CheckBox` 补齐禁用态、导航悬停提亮与日志终端高对比度选区。
  - **审阅画廊**：顶栏主题切换图标同步升级为与桌面端完全同源的清晰三态矢量 SVG（彻底消除深色弯月外环违和感）；显式定制 `<select><option>` 深色面板配色防止手动切深色时下拉项泛白；深化卡片封面悬停微缩放、磨砂角标、印章边框、展开作品列表柔和容器底色与嵌套区域细滚动条；新增灯箱独立审阅条底带、`#lbKeep`/`#lbUnf` 勾选高亮与 `#lbToast` 浮动提示胶囊。
- **后端全链路联动与健壮性加固**：
  - **桌面与画廊主题偏好闭环同步**：将 `data/ui_prefs.json` 纳入 `scripts/open_review_env.mjs` 变更检测与 `scripts/refresh_review.mjs` 暂存目录拷贝清单，桌面端切换主题后打开或在线更新画廊无缝继承最新主题。
  - **风控捕获与畸形 JSON 防御**：`scripts/transfer.mjs` 在小号取关等待窗口内复用前置风控采样（并消除测试空转开销）；`scripts/unfollow-action.mjs` 在取关确认轮询后半程开启正文风控词检测；`scripts/gallery-unfollow.mjs`、`scripts/build_suspects_latest.mjs`、`scripts/run.mjs`、`scripts/doctor.mjs`、`scripts/merge_incremental.mjs`、`scripts/final_verify.mjs` 与 `scripts/finalize.mjs` 统一补齐数组/对象行校验与原型键防护。

### English

- **Review gallery cross-page interaction fixes**:
  - **Lightbox pan bounds & decoupled toasts**: Fix `maxTranslate()` in `scripts/gallery-lightbox.js` multiplying overflow by `(scale - 1.05) / 0.95`, which locked panning near image edges across `1.0x–1.99x` and broke pointer-anchored zoom at low zoom levels; guard zoom actions until images finish loading and clear drag state on `lostpointercapture`; add an in-dialog `#lbToast` overlay inside `<dialog id="lb">` so undo/status notices never overwrite or freeze `#lbReviewStatus`, and sync `aria-pressed` on `#lbKeep`/`#lbUnf`.
  - **Unfollow queue focus, races & error display**: Stop `previewQueue()` in `scripts/gallery-queue.js` from wiping backend corrupt-batch recovery messages when `rows` is empty; restore focus inside `showQueueResult()` and on dialog open/close; prevent opening `#queue` on top of an open lightbox; guard `pollQueue()` auto-switches with `!requesting` and preserve freshly rendered mark-change notices on reconnect; support clicking the outer backdrop to close `#queue` and validate checkbox `change` targets.
  - **Keyboard flow, cross-tab sync & storage validation**: Support `Escape` to clear `#search` and blur on a second press; restore focus when the last undo or last batch profile open disables its trigger button; restore card focus on full cross-tab `refreshDecisions()` re-renders, clear `skippedInPreview` on storage updates and keep clipboard-fallback cursor advancement accurate across unrelated row removals; validate `mark` values in `recordFor()` so corrupt entries never vanish from counters.
- **WPF desktop interaction fixes**:
  - **Safe right-click hit-testing & ledger feedback**: Traverse non-`Visual` nodes safely in `desktop/Desk.cs`, ignore right-clicks on column headers and scrollbars instead of clearing selection or opening disabled menus, show an inline `LedgerNotice`（「已复制 ✓」）on row copy without disturbing the status bar, and remove redundant double filtering on `ShowData()`.
  - **Task log auto-scroll & shortcuts**: Force scroll-to-end after layout (`Flush(true)`) when opening reports or starting new tasks even if the user scrolled up earlier, flush pending log lines immediately when entering the log tab, and add `Ctrl+1/2/3/4` page shortcuts plus `Esc` clear for list-file and limit inputs.
  - **High-contrast & prefs hardening**: Reset Windows 11 DWM caption/border attributes to system defaults when switching into High Contrast in `desktop/Theme.cs`; preserve unknown keys in `data/ui_prefs.json` with retry-protected atomic replacement.
- **Dual-theme visual refinement (Light Paper & Dark Pine-Soot)**:
  - **Desktop**: Suppress default Win32 dotted `FocusVisualStyle` across custom-focused controls, eliminate 1px inter-column selection seams and square header corners in the migration ledger, add 1px semantic borders to status badges, warm up paper/pine-soot grain particles, unify the dual-layer vector theme icon (split circle / sun / crescent), add gallery artwork inner framing, status dot halos, understated clear buttons, disabled states for `TextBox`/`CheckBox`, brighter nav hover, and high-contrast log selections.
  - **Review galleries**: Replace the CSS box-shadow theme icon with crisp inline vector SVGs matching the desktop app, style `<select><option>` dark dropdown backgrounds, refine card cover hover zoom, frosted index pills, badge borders, open `<details class="works">` panels and thin nested scrollbars, and style the lightbox review band, active `aria-pressed` review buttons and `#lbToast`.
- **Backend sync & robustness hardening**:
  - Sync `data/ui_prefs.json` through both `scripts/open_review_env.mjs` and `scripts/refresh_review.mjs` so desktop theme changes carry into newly opened or refreshed galleries.
  - Sample transient risk signals during alt-side unfollow waits in `scripts/transfer.mjs` (avoiding busy-wait overhead in mock tests), enable body risk detection in late polling rounds of `scripts/unfollow-action.mjs`, and harden malformed row/object checks across `gallery-unfollow.mjs`, `build_suspects_latest.mjs`, `run.mjs`, `doctor.mjs`, `merge_incremental.mjs`, `final_verify.mjs`, and `finalize.mjs`.

## [v0.6.1](https://github.com/ElmaTony/douyin-follow-manager/releases/tag/v0.6.1) · 2026-12-26

### 全页面交互链路缺陷修复、双主题视觉深化与后端加固

- **审阅画廊全链路交互 BUG 修复**：
  - **跨标签页同步与焦点保护**：修复 `scripts/gallery-client.js` 中跨标签页 `storage` 快速同步移除卡片时无条件抢占当前页面（如搜索框）焦点的问题；同步修复筛选视图下另一页标记当前灯箱账号导致其被筛除时灯箱未自动关闭并提示的问题。
  - **列表页快捷键与存储容错**：为列表页补齐全局 `Z` 撤销快捷键（与按钮提示一致）；修复浏览器 `localStorage` 不可写或受限时主题切换按钮卡死无法二次切换的缺陷；拆分 `restoreView()` 与 `recordDelivery()` 的存储读取容错，并增强 `withDecisionLock()` 在缺少 Web Locks 时的降级与异常区分。
  - **作品灯箱滚轮、拖拽与异步撤销修复**：将滚轮缩放事件收窄至 `#lbView`，不再吞掉窄屏长文案滚动与顶栏操作；优化滚轮缩放灵敏度并仅在缩小方向启用 `1.05x` 回弹吸附，根除高精度触控板从 100% 放大被死锁弹回的 BUG；拦截右键误触发拖拽、补充拖拽中 `grabbing` 光标并在切图与重开时重置拖拽/边界状态；修复灯箱内异步撤销期间关闭灯箱被强行重弹的问题；为灯箱临时提示补充状态胶囊样式与自动还原；支持 `+`/`-` 长按连续缩放并对图片 `load` 监听器去重。
  - **在线取关队列优化**：消除 `scripts/gallery-queue.js` 首次轮询与内嵌回执一致时的整页多余重绘；修复轮询短暂断连后报错提示永久滞留及点击打开弹窗吞掉连接失败提示的问题；打开/关闭弹窗与提交任务后立即切换高频轮询；消除结果页双重重绘、保留列表滚动位置并补齐预览重绘后的焦点兜底、弹窗打开锁定底页滚动与 `pageshow` 恢复刷新；`scripts/gallery-unfollow.mjs` 增加畸形 `rows` 元素校验及 `status` 读取瞬时文件锁容错。
- **WPF 桌面端全页面交互修复**：
  - **拖放与输入框体验**：修复 `desktop/Desk.cs` 中「账号操作 → 决定名单」`ListFile` 仅挂载 `Drop` 事件导致文件拖放被 WPF `TextBox` 内置逻辑拦截的缺陷（改为 `PreviewDrop` 且不影响普通文本拖放），并新增一键清空按钮 `ClearListFile`。
  - **迁移台账交互与性能**：为 `DataGrid` 新增 `PreviewMouseRightButtonDown` 精准行命中，右击自动选中对应行、右击空白区清除选中防止误复制旧行；改用 `BulkObservableCollection` 静默批量重置消除刷新时逐行触发数千次视图重排；补齐表头拖拽调宽手柄、搜索框 `Esc` 一键清空、`Ctrl+F` 自动收起筛选下拉与流式左对齐布局。
  - **账号绑定与日志体验**：修复「查看报告」在隐藏日志页触发 `Flush()` 导致超长报告未自动滚底的问题；修复 `BindAccount` 提前返回路径未先复位运行态导致状态圆点语义偏差的问题；为长昵称账号行补充省略号截断与完整名称悬停提示。
- **双主题视觉效果深度完善（浅色宣纸 / 深色松烟）**：
  - **桌面端**：覆盖 `SystemColors.Highlight*` 与 `SystemColors.InactiveSelectionHighlight*`，根除深色松烟模式下台账失焦选中行变惨白系统灰条的问题；为「任务记录」暗色终端局部定制暗色滚动条与自适应外框色；为 `ComboBox`、`ContextMenu`、`ToolTip` 引入抬升弹出层画刷（`PopupSurface`/`PopupEdge`）、柔和投影与键盘焦点环；为「工作台」自检警告补充琥珀提示条容器、优化窑变进度卡暖光晕与画廊插图深色渐隐暗幕，并同步 Windows 11 DWM 窗口边框色（属性 `34`）与高对比度动态响应；底栏「中止任务」统一为 `DangerButton` 样式。
  - **审阅画廊**：修复浅色模式下深色灯箱内焦点轮廓对比度不足（`2.47:1` → `9.58:1`）及滚动条亮色冲突；改用 `100%` 尺寸与 `cqi` 容器单位消除 Windows `scrollbar-gutter: stable` 导致的灯箱右偏与按钮贴边裁切；深化深色松烟下 `#queue` 磨砂遮罩与投影、修复已标记卡片悬停阴影覆盖和浅色主题按钮悬停太阳图标内环色差；粘性工具栏改用动态 `--mast-height` 与半透明磨砂；优化 `#linkNotice` 警告胶囊、`#backToSource` 返回药丸、超窄屏顶栏不折行及移动端浮条防撞回顶按钮；画廊新增自动继承桌面端 `data/ui_prefs.json` 主题偏好作为默认主题。
- **后端脚本健壮性加固**：
  - `scripts/recent-works.mjs` 补齐 20 秒 `AbortController` 请求超时保护，防止单条作品请求挂死阻塞整轮快照采集。
  - `scripts/transfer.mjs` 在关注点击后前置抓拍窗口同步检测短时闪现的风控提示，降低漏判风险；`scripts/snapshot_main.mjs` 尾声重试循环每完成 5 条自动保存进度。
  - `scripts/gallery.mjs`、`scripts/doctor.mjs`、`scripts/gen_stale_gallery.mjs`、`scripts/scan_bans_latest.mjs` 与 `scripts/compare_snapshots.mjs` 统一以 `isValidSnapshot` 与 `Object.hasOwn` 校验旧快照与原型键，根除损坏 `snapshot_previous.json` 误报“上次 0 天”分组变化；`scripts/gen_suspect_gallery.mjs` 统一改名标签为 `较上次改名` 消除双重复徽章并移除重复快照读取；`desktop/status.mjs` 校验台账每行为合法对象。

### English

- **Cross-page review gallery interaction fixes**:
  - **Cross-tab sync & focus protection**: Stop cross-tab `storage` updates in `scripts/gallery-client.js` from stealing focus (e.g., out of the search box) when removing cards; automatically close the lightbox with a notice if another tab's update filters out the currently viewed author.
  - **List undo shortcut & storage resilience**: Bind the global `Z` shortcut on list pages to match the button tooltip; keep the theme toggle cycling in memory even when `localStorage` writes fail; isolate `restoreView()` / `recordDelivery()` storage error handling and harden `withDecisionLock()`.
  - **Lightbox zoom, pan & async undo fixes**: Scope wheel zoom to `#lbView` so narrow-screen caption scrolling works; refine wheel sensitivity and apply `1.05x` snap-back only while zooming out so precision trackpads never get stuck at 100%; ignore non-primary mouse buttons during drag, add `grabbing` cursor, reset drag/bounds on slide change and reopen; prevent closed lightboxes from reopening after an in-flight async undo; auto-restore temporary lightbox status flashes; allow held `+`/`-` zoom keys and deduplicate image `load` listeners.
  - **In-gallery unfollow queue polish**: Skip redundant full-page re-renders on the initial `pollQueue()` when receipts match embedded data; clear stale disconnect errors once polling recovers and surface initial poll failures when opening the dialog; trigger immediate polling rescheduling on dialog open/close and job start; avoid double result renders, preserve list scroll position, restore focus on preview refreshes, lock background body scroll while open, and refresh queue state on bfcache `pageshow`; validate `rows` entries and tolerate transient Windows registry lock errors during `status` polling in `scripts/gallery-unfollow.mjs`.
- **WPF desktop interaction fixes**:
  - **File drag-and-drop & clear controls**: Switch `ListFile` file drop handling in `desktop/Desk.cs` from `Drop` to `PreviewDrop` (without blocking normal text drag-and-drop) so files actually drop into the `TextBox`, and add a quick-clear `ClearListFile` button.
  - **Migration ledger UX & performance**: Select the clicked row on `PreviewMouseRightButtonDown` (and clear selection on empty-space right-click) so context-menu copy actions always target the intended row; replace per-row updates with `BulkObservableCollection` single-reset refreshes; restore column header resize grippers, `Esc` search clear, dropdown auto-close on `Ctrl+F`, and clean left-aligned fluid search bar sizing.
  - **Account binding & logs**: Switch to the log page before `Flush()` when clicking **查看报告** so long reports scroll to the bottom; clear `busy`/`stopping` before early-return `Status()` updates in `BindAccount`; add ellipsis trimming and full tooltips to long account names.
- **Dual-theme visual refinement (Light Paper & Dark Pine-Soot)**:
  - **Desktop**: Override `SystemColors.Highlight*` and `SystemColors.InactiveSelectionHighlight*` to eliminate bright gray unfocused selection bars in dark mode; apply dark scrollbars and theme-matched rim borders to the task log terminal; elevate `ComboBox`, `ContextMenu`, and `ToolTip` surfaces with shadows and keyboard focus rings; style dashboard warnings in an amber callout box, add warm kiln glow and dark art-veil gradients, sync Windows 11 DWM border color (`34`) and high-contrast updates, and apply `DangerButton` styling to the footer stop button.
  - **Review galleries**: Raise light-mode focus ring contrast inside the dark lightbox (`2.47:1` → `9.58:1`) and enforce dark scrollbars; replace `100vw` with `100%` + `cqi` container units to eliminate Windows `scrollbar-gutter: stable` lightbox offset/clipping; refine `#queue` dark backdrop/shadow, restore hover elevation on marked cards, fix light-mode sun icon hover ring, use dynamic `--mast-height` + translucent frosted sticky controls, style `#linkNotice` / `#backToSource` pills, prevent narrow-screen nav wrapping and mobile toast/back-to-top overlap; inherit desktop `data/ui_prefs.json` theme as the gallery default when unoverridden.
- **Backend robustness hardening**:
  - Add a 20-second `AbortController` timeout to `scripts/recent-works.mjs` fetches.
  - Capture transient post-click risk patterns alongside restriction toasts in `scripts/transfer.mjs`, and checkpoint every 5 recovered accounts in `scripts/snapshot_main.mjs` end-of-pass retries.
  - Guard `snapshot_previous.json` with `isValidSnapshot` and own-property lookups across `gallery.mjs`, `doctor.mjs`, `gen_stale_gallery.mjs`, `scan_bans_latest.mjs` and `compare_snapshots.mjs` to eliminate false "0-day previous" activity changes; unify rename badges (`较上次改名`) in `gen_suspect_gallery.mjs` and validate ledger row objects in `desktop/status.mjs`.

## [v0.6.0](https://github.com/ElmaTony/douyin-follow-manager/releases/tag/v0.6.0) · 2026-12-25

### 渐进式架构重构、全链路缺陷修复与性能体验升级

- **渐进式架构重构（保留零外部构建链架构）**：
  - **后端契约层收敛（SSOT）**：在 `scripts/core.mjs` 统一封装 `isPlainObject`、`isValidSnapshot`、`isValidBinding`、`isValidSecUid`、`readValidArray`、`readValidObject` 与小号可重试挂起枚举 `RETRYABLE_HELD_ALT`，消除 10 余个脚本间重复且口径易漂移的 JSON 结构校验。
  - **桌面端模块化拆分与台账性能优化**：将主题色板、Win11 DWM 深浅沉浸式标题栏、宣纸与进度卡纹理绘制及 `ui_prefs.json` 持久化从 `desktop/Desk.cs` 独立拆出至 `desktop/Theme.cs`；迁移台账改为持久化 `ListCollectionView` 原地过滤，消除每次击键重建集合导致的卡顿及排序/选中状态丢失。
  - **画廊前端性能优化**：在 `scripts/gallery-decisions.js` 为 `localStorage` 读取引入原始值比对解析缓存，消除重复 `JSON.parse`；在 `scripts/gallery-unfollow.mjs` 与 `scripts/gallery-queue.js` 引入 `jobVersion` / `receiptsVersion` 递增版本戳和自适应轮询间隔（运行/弹窗开启 1.2s、常规 2.5s、后台隐藏 5s），消除空闲高频序列化与轮询开销。
- **全链路 BUG 修复**：
  - `scripts/transfer.mjs`：修复大号点击关注后等待 3.5–5.5s 才抓取短时限制 Toast 导致漏检的时序缺陷（改为等待窗口内前置轮询抓拍）；修复大号连续 5 次关注失败备注用 `:` 拼接导致后续清理误删手工备注的缺陷；新增小号连续 5 次取关失败自动转 `skip_unknown` 挂起（防死循环阻塞）并纳入 `reset-held` 与 `finalize.mjs`；加固 `clickConfirm` 仅在最内层匹配弹窗内优先点击显式确认文案。
  - `scripts/unfollow-action.mjs`：修复点击二次取关确认弹窗后剩余检查轮次不足导致误报失败的问题，并防御 `refollow_alerts` 空条目。
  - `scripts/driver2.mjs`：改用基于 `import.meta.url` 的绝对路径，校验 `ledger.json` 为数组，并将固定 40 轮上限升级为随待处理数量自适应（最高 500 轮）。
  - `scripts/unfollow_list.mjs`：修复 `syncKeepEntries` 中同批重复条目先不变后更新时的计数漏计与漏写盘缺陷。
  - `scripts/run.mjs`：修复 `preview`/`unfollow` 使用 `--list`/`--state`/`--report` 标志形式（含 `=` 语法）时未基于调用者目录解析相对路径的问题；`reset-held` 同步支持小号 `skip_unknown`。
  - `scripts/douyin-api.mjs` & `scripts/account-checks.mjs`：页面内 `fetch` 请求统一增加 20 秒 `AbortController` 超时保护（兼容简化测试环境）。
  - `scripts/snapshot_main.mjs` & `scripts/scan_bans_latest.mjs`：修复续采毫秒时间戳差异比对与原型键安全访问；为少量偶发失败（快照 <=20、核验 <=10）增加尾声自动补采 1 次；补抓作品详情连续失败 8 次自动暂停并同步刷新 `times`/`covers`/`captions`/`aigc_n`/`n_visible`；严格校验 `suspects_latest.json`、`saved.records` 与非数组配置。
  - `scripts/compare_snapshots.mjs`、`scripts/update_registry.mjs`、`scripts/gallery.mjs`、`scripts/gen_*_gallery.mjs`、`scripts/gallery-unfollow.mjs`、`desktop/status.mjs` & `desktop/TaskRunner.cs`：修复隐藏作品后漏判「进入停更观察」与负天数边界；加固登记表、处罚核验、嫌疑库、预设保留名单与 `review_pending.json` 的类型容错；`gallery-unfollow` 增加 `Object.hasOwn` 原型键防护与报错白名单；`status.mjs` 统一校验绑定文件并容错匹配 `.profile-progress.json` 毫秒时间戳；`TaskRunner.NodePath()` 对候选目录规范化去重避免重复拉起 `node.exe` 探测。
- **桌面端与审阅画廊体验升级**：
  - **审阅画廊**：灯箱新增单手快捷键 `K` 保留、`U` 取关、`S` 暂跳、`Z` 撤销、`0` 重置缩放与 `+`/`-` 缩放；新增 `/` 快捷聚焦搜索、空格分词多词组合搜索与中文输入法拼音组合防打断；新增右下角自适应回顶按钮；扩展跨页 `storage` 局部更新范围，并为 `undoDecision` 增加防并发重入保护。
  - **WPF 桌面端**：补齐深浅双主题下 `ToolTip`、`ContextMenu`、`MenuItem`、`ComboBox`、`ComboBoxItem` 与 `DataGrid` 表头/滚动条交汇角的自定义模板；迁移台账新增状态筛选下拉（全部状态 / 仅待处理 / 受限与异常 / 已完成）并与「仅待处理」双向联动；新增 `Ctrl+F`（台账搜索）与 `F5`（刷新本地数据）快捷键；文件拖放拒绝文件夹输入；修正任务/画廊结束时的状态圆点时序。

### English

- **Incremental architectural refactoring (keeping the zero-build WPF + Node.js + offline gallery stack)**:
  - **Shared backend data contracts (SSOT)**: Centralize `isPlainObject`, `isValidSnapshot`, `isValidBinding`, `isValidSecUid`, `readValidArray`, `readValidObject` and `RETRYABLE_HELD_ALT` in `scripts/core.mjs`, eliminating duplicated and drifting JSON shape checks across 10+ scripts.
  - **Modular desktop theme & ledger view**: Extract theme palettes, Win11 DWM caption bars, paper/progress grain rendering and `ui_prefs.json` persistence from `desktop/Desk.cs` into `desktop/Theme.cs`; switch the migration ledger to a persistent `ListCollectionView` with in-place filtering so typing no longer rebuilds lists or resets sorting/selection.
  - **Review gallery performance**: Cache raw `localStorage` strings in `scripts/gallery-decisions.js` to avoid redundant `JSON.parse` calls; add monotonically increasing `jobVersion`/`receiptsVersion` tokens in `scripts/gallery-unfollow.mjs` and adaptive polling intervals (1.2s active/open, 2.5s idle, 5s hidden) in `scripts/gallery-queue.js`.
- **Full-stack bug fixes**:
  - `scripts/transfer.mjs`: Sample short-lived restriction toasts within the initial post-click wait window instead of after 3.5–5.5s; join 5-retry failure notes with `; ` so manual notes are preserved when clearing `main` notes; hold source-side accounts as `skip_unknown` after 5 unfollow failures (supported by `reset-held` and `finalize.mjs`); scope `clickConfirm` to innermost matching dialogs and prefer explicit confirmation labels.
  - `scripts/unfollow-action.mjs`: Ensure at least 4 post-confirmation polling rounds after clicking an unfollow confirmation modal and guard against null `refollow_alerts` entries.
  - `scripts/driver2.mjs`: Resolve script/data paths relative to `import.meta.url`, validate `ledger.json` as an array and scale max rounds dynamically with pending volume (up to 500).
  - `scripts/unfollow_list.mjs`: Track added and updated sets separately in `syncKeepEntries` so repeated entries that change later in the same batch still count and persist.
  - `scripts/run.mjs`: Resolve relative paths for `--list`, `--state` and `--report` (including `=` form) against the caller's working directory and include alt `skip_unknown` in `reset-held`.
  - `scripts/douyin-api.mjs` & `scripts/account-checks.mjs`: Add a safe 20-second `AbortController` timeout to in-page `fetch` calls when available.
  - `scripts/snapshot_main.mjs` & `scripts/scan_bans_latest.mjs`: Compare parsed resume timestamps and guard own keys; add a single end-of-pass retry for small transient failures (`<=20` snapshot works, `<=10` profile checks); pause post-detail backfills after 8 consecutive errors while syncing `times`/`covers`/`captions`/`aigc_n`/`n_visible` on backfill success; validate `suspects_latest.json` and progress record shapes.
  - `scripts/compare_snapshots.mjs`, `scripts/update_registry.mjs`, `scripts/gallery.mjs`, `scripts/gen_*_gallery.mjs`, `scripts/gallery-unfollow.mjs`, `desktop/status.mjs` & `desktop/TaskRunner.cs`: Detect newly inactive accounts even after posts become hidden and clamp negative day gaps; validate registry, ban, suspect, preset-keep and pending arrays safely; harden `gallery-unfollow` with `Object.hasOwn` checks and expanded error passthrough; validate bindings and match `.profile-progress.json` timestamps by parsed epoch in `status.mjs`; deduplicate normalized candidate Node.js directories in `TaskRunner.NodePath()`.
- **Desktop & gallery UX upgrades**:
  - **Review galleries**: Add single-hand lightbox shortcuts (`K` keep, `U` unfollow, `S` skip, `Z` undo, `0` reset zoom, `+`/`-` zoom), `/` quick search focus, space-separated multi-term search with IME composition deferral, floating back-to-top button, broader incremental cross-tab `storage` updates and re-entrancy guards on `undoDecision`.
  - **WPF desktop**: Add dual-theme templates for `ToolTip`, `ContextMenu`, `MenuItem`, `ComboBox`, `ComboBoxItem` and `DataGrid` header/scrollbar corners; add a **StatusFilter** dropdown (`全部状态` / `仅待处理` / `受限与异常` / `已完成`) synced bidirectionally with **仅待处理**; add `Ctrl+F` (ledger search) and `F5` (refresh) shortcuts; reject directories on drag-and-drop; reset `busy`/`galleryOpen` flags before updating completion status dot colors.

## [v0.5.8](https://github.com/ElmaTony/douyin-follow-manager/releases/tag/v0.5.8) · 2026-12-24

### 全页面交互缺陷修复、双主题升级与后端健壮性加固

- **双主题显示全面升级（桌面端 & 审阅画廊）**：
  - WPF 桌面工作台新增「跟随系统 / 浅色宣纸 / 深色松烟」三态主题切换并持久化至 `data/ui_prefs.json`；全界面改用 `DynamicResource` 画刷，重构自定义圆角滚动条、状态徽章语义配色（完成/待处理/警告/异常）、悬停与禁用态、画廊卡片箭头高亮、Windows 11 深色沉浸式标题栏（DWM）以及自适应深浅宣纸纹与进度卡底纹，并响应系统主题实时切换。
  - 审阅画廊新增防闪烁首屏主题脚本与顶栏三态主题药丸按钮（跨标签页实时同步、窄屏自适应图标），细化语义徽章配色、卡片选中与悬停层次、灯箱保留/取关按钮与状态胶囊以及待取关弹窗结果语义着色与细滚动条样式。
- **全页面交互 BUG 修复**：
  - 审阅画廊：校验旧标记与撤销历史 JSON 结构防止损坏存储崩溃；增加同账号异步标记并发防抖；修复解除冲突、移回未审、灯箱连续标定/暂跳/撤销以及队列视图切换时的焦点丢失；修复灯箱 `#lbView` 因 `overflow: hidden` 在切图双击/缩放时产生隐藏横向滚动偏移的问题；修复 `lbFitTimer` 延迟缩放竞态与窗口缩放时平移边界重算；前置 `replayBatch` 并在单人定位跳转/返回时复位；空导出拦截避免写入空剪贴板或下载空文件；`gallery-profiles` / `gallery-queue` 过滤非 `localStorage` 事件并在提交期间锁住预览更新；`profile-tab` 关闭导航错误页；`gallery-unfollow` 为登记表回执增加签名缓存降低轮询开销。
  - WPF 桌面端：修复台账筛选与刷新时丢失列排序方向的问题；新增搜索框占位提示与一键清除按钮、名单输入框拖放支持及台账右键复制菜单（按选中行动态启用）；进入「任务记录」时隐藏底栏「查看记录」并按输出内容动态启用「复制记录」/「清空」，复制成功后按钮短暂反馈不覆盖运行状态；自动刷新保留已完成任务状态提示，改用线程安全队列收集输出并补齐全部操作按钮的启用/禁用态动态提示；「确认重关并移出登记」动态显示告警人数；`status.mjs` 修复带/不带毫秒 ISO 时间戳的采集进度去重判断。
- **后端脚本健壮性与状态联动加固**：
  - `run.mjs` 在 `accept-refollow` 移出记录后同步重建已有画廊；`transfer.mjs` 清理重复的 `--unfollow-only` 与 `alt侧未关注(异常)` 备注、消除 5 次失败尾冒号，并校验登记表与保留名单结构；`build_suspects_latest`、`gen_review_gallery`、`gen_stale_gallery`、`gen_suspect_gallery` 与 `batch_unfollow` 统一补齐核心 JSON 类型校验。

### English

- **Upgraded dual-theme experience (Desktop & Review Galleries)**:
  - Add three-mode theme switching (**跟随系统 / 浅色宣纸 / 深色松烟**) persisted to `data/ui_prefs.json` in the WPF dashboard; migrate colors to `DynamicResource`, add themed rounded scrollbars, semantic ledger status badges, refined hover/disabled states, gallery card arrow highlights, Windows 11 immersive dark/light DWM caption bars, adaptive paper/card grain textures, and live OS theme-change tracking.
  - Add a flash-free theme bootstrap script and top-bar theme toggle button to all three galleries with cross-tab `localStorage` sync and icon-only compact mode on narrow viewports; polish semantic badges, card elevation and active borders, lightbox keep/unfollow buttons and status pills, queue result semantics and thin themed scrollbars.
- **Cross-page interaction bug fixes**:
  - Review galleries: validate legacy mark and undo history JSON to prevent crashes on corrupt storage; guard per-author async decision concurrency; fix focus restoration when resolving conflicts, resetting marks, stepping/skipping/undoing in the lightbox and switching queue modes; switch lightbox `#lbView`/`.slide` to `overflow: clip` and reset scroll offsets to prevent hidden horizontal scroll shift when switching and zooming slides; manage lightbox fit timers cleanly and recalculate zoom pan bounds on window resize; hoist `replayBatch` and reset it on account-link navigation/return; guard empty clipboard/download exports; filter `storage` events by `localStorage` and pause preview refreshes while submitting; clean up failed `chrome-error://` tabs in `profile-tab`; cache `unfollow_registry.json` receipts by file signature in `gallery-unfollow`.
  - WPF desktop: preserve DataGrid column sort order across filtering and refreshes; add search placeholder text with a clear button, drag-and-drop list input and a row context menu (enabled dynamically when a row is selected); hide **查看记录** on the log page, toggle **复制记录** / **清空** based on output presence with brief in-button copy feedback; preserve completed task status messages on background refreshes, collect reader output via thread-safe queues and complete dynamic tooltips for all controls; show live re-follow alert counts on **确认重关并移出登记**; compare parsed timestamps when deduplicating `.snapshot-progress.json` in `status.mjs`.
- **Backend robustness & sync hardening**:
  - Rebuild existing galleries after `accept-refollow` removes entries in `run.mjs`; deduplicate repeated `--unfollow-only` and `alt侧未关注(异常)` notes, drop trailing empty colons on 5-retry failures and validate registry/keep-list shapes in `transfer.mjs`; enforce strict JSON shape checks across `build_suspects_latest`, gallery generators and `batch_unfollow`.

## [v0.5.7](https://github.com/ElmaTony/douyin-follow-manager/releases/tag/v0.5.7) · 2026-12-18

### 全页面交互链路修复与体验完善

- **审阅画廊交互与浏览器桥接修复**：
  - 修复单人定位跳转与筛选/撤销边界：`followAccountLink` 响应 `hashchange` 时自动关闭已打开的灯箱并保持原有排序设置；统一以 `linkedAccountId` 校验单人定位与撤销范围；解决全部旧标记冲突并刷新页面后自动回退到「全部标记状态」视图。
  - 修复卡片操作与视图状态竞态：屏蔽空格键长按重复标记及非卡片内按钮误触，避免对默认 `presetKeep` 账号点选「保留」写入无效撤销历史，移除卡片时不可变更新 `visible` 列表并将焦点精准落回下一张卡片的对应按钮（含「移回未审」）；声明阶段前置 `markingInViewer` 消除脚本合并后的暂时性死区异常。
  - 修复灯箱、待取关弹窗与主页标签页复用：`openLb` 重开同一作者时重置缩放样式，拖出图片松手自动清理 `lb.moved` 避免吞掉下次单击，切图导致方向按钮禁用时自动转移焦点，保存与撤销期间锁定灯箱全部审阅按钮；待取关弹窗新增重入防护、`result` 模式跨标签页实时更新与列表清空提示，并完善 `storage.clear()` 同步与并发提示；`profile-tab` 容忍主页自带查询参数并继续保留 `?modal_id=` 独立作品页，并发点击温和提示；`unfollow-action` 将执行期间标记变更单独归类为 `skipped`。
- **后端画廊同步与数据一致性修复**：
  - `open_review_env` 与 `run.mjs` 在重建 `suspects_latest.json` 后同步更新所有已存在的画廊页面，修复跨画廊链接与导出范围不同步问题；`open_review_env` 严格按实际读取字节校验模板标记。
  - `gen_suspect_gallery` 与 `doctor` 统一过滤已不在当前快照中的过期嫌疑条目；`unfollow_list` 校验保护文件与核验文件格式并在导入无匹配保留项时跳过无效写盘；`transfer` 清理重复关注失败备注；`keep list` 支持 `--all` 查看全部永久保留条目。
- **WPF 桌面工作台全页面完善与并发修复**：
  - 「工作台」与「账号操作」补充画廊卡片、导入保留项及确认重关按钮的禁用态动态提示，并将「导入保留项…」与「确认重关并移出登记…」纳入画廊独占互斥锁；修复 `BindAccount` 跨线程日志集合安全与本地数据刷新失败时的底栏/日志提示。
  - 「迁移台账」支持按数字编号搜索并新增居中空状态提示；「账号操作」新增「查看保留名单」入口；「任务记录」顶部新增「复制记录」与「清空」按钮。

### English

- **Fix review gallery interactions & browser-bridge edge cases**:
  - Close an open lightbox and preserve saved `sortOrder` when navigating via `hashchange` account links, check `linkedAccountId` consistently for scoped filtering and undo, and reset `markFilter` from `conflict` back to `all` on reload once no conflicts remain.
  - Guard against key-repeat `Space` presses and non-card clicks, skip redundant undo entries when re-clicking `keep` on `presetKeep` rows, update `visible` immutably when removing rows so batch profile opening keeps consistent snapshots, restore focus to the matching action button (including `none`), and declare `markingInViewer` upfront to prevent script initialization TDZ errors.
  - Reset zoom styles when reopening the same author in the lightbox, clear `lb.moved` after pointer-up outside the image, move focus away when `lbPrev`/`lbNext` become disabled, and disable all lightbox review buttons while async decisions/undo run; add re-entrancy guards, live `result`-mode footer updates, empty-preview hints and `storage.clear()` handling in the queue dialog; keep reusing `profile-tab` when Douyin appends benign query parameters while preserving `?modal_id=` work tabs, and report mid-flight review flips as `skipped` in `unfollow-action`.
- **Fix backend gallery sync & data consistency**:
  - Rebuild all existing galleries in `open_review_env` and `run.mjs` whenever `suspects_latest.json` is regenerated, and check `templateTag` against the exact byte count read from disk.
  - Filter stale `suspects_latest.json` entries missing from `snapshot_latest.json` consistently in both `gen_suspect_gallery` and `doctor`, validate `user_keep_list.json` / `ban_latest.json` arrays in `unfollow_list`, avoid touching `user_keep_list.json` timestamps on empty keep imports, deduplicate retry failure notes in `transfer`, and support `keep list --all`.
- **Enhance WPF desktop workflows & concurrency guards**:
  - Add disabled-state tooltips for gallery cards, **导入保留项…** and **确认重关并移出登记…**, move those keep/registry writes under the gallery-exclusive lock, use thread-safe queues in `BindAccount`, and surface refresh failures in both the log and status bar.
  - Add numeric ID search and a centered empty-state message in **迁移台账**, add **查看保留名单** in **账号操作**, and add **复制记录** and **清空** buttons to **任务记录**.

## [v0.5.6](https://github.com/ElmaTony/douyin-follow-manager/releases/tag/v0.5.6) · 2026-12-15

### 全链路缺陷修复与 CC BY-NC 4.0 协议切换

- **开源协议切换为 CC BY-NC 4.0**：仓库根目录新增完整官方 `LICENSE` 文本，在 `package.json`、`package-lock.json`、Windows 发布压缩包清单与中英文 `README` 中同步声明署名-非商业性使用 4.0 国际许可协议。
- **迁移与批量取关可靠性加固**：
  - 修复大号侧仅凭页面文本“不存在/注销”跳过而未向接口二次核实、导致个人签名含相关词被误标为受限的问题；修复重试小号取关时覆写 `main_follow = "done"`、以及旧 `关注复查未变` 备注未清理或风控备注覆盖其它备注的问题；日志精确区分已完成与未结束状态。
  - 修复批量取关切换不同名单文件时继承旧 `done` 断点导致误跳过、Windows 路径大小写判断不一致及断点文件损坏未明确报错的问题；增强 CSV 保留导入对同账号 `保留=1` 与 `保留=0` 冲突的校验；放宽弹窗类大小写匹配与嵌套按钮去重识别，并在 `final_verify` / `finalize` 中兼容小号侧注销记录与区分“终态未核实”。
- **画廊审阅与桥接同步修复**：
  - 修正低作品画廊在补充锁定状态后的卡片排序与状态标签清理；修复灯箱 `nextReviewer` 与异步保存锁期间的跳转竞态、列表移除最后一个卡片时的焦点与数组边界缺陷，以及队列弹窗提交期间未禁用控件和 `storage` 事件空指针风险。
  - 画廊后台取关将执行前审阅决定改标为保留/未审的情况与快照变更分离处理，记录为“已跳过”而非失败项；优化后台空白页 CDP 探测与关闭清理；统一 `normalizeFileUrl`、桥接调用方 URL 校验与 `profile-tab` 同时去除查询串与 hash 片段。
  - `keep` 命令变更保留名单后自动重建已有画廊；`open` 打开画廊时自动识别依赖数据与保留名单变更并同步更新静态画廊；`refresh_review` 增加 Windows 重命名重试且首次在线更新不再发布空 `snapshot_previous.json`。
- **账号绑定、自检与桌面端并发修复**：
  - 修复 `setup --confirm=<编号>` 等号传参误入交互登录模式的问题；`doctor` 严格校验 `account.*.json` 结构完整性及 `main`/`alt` 角色隔离；`scan_bans_latest` 忽略过期嫌疑条目并处理补抓作品时的窗口关闭异常。
  - 桌面端 `TaskRunner` 为停止与作业句柄赋值加锁并拦截启动间隙取消，消除取消竞态；`Desk` 修复确认弹窗期间后台刷新触发导致任务被静默吞掉、状态圆点判断、“已取消”提示色、非法路径异常捕获及绑定核验输出细节，并在 `status.mjs` 对损坏账号绑定文件做容错降级。

### English

- **Switch open-source license to CC BY-NC 4.0**: Add the full `LICENSE` text at the repository root and update `package.json`, `package-lock.json`, `desktop/package.ps1` and both READMEs to declare Creative Commons Attribution-NonCommercial 4.0 International.
- **Harden migration & batch unfollow execution**:
  - Require API confirmation before marking missing/deleted profiles on the main side, preserve `main_follow = "done"` during alt-side retries, clear legacy `关注复查未变` notes and preserve unrelated notes on rate-limit pauses, and report completion vs. held status accurately in logs.
  - Scope `batch_unfollow` resume state strictly to the matching resolved list file (case-insensitively on Windows) with malformed state reporting, reject conflicting `keep=1` / `keep=0` CSV rows on import, match confirmation modal classes case-insensitively with duplicate-element deduplication, support alt-side deleted accounts in `final_verify`, and distinguish unverified totals in `finalize`.
- **Fix gallery review, queue & browser-bridge edge cases**:
  - Re-sort `review` gallery cards and clear unlocked tags after `addEvidence` locks uncertain entries; fix `nextReviewer` and async lock-wait race conditions in the lightbox, guard `visible.findIndex(...) < 0` and focus restoration when filtering out rows, disable queue controls while submitting, and guard missing `storage` checkboxes.
  - Treat review-decision changes right before background unfollow as `skipped` instead of `failed`, harden background tab creation/cleanup, and strip both `?query` and `#hash` consistently across `normalizeFileUrl`, `gallery-unfollow` and `profile-tab`.
  - Automatically rebuild existing galleries after `keep` updates or when `open` detects newer data/keep-list files, add Windows rename retries in `refresh_review`, and avoid publishing an empty `snapshot_previous.json` on the initial refresh.
- **Fix setup, diagnostics & WPF desktop concurrency**:
  - Support `setup --confirm=<id>` without falling into interactive login, validate binding files and main/alt isolation in `doctor`, and ignore stale `suspects_latest` IDs while catching closed browsers in `scan_bans_latest`.
  - Synchronize `TaskRunner` job assignment and cancellation to avoid stop races, wait for in-flight background refreshes before dispatching confirmed desktop actions in `Desk`, refine status dot colors and invalid-path error handling, and isolate malformed binding files in `desktop/status.mjs`.

## [v0.5.5](https://github.com/ElmaTony/douyin-follow-manager/releases/tag/v0.5.5) · 2026-11-30

### 账号绑定、保留名单管理与全链路校验加固

- 桌面端「账号操作」与命令行统一入口新增浏览器登录绑定大号、小号及登录态核验入口，支持无需手动拼写命令完成首次绑定或重登确认。
- 新增永久保留名单管理能力：支持在桌面端或通过 `keep` 命令从四列决定名单及 CSV 导入「保留」账号、按 `sec_uid` 增删查看，并自动消除对应重关提醒。
- 收紧取关与画廊桥接安全校验：拦截纯空白或全角空格昵称，补齐在线核对干跑与主页身份核对失败时的整页风控检测，兼容无 `role="dialog"` 的二次取关确认模态框，并在上批画廊取关记录损坏时自动容错恢复。
- 增强采集、迁移与名单解析兼容性：支持零关注空列表与主页抖音号粘连文本清洗，缩短在线采集与核验断点保存间隔，支持迁移中修改自定义抖音号后凭永久编号在线复核，兼容 Excel 空尾行与英文表头台账导入。
- 统一低作品画廊生成与自检判定口径，补齐三画廊私密账号与本轮暂缓标签同步、外链安全属性、灯箱空封面防御及损坏快照自检告警。

### English

- Add desktop and CLI (`setup`) workflows to sign in, verify sessions and bind the destination (`main`) or source (`alt`) account directly through the persistent browser.
- Add permanent keep-list management (`keep list|import|add|remove` and desktop **导入保留项…**) to import kept authors from 4-column decision files or CSVs into `data/user_keep_list.json` and automatically clear matching re-follow alerts.
- Harden unfollow and gallery-bridge safety checks: reject whitespace-only nicknames, detect full-page rate-limit/verification prompts during dry-run and identity failures, match class-based unfollow confirmation modals without `role="dialog"`, and recover cleanly from corrupted `gallery_unfollow_last.json` state.
- Improve collection, migration and list-import resilience: handle empty (`null`) following lists on zero-follow accounts, strip adjacent `IP属地`/copy text around Douyin IDs, checkpoint collection progress every 5 accounts, verify custom `unique_id` changes via `legacy_short_id` during transfers, and tolerate blank Excel rows and English CSV headers.
- Align low-post counts across gallery generators and `doctor`, sync `secret` and `review_pending` badges across all three galleries, harden lightbox/queue edge cases and flag malformed snapshots as `FAIL` in diagnostics.

## [v0.5.4](https://github.com/ElmaTony/douyin-follow-manager/releases/tag/v0.5.4) · 2026-11-28

### 画廊桥接、迁移保护与桌面稳定性

- 修复 Windows 小写盘符路径下本地文件 URL 大小写不一致导致画廊内取关和专用主页标签页复用失效的问题；画廊内连续取关增加随机间隔，筛选移除最后一张卡片并关闭灯箱时自动回退焦点。
- 增量迁移点击前校验关注与取关按钮实际文案，收紧取消关注确认弹窗匹配，并在大号关注成功后立即落盘台账；合并与迁移改名时保留历史曾用名供嫌疑画廊比对，重试成功或重置挂起项时清理残留失败备注。
- 在线更新审阅数据发布后自动联动更新取关登记表与重关提醒，永久保留名单自动豁免重关告警，桌面端与命令行新增确认重关并移出登记表入口。
- 从文件执行批量取关支持同名单按处理上限分批自动续跑跳过已完成项，优先精确匹配 CSV 列名，还原报表公式前缀并兼容首尾空白昵称；收紧项目自检对核心 JSON 结构的校验并消除非数组数据导致的崩溃。
- 修复桌面端在关闭确认弹窗期间任务恰好结束触发窗口重入关闭异常的问题，改为异步探测 Node.js 运行时并避免作业句柄释放竞态，保留画廊打开期间运行本地任务后的状态提示，并重构中英文自述文档。

### English

- Normalize Windows `file://` URL casing so in-gallery unfollows and reusable profile tabs work reliably from lowercase drive paths, add randomized pacing between in-gallery unfollows and restore focus cleanly when closing the lightbox after filtering out the last card.
- Verify live follow/unfollow button labels before clicking during transfers, scope unfollow confirmation dialogs, persist destination completions immediately before source actions, retain `former_nicknames` across merges and renames, and clear stale failure notes after successful retries or `reset-held`.
- Sync the unfollow register and re-follow alerts automatically when publishing online updates, exempt permanently kept accounts from re-follow warnings and add a desktop and CLI action (`accept-refollow`) to acknowledge intentional re-follows.
- Skip already-completed entries across `--limit` batches on the same imported file, prefer exact CSV column matches, strip report formula-guard prefixes on re-import, normalize nicknames during execution checks and harden `doctor` against malformed or non-array JSON files.
- Fix a WPF `Window.Closing` re-entrancy crash when tasks finish while the confirmation dialog is open, resolve Node.js off the UI thread without stdout/stderr pipe deadlocks or job-handle disposal races, preserve gallery-running status after local tasks complete and rewrite the Chinese and English READMEs.

## [v0.5.3](https://github.com/ElmaTony/douyin-follow-manager/releases/tag/v0.5.3) · 2026-11-27

### 迁移稳定性、画廊审阅与桌面体验

- 增量迁移遇到已在登记表或保留名单中的账号时，记录保护跳过并继续处理同批其余账号；单账号核对异常或关注未变不再重复空等或阻断后续批次，遇到平台风控仍立即暂停。
- 合并小号关注列表时同步已知账号的最新昵称与抖音号，并对重新关注曾取关博主的记录给出提醒；迁移过程对仅昵称更新的账号支持在线复核后继续处理，终态核验支持复用未变动的已完成记录并在完成后清理临时导出文件。
- 修正跨画廊定位单人后直接切换筛选会把账号标识留在搜索框的问题，修复灯箱放大封面后切换作品时旧图未复位遮挡画面的问题，并增强单条损坏审阅记录的读取容错与停更画廊排除统计。
- 收敛关注列表分页重试、二次取关确认定位、上海时区取关日期与全链路原子文件写入；补齐项目自检对 Node.js 20+ 版本及全部运行脚本的检查。
- 修复桌面端确认中止任务或关闭窗口期间任务刚好完成导致状态滞留的问题，支持按台账状态与备注搜索，优化长日志翻阅时的自动滚动及画廊计数读取速度。

### English

- Continue processing the remaining batch when an incremental transfer skips a protected or previously unfollowed account. Isolated account failures no longer stall or repeat across batches, while platform rate-limit or verification prompts still pause immediately.
- Refresh stored nicknames and Douyin IDs when merging source follows, warn when a re-followed account matches the unfollow register, verify renamed accounts online during transfer, reuse unchanged completed records during incremental verification and remove temporary export files afterward.
- Clear temporary account IDs from the search box when changing filters from a focused cross-gallery link, reset zoom transforms when switching works in the lightbox, tolerate malformed per-author storage entries and count only matching inactive accounts in the stale-gallery exclusion summary.
- Share paginated following-list retries, scoped unfollow confirmation matching, Shanghai-date registry stamps and atomic file writes across scripts, and verify Node.js 20+ and the complete script set in self-checks.
- Re-check live task state after confirmation dialogs on the desktop, extend ledger search to status labels and notes, preserve scroll position while reading earlier task output and read gallery counts from page headers.

## [v0.5.2](https://github.com/ElmaTony/douyin-follow-manager/releases/tag/v0.5.2) · 2026-11-25

### 互关兼容、大列表采集与桌面并发

- 支持核对、取关和迁移互相关注（朋友）状态的账号。终验和核对表不再把互关账号误判为异常。
- 关注列表分页上限随关注总数自动扩展，支持超过 3,000 人的关注采集与登记表刷新。在线采集与主页核验在连续失败过多时保存进度并提前中止，避免无效重试。
- 统一工作台、迁移驱动与自检对已完成、受限挂起和待处理台账的统计。异常挂起或命中保护名单的记录不再阻塞后续迁移队列，可在「迁移台账 → 重置异常项」重新放回待处理。
- 同日多次刷新取关登记表会保留当天已见过的关注记录，立即登记当日取关的账号，并在工作台与自检报告提示疑似重新关注的博主。
- 审阅画廊打开期间，桌面端仍可运行对比快照、本地名单预览、项目自检和刷新数据；中止本地任务不会关掉正在浏览的画廊。
- 修正停更画廊对无可见日期账号误标「活动分组变化」、灯箱遮挡跨页修改提示及动态冲突计数问题，扩充常见内容转向识别类别，并统一对比报表本地日期、CSV 防公式注入与 Windows 压缩包目录路径格式。

### English

- Verify, unfollow and transfer mutual-follow accounts without false status errors across gallery batches, file imports and final cross-checks.
- Scale pagination dynamically for accounts following more than 3,000 authors. Online collection and profile verification save progress and stop early after repeated consecutive failures.
- Align completed, held and pending ledger states across the dashboard, migration driver and diagnostics. Held or protected entries no longer block newer rows and can be queued again with **重置异常项**.
- Multiple same-day registry refreshes preserve earlier observations so intra-day unfollows are recorded immediately, and suspected re-follows surface in dashboard warnings and self-checks.
- Keep local actions such as snapshot comparison, list preview, self-check and data refresh available while a review gallery is open. Stopping a local task leaves the open gallery window running.
- Avoid false inactivity-group change badges when post dates are unavailable, surface cross-tab edit notices inside open dialogs, expand caption-shift categories, use local dates and formula guards in exported reports, and normalize forward-slash paths in the Windows ZIP package.

## [v0.5.1](https://github.com/ElmaTony/douyin-follow-manager/releases/tag/v0.5.1) · 2026-11-24

### 名单核对与中断恢复

- 关闭名单、刷新、切换画廊或遇到提交错误时，已取消的勾选会保留。核对期间其他画廊移回未审或改为保留的人会从名单移除，新标记需再次勾选。名单支持全选和全不选。
- 重试只列出上批未完成且审阅决定未变的人。另有「全部待取关」入口，可主动查看其他候选。
- 上一批的逐人结果保存在本机。重开后可区分已登记、尚未开始和中断待复核的账号。恢复后需要再次确认才会执行。
- 执行前再次检查当前标记。批量处理复用未变化的快照，单人复核只读取所需的标记记录。桌面打开旧画廊时按模板内容检查更新，已有标记继续有效。

### English

- Unchecked authors stay deferred across dialog closes, reloads, gallery switches and submission errors. Authors marked to keep or moved back to undecided disappear from an open confirmation list. Newly changed decisions require selection. Select or clear the full list in one click.
- Retry only unresolved authors whose decision is still current. The full pending queue remains available separately.
- The last batch is saved locally. Reopening distinguishes recorded results, work that never started and actions that need verification. A recovered batch requires confirmation before it can run again.
- The app checks the current decision immediately before acting. Batch verification reuses an unchanged snapshot and reads the requested decision records. The desktop launcher checks the generated gallery template for updates and preserves existing marks.

## [v0.5.0](https://github.com/ElmaTony/douyin-follow-manager/releases/tag/v0.5.0) · 2026-11-24

### 画廊内取关

- 三个画廊共用待取关名单。点卡片或在作品预览中连续标记后，可在画廊内逐人核对、取消勾选，一次确认即可执行。
- 切换画廊后仍可查看本批进度和逐人结果。已核实未关注的账号即时登记并退出待处理和导出名单。失败项保留，可单独重试。
- 画廊和文件导入共用大号身份、目标账号及关注状态核对。确认名单后更新的标记会重新核对，防止误取关。文件导入和在线核对在后台运行。
- 打开旧版生成的画廊时会更新操作入口，沿用原有审阅标记。已统一历史发版标题格式。

### English

- Review one deduplicated queue shared by all three galleries. Mark authors on a card or in the cover viewer, uncheck anyone to defer, and confirm the batch in place.
- Switch galleries while a batch runs and inspect individual results. Verified unfollows go straight into the local register and leave pending lists and exports. Unresolved entries can be retried separately.
- Gallery execution and file imports share checks for the signed-in account, author identity and live follow state. Decisions are checked again before acting. File imports and online checks run in the background.
- Previously generated galleries gain the new controls when opened from the desktop and retain their review marks. Historical release titles now follow one format.

## [v0.4.1](https://github.com/ElmaTony/douyin-follow-manager/releases/tag/v0.4.1) · 2026-11-24

### 维护与复测

- 桌面和画廊复测默认不保存截图。需要检查画面时，桌面复测使用 `-KeepScreenshots`，画廊复测使用 `--keep-screenshots`。截图保存在所测项目的数据目录内。
- 桌面复测结束后清理测试名单、辅助脚本和进程编号文件。发版收尾会核验下载文件，再清理本地旧安装包、临时解压目录及过期日志。历史发布仍可在 GitHub 下载。

### English

- Desktop and gallery checks save screenshots only when requested. Use `-KeepScreenshots` for the desktop or `--keep-screenshots` for the gallery. Images stay in the data folder under test.
- Desktop checks remove their sample list, helper script and process ID file on exit. Release housekeeping verifies the downloads, then removes superseded local packages, temporary extracts and obsolete logs. Previous releases remain available on GitHub.

## [v0.4.0](https://github.com/ElmaTony/douyin-follow-manager/releases/tag/v0.4.0) · 2026-11-24

### 多画廊审阅

- 同一博主在三个画廊共享保留和取关标记。旧版各画廊的决定一致时自动沿用。若有冲突，会显示「旧标记有冲突」，可筛出、核对各画廊原来的选择后重新决定。当前结果和整页名单把尚未解决的冲突标为「待复核」，账号操作预览会跳过。
- 新增「三个画廊已标记」导出范围。从任一画廊复制或下载都只需一次，按账号去重，只包含本次快照中可审阅且已决定的博主。保留名单、资料待核、冲突和未审账号均不会进入合并名单。
- 重新打开工具后，也可以在卡片上点「移回未审」，把以前的决定移出已标记名单并放回待审队列。这个操作同样可以撤销。
- 复制和下载前可核对各类决定的人数。文件名包含所选范围、快照日期与导出时间，方便区分连续下载的名单。
- 同一标签页内，切换画廊后仍能撤销共同博主的决定。在单人页面，撤销只作用于眼前这位博主。其他标签页后来改过的决定受到保护，即使最终显示的选项恰好相同。每个标签页对同一快照最多保存最近 50 笔手动操作。
- 从一个画廊经过另两个画廊查看同一位博主，可以逐层返回。来源和目标快照不同会得到提示。旧链接中的博主已不在目标画廊时，页面会说明原因并保留返回入口。

### 分类与依据

- 跨画廊入口显示另一个画廊的入选理由，包括主页或列表作品数、距最近已知发布的天数、历史昵称或本轮改名。资料不足、异常保留及名单保护在各画廊统一生效。
- 「从快照重建」会重新分析改名线索。只发生全半角或首尾空格变化的昵称不计为改名。前后两次快照昵称相同、但台账有不同旧名时，标为「历史名称不同」。缺少主页核验的线索会保留供查看，等待核验后再决定。
- 两条作品文案仅重复同款、下单或折扣等推广措辞时，不再据此判定内容转向。主题变化仍须有不同文案支持具体题材。
- 本轮作品日期不可见时，若旧快照已经记录近 30 天内的发布，停更画廊会排除该账号。

### English

- Keep and unfollow decisions follow the author across all three galleries. Matching legacy marks carry over. Conflicting legacy marks show the original choice in each gallery and can be filtered and resolved explicitly. Current-result and whole-gallery exports label unresolved rows as pending review, and the action preview skips them.
- Choose **三个画廊已标记** to copy or download one deduplicated list from any gallery. It includes current, eligible authors with a keep or unfollow decision. Protected, uncertain, conflicting and unreviewed entries are excluded.
- Reopen a previously decided author with **移回未审**. This removes the author from the combined list, returns them to the review queue and supports undo.
- The export preview counts each decision type. Download filenames include the scope, snapshot date and export time.
- Undo follows shared authors in the current tab. A single-author view limits undo to that person. Revision checks preserve newer edits made in other tabs, including edits that ended on the same choice. The tab keeps its last 50 manual edits for the snapshot.
- Return through a chain of galleries without losing the author. Cross-snapshot and missing-author links explain what changed.
- Repeated calls to buy, product matches and discounts alone no longer count as a change of topic. A shift requires distinct captions supporting a concrete subject.
- Cross-gallery links show the evidence behind each match. Offline rebuilds recheck name history, distinguish historical names from changes since the previous snapshot and ignore width or surrounding-space differences. Authors with incomplete verification have the same review restrictions in every gallery. A recently documented post excludes an author from inactivity review even when its date disappears in the current sample.

## [v0.3.0](https://github.com/ElmaTony/douyin-follow-manager/releases/tag/v0.3.0) · 2026-11-24

### 画廊与主页

- 从作品大图直接打开当前博主的主页，返回后继续查看同一张作品。从工作台打开画廊时，可勾选「复用主页标签页」，逐个查看不同博主。Ctrl 单击或鼠标中键仍可另开标签页作对照。
- 关闭专用主页页签后，下次会重新打开。如果已在该页进入作品、打开作品弹层或转到其他地址，下一个主页会另开，保留正在看的内容。直接打开本地 HTML 时，主页使用普通浏览器链接。
- 批量打开主页可选每次 1 位或 5 位。同一份快照中的三个画廊共享主页记录：默认跳过本轮已经打开或已经复制过链接的博主。卡片区分两种状态，仍可单独重看，也可从头重看当前结果。主页记录与保留、取关决定分别保存。
- 画廊导航随页面滚动保持可用。在同一标签页切换画廊后，返回时恢复原列表的阅读位置。跨画廊定位同一博主时，页面提供返回来源画廊和查看本画廊原列表两个入口。

### 连续审阅

- 修复双击大图标记按钮会把同一决定写给下一位博主的问题。快速连续点击列表同一位置及长按标记按钮也有防误触处理。
- 大图新增「暂跳下一位」和「撤销上一笔」。暂跳不会写入决定，本次连续预览会绕过暂跳者。撤销可回到刚刚标记的博主及作品。同一浏览器标签页、同一快照内切换画廊后，仍可撤销该画廊最近的手动决定，最多保留 50 笔撤销记录。
- 修复封面加载失败时卡片高度突变的问题。关闭大图时，当前博主仍在筛选结果中会定位到对应卡片。

### English

- Open the author's profile directly from the cover viewer without losing the current work. Galleries launched from the desktop can reuse one profile tab for individual visits. Ctrl-click or middle-click opens a separate comparison tab. If the user has moved on to a work or another address, that tab is preserved.
- Open profiles one or five at a time. All three galleries in the same snapshot distinguish opened profiles from links copied as a fallback. The batch skips both by default and supports replay. Profile browsing never changes review decisions.
- Sticky gallery navigation, restored reading positions and explicit links back to the source gallery make round trips easier.
- Double-click and repeat-key handling prevents accidental decisions during rapid review. Skip an author without marking, or undo and return to the same work. Each gallery retains up to 50 manual decisions for undo in the current tab and snapshot.
- Failed cover images retain their layout space. Closing the viewer returns focus to the current author's card when it is still visible.

## [v0.2.0](https://github.com/ElmaTony/douyin-follow-manager/releases/tag/v0.2.0) · 2026-11-24

从 v0.1.0 升级后，可以先对比两次关注快照，集中审阅本轮有变化的博主，再按当前筛选导出决定名单。

### 审阅与导出

- 三个画廊支持「只看本轮变化」「多画廊命中」和「未标记 · 无封面」。可以组合分类与标记状态、按粉丝数或停更时间排序，搜索昵称、曾用名、抖音号和文案。卡片显示变化依据及其他画廊的待核原因，跨画廊查看同一博主后可返回原筛选与批次位置。
- 可撤销上次标记，筛选条件会随画廊保存。大图预览支持标记后切换到下一位有封面的未标博主，并提示剩余无封面账号。修复手动标记一位时把系统锁定或预设保留的其他账号一起写入决定记录的问题；已有标记原样保留。
- 复制和下载名单可选「当前结果」或「整个画廊」，默认跟随当前筛选，并显示可导出人数。受保护账号会被排除；空结果可一键清除筛选，零条可导出记录时禁用复制和下载。浏览器拦截批量打开主页时，成功复制的链接会计入已交付批次，复制失败可从原处重试。

### 分类与作品

- 低作品画廊优先使用主页核验的作品数，支持筛选 0 部、1–5 部和 6–19 部。私密账号、作品数未知或与可见记录不符时单列待核。停更按快照时点的完整天数分档，上次确实看到过的发布日期也会纳入判断；仅有作品数而缺少可见日期时单列待核。
- 区分历史曾用名与上次采集以来的改名。主题变化须由前后多条不同文案支持，卡片可查看对应证据。重复文案、同一批共有样本及证据并列的主题不会单独触发判定。
- 近期作品按发布时间排列，同一条作品的封面、日期、文案及原作链接一起展示，支持视频和图文。封面加载失败会尝试备用地址；旧快照无法对应原作时会注明历史封面。修正卡片与作品预览跨午夜显示不同日期的问题。

### 桌面与采集

- 工作台新增「对比上次快照」，按稳定账号标识生成本地 CSV，列出新增、移出、改名、抖音号、粉丝数和作品数变化，以及可见作品更新、恢复发布、进入停更观察、可见日期回退和作品数跨过 20 部门槛等情况。首次采集前禁用重建，取得两次有效快照后才启用对比。
- 在线采集分批保存作品与主页核验进度。中断后六小时内重新更新，会核对账号和当前关注名单，复用可用结果，补查新增、未完成和作品数已变化的记录。修复续采时旧缓存覆盖新作品的问题；旧快照补图失败可单独重试。
- 发布本地快照与画廊前先校验整批文件，避免损坏文件导致部分画廊提前替换。更新了项目自检、离线回归和桌面、浏览器操作测试。

### English

- Compare two follow snapshots and export a CSV covering membership, names, IDs, counts, publication activity and threshold crossings. The desktop enables comparison and rebuilding when their inputs are ready.
- Combine change, cross-gallery, decision and missing-cover filters. Search former names and captions, sort results, undo a mark, or inspect the same author in another gallery and return to your saved position. Protected and preset rows are no longer stored as manual decisions when marking someone else.
- Export the filtered results or the entire gallery, with eligible counts shown before copying or downloading. Clear filters in one click. Successfully copied fallback profile links advance the batch cursor; failed copies can be retried.
- Low-post and inactivity categories use verified counts, full-day boundaries and previously observed publication dates. Limited visibility is flagged for review. Renames are dated against the previous snapshot, and topic changes require distinct evidence on both sides.
- Browse dated video and photo posts with matched covers, captions and original links. Use the cover viewer to mark and advance, then review authors without covers. Alternative cover URLs, legacy-cover labels and consistent calendar dates improve older snapshots and missing images.
- Resume interrupted collection within six hours after rechecking the account and following list. Recent results take precedence over stale checkpoints. Failed legacy cover lookups can be retried independently, and all pending local output files are validated before replacement.

## [v0.1.0](https://github.com/ElmaTony/douyin-follow-manager/releases/tag/v0.1.0) · 2026-11-23

首个 Windows 公开版本，包含关注工作台、迁移台账、账号操作与任务记录。

- 可按低作品、停更或资料变化审阅账号，保存标记并导出决定名单。
- 双账号迁移逐条确认目标关注状态。取关清单支持本地预览、在线核对和执行前确认。
- 首次使用时在本机绑定账号，Chrome 路径可自动发现或手动指定。
- 暖白纸感与陶红色桌面主题，程序文件、窗口左上角和标题栏共用「关」字图标。

### English

- First Windows desktop release with a dashboard, searchable ledger, account actions and task log.
- Three review galleries support local marks and decision-list export. Transfers verify the destination account's follow before processing the source.
- Local account binding, configurable Chrome discovery and a warm paper-and-terracotta interface.
