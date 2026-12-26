<div align="center">
  <img src="desktop/desk.svg" width="76" alt="Guanxu icon">
  <h1>Guanxu · Douyin Follow Manager</h1>
  <p><a href="README.md">简体中文</a> · <strong>English</strong></p>
  <p><strong>Local Windows desktop tool for reviewing, pruning, and incrementally transferring your Douyin follows.</strong></p>
  <p>Collect a full destination follow snapshot and recent visible posts once, triage low-activity, inactive, and renamed/topic-shifted accounts across three local galleries, execute verified unfollows directly in-gallery, or run two-account incremental transfers safely.</p>
  <p>
    <a href="#download--requirements">Download v0.6.2</a> ·
    <a href="#key-features">Key features</a> ·
    <a href="#quick-start">Quick start</a> ·
    <a href="#workflows">Workflows</a> ·
    <a href="#shortcuts--themes">Shortcuts &amp; themes</a> ·
    <a href="#safety--data-integrity">Safety &amp; privacy</a> ·
    <a href="#cli--building-from-source">CLI &amp; build</a> ·
    <a href="#faq">FAQ</a> ·
    <a href="CHANGELOG.md">Changelog</a>
  </p>
  <img src="assets/dashboard.png" width="860" alt="Guanxu dashboard preview showing migration progress, follow snapshot, and three review galleries">
  <p><sub>All accounts, counts, and migration states shown in previews are fictional. The application UI is in Simplified Chinese.</sub></p>
</div>

## Why Guanxu

- **Structured triage instead of endless scrolling**: Generate three local galleries displaying recent post covers, publication dates, rename history, and caption topic-shift evidence so you can review large following lists without opening every profile manually.
- **Decoupled decisions & verified execution**: Decisions stay local and can be reviewed in a single deduplicated in-gallery unfollow queue, or exported/imported as 4-column decision files and CSV lists for preview, dry-run verification, and resumable batched unfollowing.
- **Safe two-account transfers**: Follows are verified on the destination account and persisted before touching the source account, with full support for both one-way and mutual follows and automatic isolation of restricted or failed rows.
- **Local-only storage & layered guards**: Browser profiles, snapshots, ledgers, and decisions never leave your machine; every follow/unfollow click checks signed-in owner identity, target profile metadata, and live button text while locking protected and penalized accounts.

## Download & Requirements

