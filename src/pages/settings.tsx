import { getVersion } from '@tauri-apps/api/app'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { BzSetRow, BzSwitch } from '@/components/baize/ui'
import { type DialogRef } from '@/components/base'
import { UpdateViewer } from '@/components/setting/mods/update-viewer'
import { useClash } from '@/hooks/use-clash'
import { useProfiles } from '@/hooks/use-profiles'
import { updateLastCheckTime } from '@/hooks/use-update'
import { useVerge } from '@/hooks/use-verge'
import { showNotice } from '@/services/notice-service'
import { checkUpdateSafe as checkUpdate } from '@/services/update'

const SettingPage = () => {
  const { t } = useTranslation()
  const { verge, mutateVerge, patchVerge } = useVerge()
  const { current, patchCurrent } = useProfiles()
  const { version: coreVersion } = useClash()
  const [appVersion, setAppVersion] = useState('')
  const updateRef = useRef<DialogRef>(null)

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
        option: { ...current.option, allow_auto_update: value },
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
              ? current.option?.update_interval
                ? t('settings.baize.autoUpdateEvery', {
                    hours: Math.round(current.option.update_interval / 60),
                  })
                : t('settings.baize.autoUpdatePanel')
              : t('settings.baize.autoUpdateAfterImport')
          }
        >
          <BzSwitch
            checked={autoUpdate}
            onChange={(v) => void toggleAutoUpdate(v)}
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
