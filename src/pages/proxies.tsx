import { useLockFn } from 'ahooks'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { BzSwitch } from '@/components/baize/ui'
import { useDisplayedMixedPort } from '@/hooks/use-displayed-mixed-port'
import { useProxyControls } from '@/hooks/use-proxy-controls'
import { useProxyDelayState } from '@/hooks/use-proxy-delay-state'
import { useProxySelection } from '@/hooks/use-proxy-selection'
import { useVerge } from '@/hooks/use-verge'
import {
  useAppRefreshers,
  useClashConfigData,
  useProxiesData,
} from '@/providers/app-data-context'
import { patchClashMode, syncTrayProxySelection } from '@/services/cmds'
import delayManager from '@/services/delay'
import { mutate } from '@/services/mutate'
import { showNotice } from '@/services/notice-service'
import {
  isInteractableMember,
  memberDetails,
  resolveMember,
  type ProxyGroupView,
  type ResolvedProxyMember,
} from '@/types/proxy-view'

const MODES = [
  { value: 'rule', label: 'proxies.page.modes.rule' },
  { value: 'global', label: 'proxies.page.modes.global' },
  { value: 'direct', label: 'proxies.page.modes.direct' },
] as const
type Mode = (typeof MODES)[number]['value']

const pingClass = (delay: number) => {
  if (delay === -2) return 'na'
  if (delay <= 0 || delay >= 1e6) return 'na'
  if (delay < 150) return ''
  if (delay < 350) return 'slow'
  return 'bad'
}

const NodeRow = (props: {
  group: ProxyGroupView
  member: ResolvedProxyMember
  selected: boolean
  onSelect: (member: ResolvedProxyMember) => void
}) => {
  const { group, member, selected, onSelect } = props
  const { t } = useTranslation()
  const { delayValue, isPreset, onDelay } = useProxyDelayState(
    member,
    group.name,
  )
  const details = memberDetails(member)
  const type = member.kind === 'unresolved' ? '' : (details?.type ?? '')
  const now = member.kind === 'group' ? member.group.now : undefined

  const pingText =
    delayValue === -2
      ? t('proxies.baize.testing')
      : delayValue > 0 && delayValue < 1e6
        ? `${delayValue} ms`
        : delayValue >= 1e6
          ? t('proxies.baize.timeout')
          : '--'

  return (
    <button
      type="button"
      className={`bz-node${selected ? ' sel' : ''}`}
      disabled={member.kind === 'unresolved'}
      onClick={() => onSelect(member)}
    >
      {selected ? (
        <span className="bz-check" aria-hidden="true">
          ✓
        </span>
      ) : null}
      <span className="bz-nm" title={member.ref.name}>
        {member.ref.name}
        {now ? <span className="bz-lbl"> · {now}</span> : null}
      </span>
      {type ? <span className="bz-tag">{type}</span> : null}
      <span
        className={`bz-ping ${pingClass(delayValue)}`}
        title={isPreset ? undefined : t('proxies.baize.clickToTest')}
        onClick={(e) => {
          if (isPreset) return
          e.preventDefault()
          e.stopPropagation()
          void onDelay()
        }}
      >
        {isPreset ? '' : pingText}
      </span>
    </button>
  )
}

