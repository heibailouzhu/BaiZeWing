# 白泽机场客户端 · 与上游差异记录（BRAND-DIFF）

> 维护本文件的目的：fork 后与上游 Clash Verge Rev 的所有差异点集中记录，
> 将来合上游更新时按此排查冲突。分支：`baize/m1`（M1）→ `baize/m2`（M2，由 baize/m1 切出）。

## 1. 分支基线

- 上游：`https://github.com/clash-verge-rev/clash-verge-rev`
- 基线 commit：`6e08a77a8430593e9a72fe0059d9a6b7cddff6b2`（上游 dev，2026-10-12，v2.5.9）
- 本分支：`baize/m1`，由基线直接切出，未 merge 上游后续提交。

## 2. T1.1 品牌替换（品牌名 = 白泽）

### 2.1 应用标识（`src-tauri/tauri.conf.json` 等）
| 文件 | 改动 |
|---|---|
| `src-tauri/tauri.conf.json` | `productName`: `Clash Verge` → `白泽`；`identifier` → `com.baize.client`；`bundle.publisher`/`longDescription`/`shortDescription` → `白泽`（产物文件名随 productName 自动带品牌） |
| `src-tauri/tauri.{macos,windows,linux}.conf.json` | `identifier` → `com.baize.client`；macos 的 `productName` → `白泽` |
| `package.json` | `name`: `clash-verge` → `baize-client`（version 保持 2.5.9） |

### 2.2 图标（`src-tauri/icons/`）
- 用 PIL 生成 512x512 新图标：深色圆角底 + 白色「白」字 + 蓝紫渐变光斑（品牌色 `#5b8cff → #9b6bff`），写入 `icons/icon.png`。
- 跑 `pnpm tauri icon` 生成全套：`icon.ico` / `icon.icns` / 各尺寸 PNG（含 Windows Store 系列）。托盘单色图标（`tray-icon*.ico`）未动。
- 注：`tauri icon` 附带的 `android/`、`ios/`、`64x64.png` 已删除（本项目仅桌面端）。

### 2.3 主题色（`src/pages/_theme.tsx`）
- `primary_color` / `info_color`：`#007AFF`（浅色）→ `#5b8cff`；`#0A84FF`（深色）→ `#5b8cff`。

### 2.4 用户可见文案（`Clash Verge Rev` / `Clash Verge` → `白泽`）
| 文件 | 改动 |
|---|---|
| `src/index.html` | `<title>` → `白泽` |
| `src-tauri/src/lib.rs` | 主窗口 `set_title("Clash Verge")` → `"白泽"` |
| `src-tauri/src/utils/startup.rs` | 启动失败窗口标题 → `"白泽 startup failed"` |
| `src-tauri/src/core/tray/mod.rs` | 托盘 tooltip 前缀 → `白泽 {version}` |
| `src/locales/zh/{layout,settings}.json`、`src/locales/en/{layout,settings}.json` | 「Clash Verge（Rev）系统服务」等用户可见文案 → 「白泽…」（其他语种暂未动） |
| `README.md` | 标题改为「白泽」，保留指向 Clash Verge Rev 上游的 fork 归因链接 |

### 2.5 有意保留的上游引用（合规 / 功能需要，不动）
- `LICENSE`（GPL-3.0-only）全文保留；README / 代码注释中的上游归因保留。
- `src/services/api.ts` 的 UA fallback 字符串 `'clash-verge-rev'`（非用户可见）。
- 设置页/更新检查中的上游 GitHub / 文档 URL（归因与文档需要）。
- Rust 侧服务名与路径标识（`clash_verge_service_ipc`、`SERVICE_SLUG`、`~/.config/clash-verge-rev` 等）：功能性标识，改动风险高，暂不动。
- `deep-link` schemes（`clash`, `clash-verge`）：系统 URL Scheme，暂不动。
- updater `endpoints` 仍指向上游 release：⚠️ M3（T3.4）需自建更新服务器并替换，否则「检查更新」会拉回上游版本。

## 3. T1.2 订阅 URL 规范化

- 新增 `normalizeSubUrl(url)`（`src/utils/network.ts`）：URL 无 `flag` 参数时自动追加 `?flag=clash`（或 `&flag=clash`）；已有 `flag` / 非 http(s) / 非法 URL 时原样返回。
  - 背景（M0 实测）：XBoard 订阅接口默认返回 base64 节点串，必须带 `flag=clash` 才返回 mihomo 可消费的 Clash YAML。
