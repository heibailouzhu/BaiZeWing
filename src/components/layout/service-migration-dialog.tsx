import { Alert } from '@mui/material'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { BaseDialog } from '@/components/base'
import {
  continueWithSidecar,
  installService,
  reinstallService,
  repairService,
  restartCore,
  type ServiceInstallOutcome,
} from '@/services/cmds'
import { mutate } from '@/services/mutate'
import { showNotice } from '@/services/notice-service'
import { useAppReads, useRunState } from '@/store/app-store-context'

/** The shared service refuses Sidecar while another client (Clash Verge) holds its core session. */
export const isActiveServiceSessionError = (error: unknown): boolean =>
  String(
    error instanceof Error ? error.message : (error ?? ''),
  ).includes('active or recovering core session')

export const ServiceMigrationDialog = () => {
  const { t } = useTranslation()
  const [loading, setLoading] = useState(false)
  const [stateRefreshFailed, setStateRefreshFailed] = useState(false)
  const [workflowIncomplete, setWorkflowIncomplete] = useState(false)
  const [autoExhausted, setAutoExhausted] = useState(false)
  const [upstreamBlocked, setUpstreamBlocked] = useState(false)
  const { readRunState } = useAppReads()
  const runState = useRunState()
  // Whether the service needs a decision is derived once, in Rust, and travels with the
  // snapshot; a failed refresh is treated as needing one, since we cannot tell otherwise.
  const needsDecision =
    stateRefreshFailed || Boolean(runState?.serviceNeedsAttention)
  // Treat refresh failures as unreachable; an absent Service still needs install after a failed Sidecar attempt.
  const remedy: 'install' | 'repair' | 'reinstall' =
    runState?.pendingAction === 'install'
      ? 'install'
      : stateRefreshFailed || runState?.service === 'unavailable'
        ? 'repair'
        : runState?.service === 'notInstalled'
          ? 'install'
          : 'reinstall'
  const open = loading || workflowIncomplete || needsDecision
  const checking =
    loading ||
    !runState ||
    runState.opInFlight ||
    runState.service === 'unknown'
  const showCheckingMessage = checking || !needsDecision
  const canContinue = Boolean(
    runState &&
      !stateRefreshFailed &&
      (runState.pendingAction === 'install'
        ? runState.mode === 'NotRunning' || runState.mode === 'Sidecar'
        : !runState.pendingAction &&
          !runState.sidecarAllowed &&
          runState.mode === 'NotRunning' &&
          (runState.service === 'notInstalled' ||
            runState.service === 'versionMismatch' ||
            runState.service === 'unavailable')),
  )

  // 白泽之翼：启动时服务版本不符/未装不弹窗挡路，自动走 Sidecar；
  // 只有用户主动请求服务（pendingAction，如开 TUN）时才弹此对话框，
  // 避免误动用户已装的上游 Clash Verge 服务。
  const autoSidecar =
    needsDecision && canContinue && !runState?.pendingAction && !autoExhausted
  const autoRunningRef = useRef(false)

  // One store entry to refresh, so there is nothing left to keep coherent by hand.
  const refreshRunState = async () => {
    try {
      const data = await readRunState()
      setStateRefreshFailed(false)
      return data
    } catch (error) {
      setStateRefreshFailed(true)
      throw error
    }
  }

  const handleServiceAction = async () => {
    setLoading(true)
    setWorkflowIncomplete(true)
    let outcome: ServiceInstallOutcome | undefined
    try {
      if (remedy === 'install') {
        const result = await mutate(() => installService(), {
          id: 'install-service',
          errorNotice: false,
        })
        if (result.ok) outcome = result.value
      } else if (remedy === 'repair') {
        const result = await mutate(() => repairService(), {
          id: 'repair-service',
          errorNotice: false,
        })
        if (result.ok) outcome = result.value
      } else {
        const result = await mutate(() => reinstallService(), {
          id: 'reinstall-service',
          errorNotice: false,
        })
        if (result.ok) outcome = result.value
      }
    } catch (error) {
      showNotice.error(
        'layout.components.serviceMigration.errors.actionFailed',
        error,
      )
    }

    let initialRefreshSucceeded = false
    try {
      await refreshRunState()
      initialRefreshSucceeded = true
    } catch (error) {
      showNotice.error(
        'layout.components.serviceMigration.errors.stateRefreshFailed',
        error,
      )
    }
    if (!outcome || !initialRefreshSucceeded) {
      setLoading(false)
      return
    }
    if (outcome.status === 'sidecar') {
      setWorkflowIncomplete(false)
      setLoading(false)
      showNotice.warning(
        'settings.feedback.notifications.clashService.permissionFallback',
        { reason: outcome.reason },
        0,
      )
      return
    }

    let restartSucceeded = false
    try {
      const result = await mutate(() => restartCore(), {
        id: 'restart-core',
        errorNotice: false,
      })
      restartSucceeded = result.ok
    } catch (error) {
      showNotice.error(
        'layout.components.serviceMigration.errors.restartFailed',
        error,
      )
    }

    let finalRefreshSucceeded = false
    try {
      await refreshRunState()
      finalRefreshSucceeded = true
    } catch (error) {
      showNotice.error(
        'layout.components.serviceMigration.errors.stateRefreshFailed',
        error,
      )
    }
    if (restartSucceeded && finalRefreshSucceeded) {
      setWorkflowIncomplete(false)
      showNotice.success('layout.components.serviceMigration.success')
    }
    setLoading(false)
  }

  const handleContinue = async (
    quiet = false,
  ): Promise<'ok' | 'blocked' | 'failed'> => {
    setLoading(true)
    setWorkflowIncomplete(true)
    let startupError: unknown
    try {
      await mutate(() => continueWithSidecar(), {
        id: 'continue-with-sidecar',
        errorNotice: false,
      })
    } catch (error) {
      startupError = error
    }

    let installRefreshSucceeded = false
    let refreshedMode: string | undefined
    try {
      refreshedMode = (await refreshRunState())?.mode
      installRefreshSucceeded = true
    } catch (error) {
      if (!quiet) {
        showNotice.error(
          'layout.components.serviceMigration.errors.stateRefreshFailed',
          error,
        )
      }
    }
    // The backend may have started Sidecar itself; that is success, not failure.
    const running =
      refreshedMode !== undefined && refreshedMode !== 'NotRunning'
    const blocked =
      Boolean(startupError) &&
      !running &&
      isActiveServiceSessionError(startupError)
    if (blocked) {
      // Another client holds the session: no reinstall dialog, no red error.
      // The top-bar Start core button is the recovery path once it quits.
      setUpstreamBlocked(true)
      setWorkflowIncomplete(false)
      if (!quiet) showNotice.warning('layout.baize.upstreamRunning')
    } else if (startupError && !running) {
      if (!quiet) {
        showNotice.error(
          'layout.components.serviceMigration.errors.sidecarFailed',
          startupError,
        )
      }
    } else if (installRefreshSucceeded) {
      setWorkflowIncomplete(false)
    }
    setLoading(false)
    if (!startupError || running) return 'ok'
    return blocked ? 'blocked' : 'failed'
  }

  const handleContinueRef = useRef(handleContinue)
  handleContinueRef.current = handleContinue

  // 后端启动时已自动走 Sidecar 兜底（macOS），前端先等它完成，避免两条
  // 自动路径同时调 continue_with_sidecar 互相撞守卫。等不到再退避重试至多
  // 5 次，耗尽后恢复弹窗让用户手动选；被上游会话占用则只提示、不弹窗。
  useEffect(() => {
    if (!autoSidecar || autoRunningRef.current) return
    autoRunningRef.current = true
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let wake: (() => void) | undefined
    const sleep = (ms: number) =>
      new Promise<void>((resolve) => {
        wake = resolve
        timer = setTimeout(resolve, ms)
      })
    void (async () => {
      try {
        await sleep(8000)
        for (let attempt = 1; attempt <= 5; attempt++) {
          if (cancelled) return
          const result = await handleContinueRef.current(true)
          if (cancelled) return
          if (result === 'ok') {
            showNotice.info('layout.baize.autoSidecar')
            return
          }
          if (result === 'blocked') {
            showNotice.warning('layout.baize.upstreamRunning')
            return
          }
          if (attempt < 5) await sleep(1000 * 2 ** (attempt - 1))
        }
        if (!cancelled) {
          setAutoExhausted(true)
          setWorkflowIncomplete(false)
        }
      } finally {
        autoRunningRef.current = false
      }
    })()
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
      wake?.()
    }
  }, [autoSidecar])

  return (
    <BaseDialog
      open={open && !autoSidecar && !upstreamBlocked}
      title={t('layout.components.serviceMigration.title')}
      okBtn={t(
        remedy === 'install'
          ? 'settings.sections.proxyControl.actions.installService'
          : remedy === 'repair'
            ? 'layout.components.serviceMigration.repair'
            : 'layout.components.serviceMigration.reinstall',
      )}
      cancelBtn={t('layout.components.serviceMigration.continueSidecar')}
      disableOk={checking}
      disableCancel={checking || !canContinue}
      loading={loading}
      onOk={() => void handleServiceAction()}
      onCancel={() => void handleContinue()}
    >
      <Alert severity="warning">
        {t(
          showCheckingMessage
            ? 'layout.components.serviceMigration.checkingMessage'
            : remedy === 'reinstall'
              ? 'layout.components.serviceMigration.message'
              : 'layout.components.serviceMigration.unavailableMessage',
        )}
      </Alert>
    </BaseDialog>
  )
}
