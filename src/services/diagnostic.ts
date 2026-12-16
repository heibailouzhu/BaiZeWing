import { getVersion as getAppVersion } from '@tauri-apps/api/app'
import { save } from '@tauri-apps/plugin-dialog'
import { writeTextFile } from '@tauri-apps/plugin-fs'
import { getVersion as getCoreVersion } from 'tauri-plugin-mihomo-api'

import { maskSecrets } from '@/utils/mask-secrets'

import { getClashLogs, getProfiles, getRuntimeConfig } from './cmds'
import { showNotice } from './notice-service'

const MAX_LOG_LINES = 200

interface DiagnosticProfile {
  name?: string | null
  updated?: number | null
}

/** Build a sanitized diagnostic bundle. Never includes URLs, tokens or passwords. */
async function buildDiagnosticBundle() {
  const [appVersion, coreVersion, profiles, runtimeConfig, logs] =
    await Promise.all([
      getAppVersion().catch(() => '-'),
      getCoreVersion()
        .then((v) => (v?.meta ? `${v.version} Mihomo` : (v?.version ?? '-')))
        .catch(() => '-'),
      getProfiles()
        .then((p) =>
          (p.items ?? []).map(
            (item) =>
              ({
                name: item.name,
                updated: item.updated,
              }) as DiagnosticProfile,
          ),
        )
        .catch(() => [] as DiagnosticProfile[]),
      getRuntimeConfig()
        .then((c) => maskSecrets(JSON.stringify(c ?? {}, null, 2)))
        .catch(() => '{}'),
      getClashLogs()
        .then((items) =>
          items
            .slice(-MAX_LOG_LINES)
            .map((l) => `${l.time ?? ''} [${l.type}] ${l.payload}`),
        )
        .catch(() => [] as string[]),
    ])

  return {
    exportedAt: new Date().toISOString(),
    app: { name: '白泽之翼 BaiZeWing', version: appVersion },
    core: { version: coreVersion },
    platform: navigator.platform,
    profiles,
    // Runtime mihomo config with secrets redacted.
    config: runtimeConfig,
    logs,
  }
}

/** Prompt for a save location and write the diagnostic bundle as JSON. */
export async function exportDiagnostic(): Promise<void> {
  try {
    const bundle = await buildDiagnosticBundle()
    const filename = `baizewing-diagnostic-${new Date().toISOString().slice(0, 10)}.json`
    const savePath = await save({
      defaultPath: filename,
      filters: [{ name: 'JSON', extensions: ['json'] }],
    })
    if (!savePath || Array.isArray(savePath)) return
    await writeTextFile(savePath, maskSecrets(JSON.stringify(bundle, null, 2)))
    showNotice.success('logs.feedback.diagnostic.exported')
  } catch (err) {
    showNotice.error('logs.feedback.diagnostic.exportFailed', err)
  }
}