| Platform | Latest Release (v0.6.2) | Requirements |
| --- | --- | --- |
| Windows x64 | [Windows ZIP](https://github.com/ElmaTony/douyin-follow-manager/releases/download/v0.6.2/douyin-follow-manager-0.6.2-windows-x64.zip) · [SHA256SUMS.txt](https://github.com/ElmaTony/douyin-follow-manager/releases/download/v0.6.2/SHA256SUMS.txt) | Windows 10/11 x64, Node.js 20+, Google Chrome, .NET Framework 4.8 with WPF |

- **Portable bundle**: The Windows ZIP includes the compiled `关序.exe` desktop app, all Node.js scripts, and `playwright-core`. Extract the full archive to any writable directory to get started.
- **In-place upgrades**: Close any running `关序.exe` and review browser windows, then extract the new ZIP over your existing directory—your local `data/` folder and `profiles/` sessions remain intact.
- **Archive policy**: Prebuilt Windows packages and SHA-256 checksums are published for the [Latest Release](https://github.com/ElmaTony/douyin-follow-manager/releases/latest) only; earlier releases retain their release notes.

## Key Features

| Area | Capabilities |
| --- | --- |
| **Dashboard** | Track destination snapshot time and follow count, migration progress ring, held/pending counts, unfollow register totals, re-follow alerts, and diagnostic summaries; switch between System, Light Paper, and Dark Pine-Soot themes with automatic sync to galleries. |
| **Three Review Galleries** | Generate offline HTML galleries for low posts (`< 20`), inactivity (`> 30` days), and rename/topic shifts; share decisions, undo history, and profile-visit state across galleries with multi-criteria filtering, continuous lightbox triage, reusable profile tabs, and in-gallery unfollowing. |
| **Migration Ledger** | In-place filtering across ID, nickname, Douyin ID, status badges, and notes; bidirectional status dropdown (All / Pending / Held & Errors / Completed) synced with **仅待处理**, right-click copy menu (nickname, ID, or row summary), and one-click retryable-row reset. |
| **Account Actions** | One-click browser sign-in and binding for destination (`main`) and source (`alt`) accounts; drag-and-drop or browse TXT/TSV/CSV lists to preview, dry-run check, import permanent keeps, or run batched unfollows; trigger incremental transfers and register updates. |
| **Task Log** | Dark terminal view streaming live execution output, warnings, and errors with instant report loading, copy/clear controls, and safe process-tree cancellation for running tasks and browsers. |

## Quick Start

1. **Install prerequisites**
   Ensure [Node.js](https://nodejs.org/) (20+) and [Google Chrome](https://www.google.com/chrome/) are installed, then extract the latest Windows ZIP to a writable folder.
2. **Sign in & bind accounts**
   Launch `关序.exe`, open **账号操作**, and click **登录 / 绑定大号…** (plus **登录 / 绑定小号…** if you plan to transfer from a source account). Sign in inside the launched browser, close the window, and confirm the detected account. Alternatively, bind via CLI:

   ~~~powershell
   node scripts/run.mjs setup main
   node scripts/run.mjs setup alt
   ~~~

3. **Collect a snapshot & build galleries**
   Click **在线更新审阅数据…** on the dashboard to fetch the destination following list, recent visible works, and profile verification status, publish the snapshot transactionally, generate all three galleries, and sync the unfollow register (interrupted runs resume within 6 hours).
4. **Review & prune or transfer**
   - **In-gallery unfollow**: Open any gallery from the dashboard, mark authors as **待取关** on cards or inside the lightbox, then click **处理待取关** to review the deduplicated cross-gallery queue and execute verified unfollows in the background.
   - **Incremental transfer**: Once both accounts are bound, click **开始增量迁移…** under **账号操作** to run preflight checks, ledger merge, rate-limited migration, and final verification.

## Workflows

### 1. Gallery Review & Batch Unfollows

- **Multi-criteria filtering**: Combine **只看本轮变化**, **多画廊命中**, **未标记 · 无封面**, work-count buckets (`0`, `1–5`, `6–19`), full-day inactivity tiers (`31–90`, `91–180`, `181+`, or pending activity), and rename/topic-shift filters. Sort by default grouping, longest inactivity, or follower count, and run IME-friendly multi-term searches across current/former nicknames, Douyin IDs, and captions.
- **Continuous cover lightbox**: Pointer-anchored wheel zoom, full-bounds panning, direct links to original videos/notes, temporary skip, and undo back to the exact slide; a dedicated `#lbToast` pill keeps status indicators legible while marking automatically advances to the next unmarked author with covers.
- **Cross-gallery sync & profile browsing**: Decisions, theme state, and profile-visit history sync across all three galleries; cross-gallery author jumps preserve a return breadcrumb and restore scroll positions. Desktop-launched galleries can enable **复用主页标签页** to reuse one profile tab (`Ctrl`-click or middle-click opens a separate tab), or open 1 or 5 profiles per batch.
- **In-gallery & list-based execution**: Unchecking items in the queue dialog defers them across galleries for the current snapshot, unresolved rows can be retried individually, and verified unfollows immediately enter the local register. You can also export 4-column decision lists by scope (**当前结果**, **整个画廊**, or **三个画廊已标记**) or import TXT/TSV/CSV files under **账号操作 → 从文件取关** with preview, dry-run, and resumable `--limit` batches.

### 2. Incremental Transfers & Unfollow Register

- **Four-stage transfer pipeline**: Running **开始增量迁移…** executes `preflight` (verifies bindings and following totals) → `merge` (tracks `former_nicknames` and warns on register hits) → rate-limited batched `driver` → `final_verify` & `finalize` (`data/crosscheck.csv`, `data/ledger.csv`).
- **Mutual-follow support & fault isolation**: Handles both one-way and mutual follows (`follow_status=1|2`), writes destination completions immediately before touching the source account, holds isolated restricted/failed entries without stalling subsequent rows, pauses immediately on platform risk prompts, and lets you requeue retryable rows via **迁移台账 → 重置异常项**.
- **Unfollow register & re-follow handling**: Comparing dated full following lists populates `data/unfollow_registry.json`, preventing accidental destination re-follows during transfers. Intentional re-follows raise a dashboard alert that can be cleared via **确认重关并移出登记…**, while accounts in `data/user_keep_list.json` are automatically exempted.

## Shortcuts & Themes

### Dual Theme System (Light Paper & Dark Pine-Soot)

Both the WPF dashboard and all three HTML galleries share the warm Paper / Pine-Soot palette with **System / Light / Dark** modes:
- Desktop theme preferences persist in `data/ui_prefs.json`, sync Windows 11 DWM caption/border colors, and reset cleanly when Windows High Contrast is enabled.
- Galleries opened or refreshed from the workspace automatically inherit the desktop theme as their default and synchronize manual switches across open browser tabs.

### Keyboard Shortcuts

| Scope | Shortcut | Action |
| --- | --- | --- |
| **Desktop global** | `Ctrl+1` / `2` / `3` / `4` | Switch between Dashboard, Ledger, Actions, and Task Log |
| **Desktop global** | `F5` | Reload local snapshots, ledger, and gallery counts |
| **Desktop ledger / inputs** | `Ctrl+F` / `Esc` | Focus ledger search; press `Esc` to clear search, list path, or limit fields |
| **Gallery list** | `/` / `Esc` / `Z` | Focus search with `/`; clear search (or blur when empty) with `Esc`; undo last mark with `Z` |
| **Cover lightbox** | `K` / `U` / `S` / `Z` | Mark keep & advance / mark unfollow & advance / skip / undo last mark |
| **Cover lightbox** | `←` `→` / `Home` `End` / `+` `-` `0` | Navigate slides; jump to first/last cover; zoom in, zoom out, or reset to 100% |

## Safety & Data Integrity

- **Triple identity & button-text checks**: Before every follow or unfollow click, Guanxu verifies the signed-in owner, URL/API `sec_uid`, Douyin ID, normalized nickname, and live button text to guard against stale caches or wrong targets.
- **Protected & uncertain locks**: Permanent keeps (`data/user_keep_list.json`), penalized accounts (`data/ban_latest.json`), and accounts with conflicting post visibility are locked across all galleries and blocked during execution.
- **Transactional snapshot publishing**: Online updates stage collection, suspect analysis, profile checks, and all three galleries in a temporary workspace and verify SHA-256 checksums before atomically replacing live files.
- **Strict local storage**: All state and reports live in `data/`, and browser sessions live in `profiles/`. Nothing is sent to external servers—keep both folders private and never publish real account data.

## Preview

<details>
<summary>Expand migration ledger preview (fictional data)</summary>
<p><img src="assets/ledger.png" width="860" alt="Sample migration ledger showing completed, restricted, error, and pending status badges"></p>
</details>

## CLI & Building from Source

Every core workflow is also available via `node scripts/run.mjs <command>`:

| Command | Description |
| --- | --- |
| `node scripts/run.mjs setup <main\|alt>` | Launch the browser to sign in and bind the destination or source account |
| `node scripts/run.mjs check [--browser]` | Run read-only diagnostics (`--browser` also verifies headless Chrome startup) |
| `node scripts/run.mjs refresh` | Collect snapshot, verify profiles, rebuild galleries, and sync the unfollow register |
| `node scripts/run.mjs rebuild` | Re-run analysis, verification, and gallery generation from `data/snapshot_latest.json` |
| `node scripts/run.mjs gallery [review\|stale\|suspect\|all]` | Regenerate one or all gallery HTML files from local data |
| `node scripts/run.mjs open [review\|stale\|suspect]` | Launch the bound review browser for local galleries (enables in-gallery unfollow & tab reuse) |
| `node scripts/run.mjs diff` | Compare the latest two complete snapshots and export `data/snapshot_changes.csv` |
| `node scripts/run.mjs preview <list>` | Parse and preview eligible targets from a 4-column decision file or CSV locally |
| `node scripts/run.mjs unfollow <list> [--execute] [--limit N]` | Verify or execute unfollows for an imported list (supports resumable `--limit` batches) |
| `node scripts/run.mjs keep [list\|import <list>\|add <sec_uid...>\|remove <sec_uid...>]` | Inspect, import, or update the permanent keep list (`data/user_keep_list.json`) |
| `node scripts/run.mjs transfer` | Run the full two-account incremental transfer workflow |
| `node scripts/run.mjs reset-held [--include-protected]` | Reset retryable held ledger entries to pending and clear stale error notes |
| `node scripts/run.mjs registry` | Fetch the complete main following list to update the unfollow register and re-follow alerts |
| `node scripts/run.mjs accept-refollow --all` | Acknowledge intentional re-follows and remove them from the unfollow register |

### Build & Test Locally

~~~powershell
git clone https://github.com/ElmaTony/douyin-follow-manager.git
cd douyin-follow-manager
npm ci
npm run qa
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File desktop/build.ps1
powershell.exe -NoProfile -STA -ExecutionPolicy RemoteSigned -File desktop/qa.ps1
node scripts/run.mjs check --browser
~~~

- `npm run qa` runs 55 offline safety tests (`qa_safety.mjs`), headless in-gallery unfollow end-to-end tests (`qa_unfollow.mjs`), and headless three-gallery UI tests (`qa_gallery.mjs --offline`) using fictional local fixtures.
- `desktop/qa.ps1` verifies all WPF dashboard flows and theme persistence in an inactive off-screen window.
- Run `powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File desktop/package.ps1` to build the release ZIP and `SHA256SUMS.txt`.

## FAQ

- **Why are the gallery cards disabled on first launch?**
  Galleries are built from your local destination snapshot. Bind your main account and run **在线更新审阅数据…** once; when a snapshot already exists, use **从快照重建** to regenerate offline.
- **Where is local data stored, and how do I manage another account pair?**
  All local state lives in `data/` and browser profiles live in `profiles/`. Extract the application into a fresh directory to manage a separate pair of accounts.
- **What if I encounter an identity mismatch or verification challenge?**
  Inspect **任务记录** to verify the signed-in account matches the bound role; if Douyin displays a captcha or rate-limit prompt, complete verification in the official browser page before retrying.
- **How do I use a custom Chrome path?**
  Set the `GUANXU_CHROME` environment variable to the full path of `chrome.exe` and launch `关序.exe` or the CLI from that same shell.

## License

This project's source code and desktop application are licensed under [Creative Commons Attribution-NonCommercial 4.0 International (CC BY-NC 4.0)](LICENSE) ([creativecommons.org/licenses/by-nc/4.0/](https://creativecommons.org/licenses/by-nc/4.0/)). Attribution is required and commercial use is prohibited. Third-party dependencies such as Playwright Core remain under their respective licenses.

Guanxu is an independent open-source desktop utility and is not affiliated with Douyin.