const ProxyPage = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { clashConfig } = useClashConfigData()
  const { refreshClashConfig, refreshProxy } = useAppRefreshers()
  const { proxyView, isProxyViewPending } = useProxiesData()
  const { verge } = useVerge()
  const controls = useProxyControls()
  const displayedPort = useDisplayedMixedPort()
  const [testing, setTesting] = useState(false)
  const [keyword, setKeyword] = useState('')

  const normalizedMode = clashConfig?.mode?.toLowerCase()
  const curMode: Mode =
    normalizedMode === 'global' || normalizedMode === 'direct'
      ? normalizedMode
      : 'rule'

  const onChangeMode = useLockFn(async (mode: Mode) => {
    try {
      await mutate(() => patchClashMode(mode), {
        id: 'patch-clash-mode',
        errorNotice: false,
      })
      await refreshClashConfig()
    } catch (error) {
      showNotice.error(error)
    }
  })

  useEffect(() => {
    if (
      normalizedMode &&
      !['rule', 'global', 'direct'].includes(normalizedMode)
    ) {
      void onChangeMode('rule')
    }
  }, [normalizedMode, onChangeMode])

  const groups = useMemo<ProxyGroupView[]>(() => {
    if (!proxyView) return []
    if (curMode === 'global') {
      return proxyView.global ? [proxyView.global] : []
    }
    return proxyView.groups.filter((g) => !g.hidden)
  }, [proxyView, curMode])

  const visibleGroups = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    if (!kw || !proxyView) return groups
    // A node belongs to several groups (main selector, rule groups like
    // 海外AI); while searching, show each match once, under its first group,
    // instead of repeating it in every group that contains it.
    const seen = new Set<string>()
    return groups
      .map((group) => ({
        group,
        members: group.members.filter((ref) => {
          if (!ref.name.toLowerCase().includes(kw)) return false
          if (seen.has(ref.name)) return false
          seen.add(ref.name)
          return true
        }),
      }))
      .filter(({ members }) => members.length > 0)
      .map(({ group, members }) => ({ ...group, members }))
  }, [groups, keyword, proxyView])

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

  const { handleProxyGroupChange } = useProxySelection({
    onSuccess: () => void refreshProxy(),
    onError: () => void refreshProxy(),
  })

  const onSelect = (group: ProxyGroupView, member: ResolvedProxyMember) => {
    if (!['Selector', 'URLTest', 'Fallback'].includes(group.type)) return
    if (!isInteractableMember(member)) return
    handleProxyGroupChange(group, { name: member.ref.name })
  }

  const onTestAll = useLockFn(async () => {
    if (!proxyView || testing) return
    setTesting(true)
    const timeout = verge?.default_latency_timeout || 10000
    try {
      await Promise.all(
        groups.map(async (group) => {
          const members = group.members
            .map((m) => resolveMember(proxyView, m))
            .filter(isInteractableMember)
          await delayManager.checkListDelay(members, group.name, timeout)
        }),
      )
    } finally {
      setTesting(false)
      void refreshProxy()
      mutate(() => syncTrayProxySelection(), {
        id: 'sync-tray-selection',
        errorNotice: false,
      }).catch(() => {})
    }
  })

  return (
    <div className="bz-page">
      <div className="bz-card">
        <div className="bz-row bz-row-between" style={{ flexWrap: 'wrap' }}>
          <div className="bz-row">
            <span className="bz-lbl">{t('proxies.baize.proxyMode')}</span>
            <div className="bz-pills">
              {MODES.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  className={curMode === m.value ? 'on' : undefined}
                  onClick={() => void onChangeMode(m.value)}
                >
                  {t(m.label)}
                </button>
              ))}
            </div>
          </div>
          <div className="bz-row">
            <span className="bz-lbl">
              {t('settings.sections.system.toggles.systemProxy')}
            </span>
            <BzSwitch
              checked={controls.systemProxyOn}
              onChange={(v) => void controls.toggleSystemProxy(v)}
            />
          </div>
          <div className="bz-row">
            <span className="bz-lbl">TUN</span>
            <BzSwitch
              checked={controls.tunOn}
              onChange={(v) => void controls.toggleTun(v)}
            />
          </div>
          <button
            type="button"
            className="bz-btn ghost small"
            title={t('settings.baize.localPortCopy')}
            onClick={() => { copyLocalAddress().catch(() => {}) }}
          >
            {t('proxies.baize.localPort')} 127.0.0.1:{displayedPort}
          </button>
        </div>
      </div>

      <div className="bz-card">
        <div className="bz-row bz-row-between">
          <h3 style={{ margin: 0 }}>{t('proxies.baize.nodes')}</h3>
          <button
            type="button"
            className="bz-btn ghost"
            disabled={testing || groups.length === 0}
            onClick={() => void onTestAll()}
          >
            {testing ? t('proxies.baize.testing') : t('proxies.baize.testAll')}
          </button>
        </div>
        <div className="bz-row" style={{ marginTop: 12 }}>
          <input
            className="bz-input"
            placeholder={t('proxies.baize.searchNodes')}
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
          {keyword ? (
            <button
              type="button"
              className="bz-btn ghost small"
              onClick={() => setKeyword('')}
            >
              {t('proxies.baize.clearSearch')}
            </button>
          ) : null}
        </div>
        <div style={{ height: 12 }} />
        {curMode === 'direct' ? (
          <div className="bz-empty">{t('proxies.baize.directNoNodes')}</div>
        ) : isProxyViewPending && !proxyView ? (
          <div className="bz-empty">{t('proxies.baize.loading')}</div>
        ) : groups.length === 0 ? (
          <div className="bz-empty">
            {t('proxies.baize.noNodesPrefix')}
            <button
              type="button"
              className="bz-btn ghost small"
              style={{ margin: '0 6px' }}
              onClick={() => navigate('/profile')}
            >
              {t('proxies.baize.noNodesLink')}
            </button>
            {t('proxies.baize.noNodesSuffix')}
          </div>
        ) : visibleGroups.length === 0 ? (
          <div className="bz-empty">
            {t('proxies.baize.noMatch', { keyword: keyword.trim() })}
          </div>
        ) : (
          <div className="bz-nodes-scroll">
            {visibleGroups.map((group) => (
            <div className="bz-group" key={group.name}>
              <h4>
                <span>
                  {group.name}
                  {group.now ? (
                    <span className="bz-group-now"> · {group.now}</span>
                  ) : null}
                </span>
                <span className="bz-lbl">{group.type}</span>
              </h4>
              {group.members.map((memberRef, i) => {
                const member = resolveMember(proxyView!, memberRef)
                return (
                  <NodeRow
                    key={`${group.name}-${i}-${member.ref.name}`}
                    group={group}
                    member={member}
                    selected={group.now === member.ref.name}
                    onSelect={(m) => onSelect(group, m)}
                  />
                )
              })}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export default ProxyPage
