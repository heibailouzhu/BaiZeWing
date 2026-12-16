import { ThemeProvider } from '@mui/material'
import dayjs from 'dayjs'
import relativeTime from 'dayjs/plugin/relativeTime'
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, useNavigate } from 'react-router'

import { BaseErrorBoundary } from '@/components/base'
import { LayoutSidebar } from '@/components/layout/layout-sidebar'
import { NoticeManager } from '@/components/layout/notice-manager'
import { ServiceMigrationDialog } from '@/components/layout/service-migration-dialog'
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
import { handleNoticeMessage } from '@/services/notice-handlers'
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
  rule: '规则模式',
  global: '全局模式',
  direct: '直连模式',
}

/** 原型顶栏：状态点 + 运行状态/模式 + 实时上下行速率 */
const TopBar = () => {
  const { clashConfig } = useClashConfigData()
  const { runningMode, systemProxyOn, tunOn } = useProxyControls()
  const pageVisible = useVisibility()
  const {
    response: { data: traffic },
  } = useTrafficData({ enabled: pageVisible })

  const running = runningMode !== 'NotRunning'
  const active = running && (systemProxyOn || tunOn)
  const modeLabel = MODE_LABEL[clashConfig?.mode?.toLowerCase() ?? ''] ?? ''
  const statusText = !running
    ? '已停止'
    : active
      ? `运行中 · ${modeLabel || '规则模式'}`
      : `未接管流量 · ${modeLabel || '规则模式'}`

  const [up, upUnit] = parseTraffic(traffic?.up || 0)
  const [down, downUnit] = parseTraffic(traffic?.down || 0)

  return (
    <div className="bz-topbar" data-tauri-drag-region="true">
      <div className={`bz-dot${active ? '' : ' off'}`} />
      <div className="bz-st">{statusText}</div>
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
