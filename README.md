<h1 align="center">
  <img src="./src-tauri/icons/icon.png" alt="BaizeWing" width="128" />
  <br>
  白泽 BaizeWing
  <br>
</h1>

<h3 align="center">
  为 XBoard 面板定制的桌面客户端：粘贴订阅链接即可用，流量、到期、规则开箱即对。
</h3>

<p align="center">
  Windows x64 · macOS Apple Silicon / Intel · 基于 Tauri v2 + mihomo 内核
</p>

## 这是什么

BaizeWing（白泽）是给自建 XBoard 机场用的桌面客户端，自己和朋友用，不做商业化。
它 fork 自开源项目 [Clash Verge Rev](https://github.com/clash-verge-rev/clash-verge-rev)
（基线 v2.5.9），保留其成熟的代理/订阅/TUN 能力，只补 XBoard 场景真正缺的东西。
与上游的全部差异记录在 [BRAND-DIFF.md](./BRAND-DIFF.md)，产品与任务文档在
[project-docs/](./project-docs/)。

## 针对 XBoard 的改动

- **订阅链接直接粘贴**：导入时自动给 XBoard 订阅 URL 补 `flag=clash`，
  不用手动改链接就能拿到 Clash YAML（不补的话 XBoard 默认返回 base64 节点串）。
- **流量与到期一眼看清**：解析 `Subscription-Userinfo` 头，展示已用/总量、
  到期日和「剩余 X 天 / 已过期」。
- **订阅自动更新失败会通知**：按面板下发的更新间隔定时更新，失败弹通知
  （错误信息脱敏，不暴露订阅 token），不再只写日志。
- **默认国内直连规则**：内置 Script 槽位前置私网 CIDR + GEOIP/GEOSITE CN
  直连规则，兼容任何订阅，不用自己写规则。
- **TUN + 系统代理同开提示**：两者同开时给出明确提示，避免流量绕圈。
- **一键导出脱敏诊断包**：日志页导出诊断信息，token/uuid/password/代理链接
  自动打码，方便发给人排查问题。
- **白泽品牌**：应用名、图标、主题色（`#5b8cff`）、托盘与窗口文案全套替换，
  identifier 为 `com.baize.client`，与上游可并存安装。

## 下载

安装包由 GitHub Actions 自动构建（Windows nsis / macOS dmg，双架构）：

- 到 [Actions](https://github.com/heibailouzhu/BaizeWing/actions) 最新一次
  **Build BaizeWing** 运行页底部的 Artifacts 下载对应平台包；
- 或推 `v*` tag 触发新一轮构建。

包为未签名构建：macOS 首次打开请右键应用 → 打开（或
`xattr -cr /Applications/白泽.app`）；Windows SmartScreen 点
「更多信息 → 仍要运行」。

## 使用

1. 安装后打开「订阅」页，粘贴 XBoard 面板给的订阅链接导入；
2. 选节点（可一键测速），打开系统代理或 TUN 模式；
3. 流量与到期时间在订阅卡片上直接看。

## 开发

```bash
pnpm i
pnpm run prebuild        # 下载 mihomo 内核 sidecar
pnpm dev                 # 开发模式
pnpm build               # 本地打包
```

CI 流水线见 [.github/workflows/build.yml](./.github/workflows/build.yml)：
手动触发或推 `v*` tag，构建 Windows x64 / macOS arm64 / macOS x64 三个包。

## 说明

- 自动更新端点目前是占位地址（`update.baize.local`），自建更新服务器模板见
  [project-docs/更新服务器模板/](./project-docs/更新服务器模板/)；
  发版前需换成真实地址并生成自己的签名密钥。
- 本项目基于 GPL-3.0-only 许可，见 [LICENSE](./LICENSE)；
  上游归因保留，感谢 Clash Verge Rev 与 mihomo 社区。