- 接入点：`src/pages/profiles.tsx` 的 `onImport` —— 校验通过后即规范化，两次 `importProfile` 调用（首次 + 降级重试）均使用规范化后的 URL；入库的订阅 URL 自带 `flag=clash`，后续「更新订阅」自动沿用，无需重复处理。
- 验证（mock，均在 `/tmp`，未进仓库）：`normalizeSubUrl` 单测 6/6 通过；本地 HTTP mock 订阅（仿 M0 结构：dns/proxies/proxy-groups/rules）经仓库自带 mihomo sidecar `mihomo -t -f` 校验通过。

## 4. 回归结果（T1.1 / T1.2 后）

- `pnpm web:build`（tsc --noEmit + vite build）：通过。
- `cargo check`（src-tauri，含 lib.rs / tray / startup.rs 改动）：通过，0 error。

## 5.5 M2 补充（分支 `baize/m2`）

### 审计结论总览（M2 核心是审计上游是否适配 XBoard，有缺口才补）
| 任务 | 结论 |
|---|---|
| T2.1 流量/到期展示 | 上游已完整实现：Rust（`prfitem.rs`）解析 `subscription-userinfo` → `PrfExtra{upload,download,total,expire}`，前端（`profile-item.tsx`）展示「已用 / 总量」+ 进度条 + 到期日，缺头时静默不展示。补 1 个小缺口：到期日旁追加「剩余 X 天」（PRD FR-1.3 要求，上游只有日期） |
| T2.2 订阅自动更新 | 上游调度机制完整：`timer.rs` 按 `profile-update-interval` 头（XBoard 返回 24 → 1440 分钟）定时更新，UI 可配间隔、可开关（`allow_auto_update` 默认开），失败有三段重试（直连→Clash 代理→系统代理）。补 1 个缺口：定时触发失败原本只写日志，现改为同时发用户通知（手动触发本来就有通知） |
| T2.3 多订阅管理 | 上游齐备：新增（`importProfile`）/删除（`deleteProfile`）/改名（profile-viewer 表单）/切换启用（`patchProfiles({current})`）/排序（`reorder_profile`）。无缺口，未改动 |
| T2.4 节点分组与测速 | 上游齐备：按订阅 `proxy-groups` 分组展示、组内「全部测速」+ 单节点点击测速、url-test 自动选择组由 mihomo 原生支持、测速异步不卡 UI、超时节点有标记（失败返回 10000ms 哨兵值）。无缺口，未改动 |

### M2 补丁清单（共 2 处）
1. `src/components/profile/profile-item.tsx`：`parseExpire` 新增可选 `t` 参数，到期日后追加 `· 剩余 X 天` / `· 已过期`；`expire=0`/缺失时仍返回 `-`（原逻辑不变）；本地文件订阅的「更新时间」展示分支未动。
2. `src-tauri/src/core/timer.rs`：定时更新任务 `async_task` 的 `Err` 分支追加 `handle::Handle::notice(NoticeStatus::UpdateFailed, mask_err(...))`；错误信息经 `mask_err` 脱敏后再通知，避免订阅 URL 中的 token 出现在通知里。前端 `update_failed` 的 handler 本来就是 `showNotice.error`（错误 toast），wire contract 无需改动。
3. i18n：`src/locales/zh|en/shared.json` 新增 `shared.labels.daysLeft`（`剩余 {days} 天` / `{days} days left`）与 `shared.labels.expired`（`已过期` / `Expired`）；`src/types/generated/i18n-keys.ts` 与 `i18n-resources.ts` 经 `node scripts/generate-i18n-keys.mjs` 重新生成（其他语种缺 key 时回退英文，不影响）。

### M2 验证记录
- T2.1：Rust `parse_str` 算法复刻断言（XBoard 真实头 `upload=0; download=0; total=1073741824000; expire=1807717799`）全过；缺失/非法值 → `None` → 前端兜底。前端函数复刻验证：`parseTraffic(0)→"0.00 B"`、`parseTraffic(1073741824000)→"1000 GB"`、`parseExpire(1807717799)→"2027-04-14"`、`parseExpire(0/undefined)→"-"`。
- T2.2：代码审计确认三类失败各有明确错误信息（网络错误→`failed to fetch remote profile`、HTTP 非 200→带状态码、非法内容→`invalid yaml` / 缺 `proxies` 提示）；`cargo check` 通过，通知调用与 `feat/profile.rs` 现有模式一致。
- 回归：`tsc --noEmit` ✅、`vite build` ✅、`cargo check` ✅（0 error，0 warning）。
- mock 与验证脚本均在 `/tmp/m2verify/`，未进仓库；仓库内无真实订阅地址/节点凭证。

