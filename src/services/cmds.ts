import { Channel } from '@tauri-apps/api/core'
import dayjs from 'dayjs'

import { showNotice } from '@/services/notice-service'
import { debugLog } from '@/utils/debug'

import { commands } from './bindings'
import type {
  DownloadEvent,
  JsonValue,
  ProxyPortSettings,
  ProxyViewV1_Serialize as ProxyViewV1,
  ProfileSelection,
  ProfilePatch,
  LegacySelectionDecision,
  SelectionIntent,
} from './bindings'

export type {
  RunningMode,
  RunStateView as RunState,
  FailedOperation,
  PendingFailure,
  SidecarFailureSnapshot,
  ServiceInstallOutcome,
  ProxyPortSettings,
  ListenerTransport,
} from './bindings'


export async function getProfiles(): Promise<IProfilesConfig> {
  return commands.getProfiles()
}

export async function enhanceProfiles() {
  return (await commands.enhanceProfiles()).status === 'valid'
}

export async function patchProfilesConfig(profiles: ProfileSelection) {
  return commands.patchProfilesConfig({ current: profiles.current })
}





export async function importProfile(url: string, option?: IProfileOption) {
  return commands.importProfile(url, option || { with_proxy: true })
}


export async function updateProfile(index: string, option?: IProfileOption) {
  return commands.updateProfile(index, option ?? null)
}

export async function deleteProfile(index: string) {
  return commands.deleteProfile(index)
}

export async function patchProfile(index: string, profile: ProfilePatch) {
  const {
    type,
    name,
    desc,
    file,
    url,
    selected,
    latency_test_urls,
    extra,
    updated,
    option,
  } = profile
  return commands.patchProfile(index, {
    type,
    name,
    desc,
    file,
    url,
    selected,
    latency_test_urls,
    extra,
    updated,
    option,
  })
}

export async function getClashInfo() {
  return commands.getClashInfo()
}

// Fallback mode read independent of strict mihomo `/configs` deserialization.
export async function getClashMode() {
  return commands.getClashMode()
}

export async function getRuntimeConfig() {
  return (await commands.getRuntimeConfig()) as IConfigData | null
}



export async function getRuntimeProxyChainConfig(proxyChainExitNode: string) {
  return commands.getRuntimeProxyChainConfig(proxyChainExitNode)
}

export async function updateProxyChainConfigInRuntime(
  proxyChainConfig: unknown,
) {
  const outcome = await commands.updateProxyChainConfigInRuntime(
    proxyChainConfig == null ? null : (proxyChainConfig as JsonValue),
  )
  if (outcome.status === 'invalid') throw new Error(outcome.message)
  if (outcome.status === 'skipped') {
    throw new Error(`Proxy chain validation skipped: ${outcome.reason}`)
  }
  return outcome
}

export async function patchClashConfig(payload: Partial<IConfigData>) {
  return commands.patchClashConfig(payload as Record<string, JsonValue>)
}

export async function patchClashMode(payload: string) {
  return commands.patchClashMode(payload)
}

export async function syncTrayProxySelection() {
  return commands.syncTrayProxySelection()
}

export type { LegacySelectionDecision, LegacySelectionReview, SelectionIntent } from './bindings'

/** Sends one selection pair so the backend can merge against current profile state. */
export async function recordSelectedNode(
  groupName: string,
  node: string,
  intent: SelectionIntent,
) {
  return commands.recordSelectedNode(groupName, node, intent)
}

export async function getLegacySelectionReview() {
  return commands.getLegacySelectionReview()
}

export async function applyLegacySelectionReview(
  profileUid: string,
  decisions: LegacySelectionDecision[],
) {
  return commands.applyLegacySelectionReview(profileUid, decisions)
}

export async function forgetSelectedNode(groupName: string) {
  return commands.forgetSelectedNode(groupName)
}

export async function getProxyView(): Promise<ProxyViewV1> {
  const view = await commands.getProxyView()
  if (view.schemaVersion !== 1) {
    throw new Error('Unsupported proxy view schema: ' + view.schemaVersion)
  }
  return view
}

