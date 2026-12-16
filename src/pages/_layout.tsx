import { ThemeProvider } from '@mui/material'
import dayjs from 'dayjs'
import relativeTime from 'dayjs/plugin/relativeTime'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, useNavigate } from 'react-router'

import { BaseErrorBoundary } from '@/components/base'
import { LayoutSidebar } from '@/components/layout/layout-sidebar'
import { NoticeManager } from '@/components/layout/notice-manager'
import {
  isActiveServiceSessionError,
  ServiceMigrationDialog,
} from '@/components/layout/service-migration-dialog'
import { SysproxyPrivilegeDialog } from '@/components/layout/sysproxy-privilege-dialog'
import {
  WindowControls,
  WindowResizeHandles,
} from '@/components/layout/window-controller'
import { useI18n } from '@/hooks/use-i18n'
import { useProxyControls } from '@/hooks/use-proxy-controls'
import { useTrafficData } from '@/hooks/use-traffic-data'
import { useVerge } from '@/hooks/use-verge'
import { useVisibility } from '@/hooks/use-visibility'
import { useWindowDecorations } from '@/hooks/use-window'
import { useClashConfigData } from '@/providers/app-data-context'
import { useEventBus } from '@/services/bus'
import { continueWithSidecar, restartCore } from '@/services/cmds'
import { mutate } from '@/services/mutate'
import { handleNoticeMessage } from '@/services/notice-handlers'
import { showNotice } from '@/services/notice-service'
import { useThemeMode } from '@/services/states'
import parseTraffic from '@/utils/parse-traffic'

import {
  useCustomTheme,
  useLoadingOverlay,
  usePendingFailures,
} from './_layout/hooks'

import 'dayjs/locale/ru'
import 'dayjs/locale/zh-cn'

dayjs.extend(relativeTime)

const MODE_LABEL: Record<string, string> = {
  rule: 'layout.baize.modes.rule',
  global: 'layout.baize.modes.global',
  direct: 'layout.baize.modes.direct',
}

/** 原型顶栏：状态点 + 运行状态/模式 + 实时上下行速率 */
const TopBar = () => {
  const { t } = useTranslation()
  const [starting, setStarting] = useState(false)
  const { clashConfig } = useClashConfigData()
  const { runningMode, systemProxyOn, tunOn } = useProxyControls()
  const pageVisible = useVisibility()
  const {
    response: { data: traffic },
  } = useTrafficData({ enabled: pageVisible })

  const running = runningMode !== 'NotRunning'
  const active = running && (systemProxyOn || tunOn)
  const modeLabel = t(
    MODE_LABEL[clashConfig?.mode?.toLowerCase() ?? ''] ??
      'layout.baize.modes.rule',
  )
  const statusText = !running
    ? t('layout.baize.topbar.stopped')
    : active
      ? t('layout.baize.topbar.running', { mode: modeLabel })
      : t('layout.baize.topbar.notTakingOver', { mode: modeLabel })

  // 自救入口：内核停着时一键拉起。服务不可用时先走 Sidecar 续行，
  // 服务正常时直接重启内核。
  const onStartCore = async () => {
    if (starting) return
    setStarting(true)
    try {
      try {
        await mutate(() => continueWithSidecar(), {
          id: 'continue-with-sidecar',
          errorNotice: false,
        })
      } catch (sidecarError) {
        // Clash Verge holds the service core session; restarting would hit
        // the same wall. Tell the user the one step that unblocks it.
        if (isActiveServiceSessionError(sidecarError)) {
          showNotice.warning('layout.baize.upstreamRunning')
          return
        }
        await mutate(() => restartCore(), {
          id: 'restart-core',
          errorNotice: false,
        })
      }
    } catch (error) {
      if (isActiveServiceSessionError(error)) {
        showNotice.warning('layout.baize.upstreamRunning')
      } else {
        showNotice.error('layout.baize.topbar.startCoreFailed', error)
      }
    } finally {
      setStarting(false)
    }
  }

  const [up, upUnit] = parseTraffic(traffic?.up || 0)
  const [down, downUnit] = parseTraffic(traffic?.down || 0)

  return (
    <div className="bz-topbar" data-tauri-drag-region="true">
      <div
        className={`bz-dot${active ? '' : running ? ' warn' : ' off'}`}
      />
      <div className="bz-st">{statusText}</div>
      {!running && (
        <button
          type="button"
          className="bz-btn small"
          disabled={starting}
          onClick={() => void onStartCore()}
        >
          {starting
            ? t('layout.baize.topbar.startingCore')
            : t('layout.baize.topbar.startCore')}
        </button>
      )}
      <div className="bz-traffic">
        <span>
          ↑ <b>{up}</b> {upUnit}/s
        </span>
        <span>
          ↓ <b>{down}</b> {downUnit}/s
        </span>
      </div>
    </div>
  )
}

const Layout = () => {
  const mode = useThemeMode()
  const { t } = useTranslation()
  const { theme } = useCustomTheme()
  const { verge } = useVerge()
  const { language } = verge ?? {}
  const { switchLanguage } = useI18n()
  const navigate = useNavigate()
  const themeReady = useMemo(() => Boolean(theme), [theme])
  const windowControlsRef = useRef<any>(null)
  const { decorated } = useWindowDecorations()

  useLoadingOverlay(themeReady)

  const handleNotice = useCallback(
    (payload: [string, string]) => {
      const [status, msg] = payload
      try {
        handleNoticeMessage(status, msg, t, navigate)
      } catch (error) {
        console.error('[通知处理] 失败:', error)
      }
    },
    [t, navigate],
  )

  useEventBus(handleNotice)
  usePendingFailures()

  useEffect(() => {
    if (language) {
      dayjs.locale(language === 'zh' ? 'zh-cn' : language)
      switchLanguage(language)
    }
  }, [language, switchLanguage])

  useEffect(() => {
    document.documentElement.setAttribute(
      'data-bz-theme',
      mode === 'light' ? 'light' : 'dark',
    )
  }, [mode])

  if (!themeReady) {
    return (
      <div
        style={{
          width: '100vw',
          height: '100vh',
          background: mode === 'light' ? '#eef1f8' : '#0f1420',
        }}
      />
    )
  }

  return (
    <ThemeProvider theme={theme}>
      <NoticeManager position={verge?.notice_position} />
      <ServiceMigrationDialog />
      <SysproxyPrivilegeDialog />
      <div
        className="bz-window"
        data-bz-theme={mode === 'light' ? 'light' : 'dark'}
        onContextMenu={(e) => {
          const target = e.target as HTMLElement
          if (
            !['input', 'textarea'].includes(target.tagName.toLowerCase()) &&
            !target.isContentEditable
          ) {
            // 保留文本区右键，其余区域不弹 WebView 菜单（与上游 Windows 行为一致，扩到全平台）
            if (target.closest('.bz-logbox')) return
            e.preventDefault()
          }
        }}
      >
        {decorated === false && <WindowResizeHandles />}
        <LayoutSidebar />
        <div className="bz-main">
          {decorated === false ? (
            <div
              className="the_titlebar"
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                padding: '6px 10px 0',
              }}
            >
              <div
                className="the_titlebar-drag-region"
                data-tauri-drag-region="true"
                style={{ flex: 1 }}
              />
              <WindowControls ref={windowControlsRef} />
            </div>
          ) : null}
          <TopBar />
          <div className="bz-content">
            <BaseErrorBoundary>
              <Outlet />
            </BaseErrorBoundary>
          </div>
        </div>
      </div>
    </ThemeProvider>
  )
}

export default Layout