### rebase 注意事项（M2 追加）
- `profile-item.tsx` 的 `parseExpire` 改动小而集中；上游若重构该组件，保留「剩余天数」逻辑，i18n key 若丢失需重加。
- `timer.rs` 的 notice 追加：上游若改动定时任务错误处理，保留「定时失败必通知用户」的行为（这是 PRD T2.2 的明确要求）。
- `src/types/generated/` 为生成文件，rebase 后如有冲突直接重跑 `node scripts/generate-i18n-keys.mjs` 覆盖。

## 5. 合上游更新的操作建议

1. `git fetch upstream` 后在本分支执行 `git rebase upstream/dev`（或对应目标分支）。
2. 预期冲突点（按本文件第 2 节清单逐项检查）：
   - `tauri.conf.json` / 各平台 conf：上游若改动 bundle / updater / identifier 相关段，保留我方品牌字段，取上游其余新增。
   - `src/pages/_theme.tsx`：主题结构变化时，把我方 `#5b8cff` 色值搬到新结构。
   - `src/locales/zh|en/*.json`：上游新增文案直接取；若上游改了我们动过的「系统服务」文案，rebase 后重新做 白泽 替换。
   - `src-tauri/src/lib.rs`（set_title）、`tray/mod.rs`（tooltip）：小而集中，rebase 后复查一次即可。
   - 图标：上游若更新图标，我方用新 icon.png 重新跑 `pnpm tauri icon` 覆盖。
3. `src/utils/network.ts` 的 `normalizeSubUrl` 与 `profiles.tsx` 接入点是纯新增逻辑，上游一般无冲突；若上游重构了导入流程，把调用点搬到新流程即可。
4. rebase 完成后必跑：`pnpm web:build` + `cargo check`；发版前再跑完整 `tauri build`（M4）。
5. 不要把 `baize/*` 分支 push 到上游仓库；rebase 涉及历史改写，仅在私有远端操作。

## 5.6 M3 补充（分支 `baize/m3`，由 `baize/m2` 切出）

### 审计结论总览（审计优先，有缺口再补）

| 任务 | 结论 |
|---|---|
| T3.1 TUN 模式 | 上游齐备：开关/服务安装引导（wintun/提权）/不可用自动关闭/tooltip 已提示"TUN 接管全部流量，无须开系统代理"。**补 1 处**：开 TUN 且系统代理开着时弹 info 提示（仅提示，不断言互斥，技术上两者可共存） |
| T3.2 规则页 | 上游规则页齐备（完整规则列表+搜索+规则集合刷新）；Merge/Script/规则编辑器提供自定义入口。**内置默认规则集**：利用上游"默认 Script 槽位"机制（无显式 script 的订阅自动套用 uid=`Script` 的默认脚本，见 `enhance/mod.rs:185`），把 `ITEM_SCRIPT` 模板从空透传改为前置 7 条 DIRECT 规则（私网 CIDR×5 + GEOIP,CN + GEOSITE,CN）。只用 DIRECT 目标、不引用任何 proxy-group 名，故与任何订阅的分组名都兼容；prepend 而非替换，订阅自带规则与 MATCH 兜底不受影响。另给规则页 header 加"共 N 条规则"摘要（PRD FR-5.2） |
| T3.3 托盘与系统集成 | 上游齐备：托盘图标按状态切换（Tun/SysProxy/Common）、动态菜单（模式/代理/TUN/分组）、开机自启+静默启动、白泽 tooltip（M1）。**无缺口，未改动** |
| T3.4 自动更新 | **改动**：`tauri.conf.json` 的 updater endpoints 从上游 3 个地址改为占位 `https://update.baize.local/update.json`（M1 遗留问题关闭）。自建更新服务器模板（含 tauri v2 格式 `update.json` + 部署/签名流程说明）在 `/tmp/baize-update-server/`，另存一份于 `~/workspace/your_files/机场客户端/更新服务器模板/`。注意：发版前必须跑 `tauri signer generate` 生成自己的密钥对并替换 `pubkey`（当前仍是上游公钥），否则签名校验失败 |
| T3.5 诊断导出 | 上游仅有"复制系统信息到剪贴板"（`tauri_plugin_clash_verge_sysinfo`），不满足 PRD FR-7.2。**新增**：日志页"导出诊断包"按钮 → `src/services/diagnostic.ts`，导出 JSON 含客户端版本/内核版本/订阅列表（仅名称+更新时间，无 URL）/脱敏运行时配置/近 200 行日志；`src/utils/mask-secrets.ts` 做脱敏（token/uuid/password/ss/vless 链接），单测 10/10 通过 |