export async function getClashLogs() {
  const regex = /time="(.+?)"\s+level=(.+?)\s+msg="(.+?)"/
  const newRegex = /(.+?)\s+(.+?)\s+(.+)/
  const logs = await commands.getClashLogs()

  return logs.reduce<ILogItem[]>((acc, log) => {
    const result = log.match(regex)
    if (result) {
      const [_, _time, type, payload] = result
      const time = dayjs(_time).format('MM-DD HH:mm:ss')
      acc.push({ time, type, payload })
      return acc
    }

    const result2 = log.match(newRegex)
    if (result2) {
      const [_, time, type, payload] = result2
      acc.push({ time, type, payload })
    }
    return acc
  }, [])
}

export async function getVergeConfig(): Promise<IVergeConfig> {
  return commands.getVergeConfig()
}

export async function patchVergeConfig(payload: IVergeConfig) {
  return commands.patchVergeConfig(payload)
}

export async function setDnsOverride(
  profileUid: string,
  enabled: boolean,
  confirmation?: string,
) {
  return commands.setDnsOverride(profileUid, enabled, confirmation ?? null)
}

export async function getDnsConfigContent() {
  return commands.getDnsConfigContent()
}

export async function saveDnsConfig(dnsConfig: Record<string, unknown>) {
  return commands.saveDnsConfig(dnsConfig as Record<string, JsonValue>)
}

export async function validateDnsConfig() {
  return commands.validateDnsConfig()
}

export async function applyDnsConfig(apply: boolean) {
  return commands.applyDnsConfig(apply)
}

export async function takeDnsOverrideNotice() {
  return commands.takeDnsOverrideNotice()
}

export async function takeServiceFallbackNotice() {
  return commands.takeServiceFallbackNotice()
}

export async function getCoreStartupError() {
  return commands.getCoreStartupError()
}

export async function takeServiceRepairNotice() {
  return commands.takeServiceRepairNotice()
}

export async function takeServiceOwnerNotice() {
  return commands.takeServiceOwnerNotice()
}

export async function takeDiscardedKeysNotice() {
  return commands.takeDiscardedKeysNotice()
}


export async function getSystemProxy() {
  return commands.getSysProxy()
}

export async function getAutoProxy() {
  try {
    debugLog('[API] 开始调用 get_auto_proxy')
    const result = await commands.getAutoProxy()
    debugLog('[API] get_auto_proxy 调用成功:', result)
    return result
  } catch (error) {
    console.error('[API] get_auto_proxy 调用失败:', error)
    return {
      enable: false,
      url: '',
    }
  }
}

export async function getEmbeddedServerPort() {
  return commands.getEmbeddedServerPort()
}


export async function restartCore() {
  return commands.restartCore()
}


export async function restartApp() {
  return commands.restartApp()
}

export async function installUpdate(
  version: string,
  onEvent: (event: DownloadEvent) => void,
) {
  const channel = new Channel<DownloadEvent>()
  channel.onmessage = onEvent
  return commands.installUpdate(version, channel)
}

export async function cancelUpdateDownload() {
  return commands.cancelUpdateDownload()
}



export async function openCoreDir() {
  return commands.openCoreDir().catch((err) => showNotice.error(err))
}

export async function openLogsDir() {
  return commands.openLogsDir().catch((err) => showNotice.error(err))
}

export async function syncRuntimeProviders() {
  return commands.syncRuntimeProviders().catch((err) => {
    console.warn('failed to queue the provider cache sync', err)
  })
}























/** Consistent core/service snapshot with backend-derived availability flags. */

export const getRuntimeState = async () => {
  return commands.getRuntimeState()
}

export const getPendingFailures = async () => {
  return commands.getPendingFailures()
}

export const getSidecarFailure = async () => {
  return commands.getSidecarFailure()
}

export const getAppUptime = async () => {
  return commands.getAppUptime()
}

export const installService = async () => {
  return commands.installService()
}

export const uninstallService = async () => {
  return commands.uninstallService()
}

export const reinstallService = async () => {
  return commands.reinstallService()
}

export const repairService = async () => {
  return commands.repairService()
}

export const continueWithSidecar = async () => {
  return commands.continueWithSidecar()
}

export const entry_lightweight_mode = async () => {
  return commands.entryLightweightMode()
}



export const saveProxyPorts = async (settings: ProxyPortSettings) => {
  return commands.saveProxyPorts(settings)
}



