import { getVersion } from '@tauri-apps/api/app'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { type DialogRef } from '@/components/base'
import { BzSetRow, BzSwitch } from '@/components/baize/ui'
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
      showNotice.info('先导入订阅后再设置自动更新')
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
        <h3>通用</h3>
        <BzSetRow
          title="开机自启动"
          desc="登录系统后自动启动并最小化到托盘"
        >
          <BzSwitch
            checked={verge?.enable_auto_launch ?? false}
            onChange={(v) => void patch({ enable_auto_launch: v })}
          />
        </BzSetRow>
        <BzSetRow title="静默启动" desc="启动时不显示主窗口">
          <BzSwitch
            checked={verge?.enable_silent_start ?? false}
            onChange={(v) => void patch({ enable_silent_start: v })}
          />
        </BzSetRow>
        <BzSetRow
          title="订阅自动更新"
          desc={
            current
              ? `当前订阅${current.option?.update_interval ? `每 ${Math.round(current.option.update_interval / 60)} 小时` : '按面板间隔'}自动更新`
              : '导入订阅后生效'
          }
        >
          <BzSwitch
            checked={autoUpdate}
            onChange={(v) => void toggleAutoUpdate(v)}
          />
        </BzSetRow>
        <BzSetRow title="主题">
          <select
            className="bz-input"
            value={verge?.theme_mode ?? 'dark'}
            onChange={(e) => void patch({ theme_mode: e.target.value })}
          >
            <option value="dark">深色</option>
            <option value="light">浅色</option>
            <option value="system">跟随系统</option>
          </select>
        </BzSetRow>
        <BzSetRow title="语言">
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
        <h3>版本</h3>
        <BzSetRow
          title="客户端版本"
          desc={appVersion ? `白泽之翼 BaiZeWing v${appVersion}` : '白泽之翼 BaiZeWing'}
        >
          <button
            type="button"
            className="bz-btn ghost"
            onClick={() => void onCheckUpdate()}
          >
            检查更新
          </button>
        </BzSetRow>
        <BzSetRow
          title="内核版本"
          desc={`mihomo ${coreVersion || '-'}（随客户端打包）`}
        >
          <span />
        </BzSetRow>
      </div>
    </div>
  )
}

export default SettingPage