### M3 补丁清单

1. `src/components/shared/proxy-control-switches.tsx`：`handleTunToggle` 开 TUN 成功后，若系统代理开着则 `showNotice.info('settings.feedback.hints.tunWithSystemProxy')`。
2. `src/locales/zh|en/settings.json`：新增 `feedback.hints.tunWithSystemProxy`。
3. `src-tauri/src/utils/tmpl.rs`：`ITEM_SCRIPT` 改为白泽默认规则脚本（前置 7 条 DIRECT 规则）。注意：改动后默认脚本不再命中 `script.rs:24` 的空透传 fast-path，每次配置生成会走 Boa JS 引擎（上游用户脚本的标准路径，有超时保护）。
4. `src/pages/rules.tsx`：header 加规则数摘要（`rules.page.summary`），补 `Typography` import。
5. `src/locales/zh|en/rules.json`：新增 `page.summary`。
6. `src-tauri/tauri.conf.json`：updater endpoints → 占位地址。
7. 新增 `src/utils/mask-secrets.ts`、`src/services/diagnostic.ts`；`src/pages/logs.tsx` 加导出按钮；i18n 新增 `logs.actions.exportDiagnostic`、`logs.feedback.diagnostic.*`。
8. `src/types/generated/` 重跑 `node scripts/generate-i18n-keys.mjs`（951 keys）。

### M3 验证记录

- 默认脚本逻辑 node 单测 5/5；脚本变换后的 mock 配置经仓库 mihomo sidecar `mihomo -t` 校验通过（含 GEOSITE,CN 加载 111595 条记录）。
- `maskSecrets` node 单测 10/10（含 token/uuid/password/代理链接脱敏、正常文本不受影响、幂等）。
- mock 订阅/测试脚本在 `/tmp/m3-*`，未进仓库；仓库内无真实订阅/凭证。
- 回归：`pnpm web:build` ✅（tsc+vite）、`cargo check` ✅（0 error）。

### rebase 注意事项（M3 追加）

- `tmpl.rs` 的 `ITEM_SCRIPT`：上游若改动默认脚本模板，rebase 后把白泽规则脚本重新接上；注意 `script.rs:24` 的 fast-path 比对的是模板常量，改模板即改行为。
- `tauri.conf.json` 的 updater endpoints：发版前必须换成真实地址 + 自己的 pubkey（见更新服务器模板 DEPLOY.md）。
- i18n 生成文件冲突时重跑 `generate-i18n-keys.mjs` 覆盖。

## 6. v1.1.0 服务改名隔离（与上游共存）

- 服务改走自有 fork `heibailouzhu/clash-verge-service-ipc` v2.9.0（lib 名仍
  `clash_verge_service_ipc`）：服务身份 slug=`baizewing-service`、Windows 服务名
  `baizewing_service`、macOS service id `com.baize.client.service`，二进制
  `baizewing-service[-install|-uninstall]`，Release 资产
  `baizewing-service-ipc-v2.9.0-<target>.(zip|tar.gz)`。
- 内核 sidecar 改名 `baizewing-mihomo[-alpha]`（externalBin、prebuild、NSIS、
  前后端核心名全链路）；旧配置 `clash_core: verge-mihomo[-alpha]` 启动时迁移
  为新名（保留 alpha 选择）。
- 默认混合端口 7897→7898（避开上游）；默认 socks 端口 7898→7900（避开新混合
  端口）；已存配置端口不强制改。
- NSIS 不再杀/删上游进程、服务与旧注册表/快捷方式，只管 `baizewing_service`
  与自家文件；macOS 不再把上游 `io.github.clashverge.helper` 当自家服务标记。
- prebuild 的 deps-mirror 回退对服务包已去掉（镜像里是旧共享身份包，回退会
  装回共享服务）；镜像刷新为 baizewing 包后再恢复。
- 共存守卫 `reserve_sidecar_coexisting` 保留作兜底（新身份下共享守卫已是
  自家的，fallback 锁 `baizewing.core-execution.lock` 无害）。
