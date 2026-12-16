import { useSystemProxyState } from '@/hooks/use-system-proxy-state'
import { useSystemState } from '@/hooks/use-system-state'
import { useVerge } from '@/hooks/use-verge'
import { showNotice } from '@/services/notice-service'
import { requestService } from '@/services/service-request'

/**
 * 系统代理 / TUN 开关逻辑，与原 ProxyControlSwitches 一致：
 * - 系统代理开启需内核运行；关闭随时可用。
 * - TUN 需要系统服务时走 requestService（用户主动触发才弹窗），
 *   不在启动时打扰；TUN 与系统代理同开给提示（可共存）。
 */
export const useProxyControls = () => {
  const { verge, mutateVerge, patchVerge } = useVerge()
  const { indicator: systemProxyOn, toggleSystemProxy } =
    useSystemProxyState()
  const { runState, isTunModeAvailable, isLoading } = useSystemState()

  const tunOn = Boolean(verge?.enable_tun_mode && isTunModeAvailable)

  const toggleSystemProxyGuarded = async (value: boolean) => {
    if (value && !isLoading && runState.mode === 'NotRunning') {
      showNotice.error('settings.feedback.errors.sysproxy.coreNotReady')
      return
    }
    try {
      await toggleSystemProxy(value)
    } catch (err) {
      showNotice.error(err)
    }
  }

  const toggleTun = async (value: boolean) => {
    if (value && !isTunModeAvailable) {
      requestService({
        reason: 'tunNeedsService',
        restore: { enable_tun_mode: value },
      })
      return
    }
    try {
      mutateVerge({ ...verge, enable_tun_mode: value }, false)
      await patchVerge({ enable_tun_mode: value })
      if (value && systemProxyOn) {
        showNotice.info('settings.feedback.hints.tunWithSystemProxy')
      }
    } catch (err) {
      showNotice.error(err)
    }
  }

  return {
    systemProxyOn,
    tunOn,
    isTunModeAvailable,
    runningMode: runState.mode,
    toggleSystemProxy: toggleSystemProxyGuarded,
    toggleTun,
  }
}
