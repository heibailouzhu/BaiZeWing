import { getVersion } from '@tauri-apps/api/app'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { BzSetRow, BzSwitch } from '@/components/baize/ui'
import { type DialogRef } from '@/components/base'
import { UpdateViewer } from '@/components/setting/mods/update-viewer'
import { useClash } from '@/hooks/use-clash'
import { useDisplayedMixedPort } from '@/hooks/use-displayed-mixed-port'
import { useProfiles } from '@/hooks/use-profiles'
import { updateLastCheckTime } from '@/hooks/use-update'
import { useVerge } from '@/hooks/use-verge'
import { saveProxyPorts } from '@/services/cmds'
import { mutate } from '@/services/mutate'
import { showNotice } from '@/services/notice-service'
import { checkUpdateSafe as checkUpdate } from '@/services/update'

const SettingPage = () => {
  const { t } = useTranslation()
  const { verge, mutateVerge, patchVerge } = useVerge()
  const { current, patchCurrent } = useProfiles()
  const { clash, patchClash, version: coreVersion } = useClash()
  const displayedPort = useDisplayedMixedPort()
  const configuredPort = verge?.verge_mixed_port ?? displayedPort
  const [portInput, setPortInput] = useState<string | null>(null)
  const [savingPort, setSavingPort] = useState(false)
  const [appVersion, setAppVersion] = useState('')
  const updateRef = useRef<DialogRef>(null)

  const allowLan = clash?.['allow-lan'] ?? false
  const toggleAllowLan = async (value: boolean) => {
    try {
      await patchClash({ 'allow-lan': value })
      if (value) {
        showNotice.info('settings.baize.allowLanOn', { port: displayedPort })
      }
    } catch (err) {
      showNotice.error(err)
    }
  }

  const copyLocalAddress = async () => {
    try {
      await navigator.clipboard.writeText(`127.0.0.1:${displayedPort}`)
      showNotice.success('settings.baize.localPortCopied', {
        port: displayedPort,
      })
    } catch (err) {
      showNotice.error(err)
    }
  }

  const saveLocalPort = async () => {
    const port = Number(portInput ?? configuredPort)
    if (!Number.isInteger(port) || port < 1024 || port > 65535) {
      showNotice.error('settings.baize.localPortInvalid')
      return
    }
    if (port === configuredPort) return
    setSavingPort(true)
    try {
      const result = await mutate(
        () =>
          saveProxyPorts({
            mixedPort: port,
            socks: {
              enabled: verge?.verge_socks_enabled ?? false,
              port: verge?.verge_socks_port ?? 7900,
            },
            http: {
              enabled: verge?.verge_http_enabled ?? false,
              port: verge?.verge_port ?? 7901,
            },
            redir: {
              enabled: verge?.verge_redir_enabled ?? false,
              port: verge?.verge_redir_port ?? 7902,
            },
            tproxy: {
              enabled: verge?.verge_tproxy_enabled ?? false,
              port: verge?.verge_tproxy_port ?? 7903,
            },
          }),
        { id: 'save-proxy-ports', errorNotice: false },
      )
      if (!result.ok) return
      if (result.value.status === 'conflict') {
        showNotice.error('settings.baize.localPortConflict', {
          port: result.value.port,
        })
        return
      }
      showNotice.success('settings.baize.localPortSaved')
    } catch (err) {
      showNotice.error(err)
    } finally {
      setSavingPort(false)
    }
  }

  useEffect(() => {
    getVersion()
      .then(setAppVersion)
      .catch(() => {})
  }, [])

  const patch = async (value: Partial<IVergeConfig>) => {
    mutateVerge({ ...verge, ...value }, false)
    try {
      await patchVerge(value)
    } catch (err) {
      showNotice.error(err)
    }
  }

  const autoUpdate = current?.option?.allow_auto_update ?? true
  const toggleAutoUpdate = async (value: boolean) => {
    if (!current) {
      showNotice.info('settings.baize.autoUpdateNeedImport')
      return
    }
    try {
      await patchCurrent({
        option: {
          ...current.option,
          allow_auto_update: value,
          // Turning it on without an interval would schedule nothing.
          update_interval: current.option?.update_interval || 1440,
        },
      })
    } catch (err) {
      showNotice.error(err)
    }
  }

  const onCheckUpdate = async () => {
    try {
      const info = await checkUpdate()
      updateLastCheckTime()
      if (!info?.available) {
        showNotice.success(
          'settings.components.verge.advanced.notifications.latestVersion',
        )
      } else {
        updateRef.current?.open()
      }
    } catch (err) {
      showNotice.warning(err)
    }
  }

  return (
    <div className="bz-page">
      <UpdateViewer ref={updateRef} />
      <div className="bz-card">
        <h3>{t('settings.baize.general')}</h3>
        <BzSetRow
          title={t('settings.baize.autoLaunch')}
          desc={t('settings.baize.autoLaunchDesc')}
        >
          <BzSwitch
            checked={verge?.enable_auto_launch ?? false}
            onChange={(v) => void patch({ enable_auto_launch: v })}
          />
        </BzSetRow>
        <BzSetRow
          title={t('settings.baize.silentStart')}
          desc={t('settings.baize.silentStartDesc')}
        >
          <BzSwitch
            checked={verge?.enable_silent_start ?? false}
            onChange={(v) => void patch({ enable_silent_start: v })}
          />
        </BzSetRow>
        <BzSetRow
          title={t('settings.baize.autoUpdate')}
          desc={
            current
              ? t('settings.baize.autoUpdateEvery', {
                  hours: Math.max(
                    1,
                    Math.round((current.option?.update_interval ?? 1440) / 60),
                  ),
                })
              : t('settings.baize.autoUpdateAfterImport')
          }
        >
          <BzSwitch
            checked={autoUpdate}
            onChange={(v) => void toggleAutoUpdate(v)}
          />
        </BzSetRow>
        <BzSetRow
          title={t('settings.baize.localPort')}
          desc={
            displayedPort !== configuredPort
              ? t('settings.baize.localPortRunning', { port: displayedPort })
              : t('settings.baize.localPortDesc', { port: displayedPort })
          }
        >
          <div className="bz-row">
            <input
              className="bz-input"
              style={{ flex: '0 0 96px', width: 96 }}
              inputMode="numeric"
              value={portInput ?? String(configuredPort)}
              onChange={(e) =>
                setPortInput(e.target.value.replace(/\D/g, '').slice(0, 5))
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter') void saveLocalPort()
              }}
            />
            <button
              type="button"
              className="bz-btn ghost small"
              disabled={savingPort}
              onClick={() => void saveLocalPort()}
            >
              {t('settings.baize.localPortSave')}
            </button>
            <button
              type="button"
              className="bz-btn ghost small"
              onClick={() => void copyLocalAddress()}
            >
              {t('settings.baize.localPortCopy')}
            </button>
          </div>
        </BzSetRow>
        <BzSetRow
          title={t('settings.baize.allowLan')}
          desc={t('settings.baize.allowLanDesc', { port: displayedPort })}
        >
          <BzSwitch
            checked={allowLan}
            onChange={(v) => void toggleAllowLan(v)}
          />
        </BzSetRow>
        <BzSetRow title={t('settings.baize.theme')}>
          <select
            className="bz-input"
            value={verge?.theme_mode ?? 'dark'}
            onChange={(e) => void patch({ theme_mode: e.target.value })}
          >
            <option value="dark">{t('settings.baize.themeDark')}</option>
            <option value="light">{t('settings.baize.themeLight')}</option>
            <option value="system">{t('settings.baize.themeSystem')}</option>
          </select>
        </BzSetRow>
        <BzSetRow title={t('settings.baize.language')}>
          <select
            className="bz-input"
            value={verge?.language ?? 'zh'}
            onChange={(e) => void patch({ language: e.target.value })}
          >
            <option value="zh">简体中文</option>
            <option value="en">English</option>
          </select>
        </BzSetRow>
      </div>

      <div className="bz-card">
        <h3>{t('settings.baize.version')}</h3>
        <BzSetRow
          title={t('settings.baize.clientVersion')}
          desc={`${t('layout.baize.brand')} BaiZeWing${appVersion ? ` v${appVersion}` : ''}`}
        >
          <button
            type="button"
            className="bz-btn ghost"
            onClick={() => void onCheckUpdate()}
          >
            {t('settings.baize.checkUpdate')}
          </button>
        </BzSetRow>
        <BzSetRow
          title={t('settings.baize.coreVersion')}
          desc={t('settings.baize.coreVersionDesc', {
            version: coreVersion || '-',
          })}
        >
          <span />
        </BzSetRow>
      </div>
    </div>
  )
}

export default SettingPage
