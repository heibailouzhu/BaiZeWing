# 白泽客户端自建更新服务器部署说明

客户端更新检查地址已改为占位地址（`src-tauri/tauri.conf.json` → `plugins.updater.endpoints`），
部署前请按以下步骤替换为真实地址并完成签名配置。

## 1. 生成签名密钥（只需做一次）

```bash
pnpm tauri signer generate -w ~/.tauri/baize.key
# 输出示例：
# Public key: dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6...
# 注意：妥善保管 ~/.tauri/baize.key 私钥文件，不要进仓库！
```

把输出的 Public key 填入 `src-tauri/tauri.conf.json` 的 `plugins.updater.pubkey`
（替换掉当前的上游公钥，否则签名校验永远失败）。

## 2. 打包（CI 或本地）

```bash
export TAURI_SIGNING_PRIVATE_KEY_PATH=~/.tauri/baize.key
# 如设了密码：export TAURI_SIGNING_PRIVATE_KEY_PASSWORD=xxx
pnpm tauri build
```

产物目录 `src-tauri/target/release/bundle/` 下会生成带签名的更新包：
- Windows: `nsis/` 下 `*.nsis.zip` + `*.nsis.zip.sig`
- macOS: `dmg/` 下 `*.app.tar.gz` + `*.app.tar.gz.sig`
- Linux: `appimage/` 下 `*.AppImage.tar.gz` + `*.AppImage.tar.gz.sig`

每个 `.sig` 文件内容即对应平台 `signature` 字段值。

## 3. 部署静态文件

任意静态文件托管即可（Nginx / OSS / Cloudflare R2 / GitHub Pages）：

```
update.example.com/
├── update.json            # 本目录模板，按实际版本/签名/URL 填写
└── releases/
    └── v1.0.1/
        ├── baize_1.0.1_x64-setup.nsis.zip
        ├── baize_1.0.1_aarch64.app.tar.gz
        └── ...
```

`update.json` 中 `platforms.<平台>.url` 填对应安装包的完整下载 URL，
`signature` 填同名 `.sig` 文件内容。

## 4. 客户端指向真实地址

修改 `src-tauri/tauri.conf.json`：

```json
"endpoints": ["https://update.example.com/update.json"]
```

重新打包发布。客户端默认每天检查一次（`use-update.ts` 中 `refetchInterval: 24h`），
也可在设置页手动点"检查更新"。

## 注意事项

- 私钥泄露 = 任何人可伪造更新包，务必离线保管，可考虑 CI Secret 注入。
- 每次发版只需更新 `update.json` 的 version/notes/platforms 段并上传新包。
- 当前占位地址 `https://update.baize.local/update.json` 不可达时，检查更新会静默失败，
  不影响客户端正常使用（`checkUpdateSafe` 已做异常兜底）。
