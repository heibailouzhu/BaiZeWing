import { useLockFn } from 'ahooks'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { BzSwitch } from '@/components/baize/ui'
import { useDisplayedMixedPort } from '@/hooks/use-displayed-mixed-port'
import { useProfiles } from '@/hooks/use-profiles'
import { useProxyControls } from '@/hooks/use-proxy-controls'
import { useProxyDelayState } from '@/hooks/use-proxy-delay-state'
import { useProxySelection } from '@/hooks/use-proxy-selection'
import { useVerge } from '@/hooks/use-verge'
import {
  useAppRefreshers,
  useClashConfigData,
  useProxiesData,
} from '@/providers/app-data-context'
import {
  applyLegacySelectionReview,
  getLegacySelectionReview,
  patchClashMode,
  syncTrayProxySelection,
  type LegacySelectionReview,
  type SelectionIntent,
} from '@/services/cmds'
import delayManager from '@/services/delay'
import { mutate } from '@/services/mutate'
import { showNotice } from '@/services/notice-service'
import {
  isInteractableMember,
  memberDetails,
  resolveMember,
  type ProxyGroupView,
  type ProxyMemberRef,
  type ProxyViewV1,
  type ResolvedProxyMember,
} from '@/types/proxy-view'

const MODES = [
  { value: 'rule', label: 'proxies.page.modes.rule' },
  { value: 'global', label: 'proxies.page.modes.global' },
  { value: 'direct', label: 'proxies.page.modes.direct' },
] as const
type Mode = (typeof MODES)[number]['value']

const SELECTABLE_TYPES = ['Selector', 'URLTest', 'Fallback']
const AUTO_TYPES = ['URLTest', 'Fallback']
const AUTO_ASSIGN_TYPES = ['LoadBalance', 'Relay']

const pingClass = (delay: number) => {
  if (delay === -2) return 'na'
  if (delay <= 0 || delay >= 1e6) return 'na'
  if (delay < 150) return ''
  if (delay < 350) return 'slow'
  return 'bad'
}

const groupByName = (view: ProxyViewV1) => {
  const map = new Map<string, ProxyGroupView>()
  for (const group of view.groups) map.set(group.name, group)
  if (view.global) map.set(view.global.name, view.global)
  return map
}

/** Follows group references down to the leaf node actually carrying traffic. */
const resolveLeaf = (
  groups: Map<string, ProxyGroupView>,
  group: ProxyGroupView,
  seen: Set<string> = new Set(),
): string | undefined => {
  if (!group.now) return undefined
  if (seen.has(group.name)) return group.now
  seen.add(group.name)
  const current = group.members.find((ref) => ref.name === group.now)
  if (current?.kind === 'group') {
    const target = groups.get(current.name)
    if (target) return resolveLeaf(groups, target, seen)
  }
  return group.now
}

const currentRef = (group: ProxyGroupView) =>
  group.now ? group.members.find((ref) => ref.name === group.now) : undefined

const NodeRow = (props: {
  group: ProxyGroupView
  member: ResolvedProxyMember
  selected: boolean
  leaf?: string
  fixedBadge: boolean
  autoAssign: boolean
  onSelect: (member: ResolvedProxyMember) => void
}) => {
  const { group, member, selected, leaf, fixedBadge, autoAssign, onSelect } =
    props
  const { t } = useTranslation()
  const { delayValue, isPreset, onDelay } = useProxyDelayState(
    member,
    group.name,
  )
  const details = memberDetails(member)
  const type = member.kind === 'unresolved' ? '' : (details?.type ?? '')
  const selectable = SELECTABLE_TYPES.includes(group.type)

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
      className={`bz-node${selected ? ' sel' : ''}${member.kind === 'group' ? ' follow' : ''}`}
      disabled={member.kind === 'unresolved' || !selectable}
      onClick={() => onSelect(member)}
    >
      {selected ? (
        <span className="bz-check" aria-hidden="true">
          ✓
        </span>
      ) : null}
      {member.kind === 'group' ? (
        <span className="bz-badge follow">{t('proxies.baize.follow')}</span>
      ) : null}
      <span className="bz-nm" title={member.ref.name}>
        {member.ref.name}
        {member.kind === 'group' && leaf && leaf !== member.ref.name ? (
          <span className="bz-lbl"> · {leaf}</span>
        ) : null}
      </span>
      {fixedBadge ? (
        <span className="bz-badge fixed">{t('proxies.baize.fixed')}</span>
      ) : null}
      {autoAssign ? (
        <span className="bz-node-note">{t('proxies.baize.autoAssign')}</span>
      ) : null}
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

interface PendingPin {
  group: ProxyGroupView
  node: string
  followTarget: string
}

const ProxyPage = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { clashConfig } = useClashConfigData()
  const { refreshClashConfig, refreshProxy } = useAppRefreshers()
  const { proxyView, isProxyViewPending } = useProxiesData()
  const { profiles, current, mutateProfiles } = useProfiles()
  const { verge } = useVerge()
  const controls = useProxyControls()
  const displayedPort = useDisplayedMixedPort()
  const [testing, setTesting] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [openEdit, setOpenEdit] = useState<{
    uid: string
    open: Record<string, boolean>
  } | null>(null)
  const [pendingPin, setPendingPin] = useState<PendingPin | null>(null)
  const [legacyReview, setLegacyReview] =
    useState<LegacySelectionReview | null>(null)
  const [legacyDecisions, setLegacyDecisions] = useState<
    Record<string, boolean>
  >({})
  const [legacyApplying, setLegacyApplying] = useState(false)
  // Intents recorded this session; the profiles cache may lag the record call.
  const [sessionIntents, setSessionIntents] = useState<
    Record<string, SelectionIntent>
  >({})

  const profileUid = profiles?.current ?? current?.uid ?? ''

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

  // Groups start collapsed; expansion is remembered per subscription + group.
  const openGroups = useMemo<Record<string, boolean>>(() => {
    if (openEdit?.uid === profileUid) return openEdit.open
    try {
      const raw = localStorage.getItem(
        `baize-proxy-group-open:${profileUid || 'none'}`,
      )
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {}
    } catch {
      return {}
    }
  }, [openEdit, profileUid])

  const toggleGroup = (groupName: string) => {
    const next = { ...openGroups, [groupName]: !openGroups[groupName] }
    setOpenEdit({ uid: profileUid, open: next })
    try {
      localStorage.setItem(
        `baize-proxy-group-open:${profileUid || 'none'}`,
        JSON.stringify(next),
      )
    } catch {
      // Expansion state is a convenience; losing it must not break selection.
    }
  }

  // One-time review of pre-intent selections that pin a node instead of
  // following their main group. Dismissing it silences it for this session.
  useEffect(() => {
    if (!profileUid) return
    if (sessionStorage.getItem(`baize-legacy-review-dismissed:${profileUid}`)) {
      return
    }
    let cancelled = false
    getLegacySelectionReview()
      .then((review) => {
        if (cancelled || !review || review.items.length === 0) return
        setLegacyDecisions(
          Object.fromEntries(review.items.map((item) => [item.group, true])),
        )
        setLegacyReview(review)
      })
      .catch((error) => {
        console.warn('[ProxyPage] 存量选择检查失败:', error)
      })
    return () => {
      cancelled = true
    }
  }, [profileUid])

  const dismissLegacyReview = () => {
    if (legacyReview) {
      sessionStorage.setItem(
        `baize-legacy-review-dismissed:${legacyReview.profileUid}`,
        '1',
      )
    }
    setLegacyReview(null)
  }

  const onApplyLegacyReview = useLockFn(async () => {
    if (!legacyReview || legacyApplying) return
    setLegacyApplying(true)
    try {
      await mutate(
        () =>
          applyLegacySelectionReview(
            legacyReview.profileUid,
            legacyReview.items.map((item) => ({
              group: item.group,
              restoreFollow: legacyDecisions[item.group] ?? true,
            })),
          ),
        { id: 'apply-legacy-selection-review', errorNotice: false },
      )
      dismissLegacyReview()
      await refreshProxy()
      mutateProfiles().catch(() => {})
    } catch (error) {
      showNotice.error(error)
    } finally {
      setLegacyApplying(false)
    }
  })

  const groups = useMemo<ProxyGroupView[]>(() => {
    if (!proxyView) return []
    if (curMode === 'global') {
      return proxyView.global ? [proxyView.global] : []
    }
    return proxyView.groups.filter((g) => !g.hidden)
  }, [proxyView, curMode])

  const groupMap = useMemo(
    () => (proxyView ? groupByName(proxyView) : new Map()),
    [proxyView],
  )

  const searching = keyword.trim().length > 0

  const visibleGroups = useMemo<
    Array<{ group: ProxyGroupView; members: ProxyMemberRef[] }>
  >(() => {
    const kw = keyword.trim().toLowerCase()
    if (!kw || !proxyView) {
      return groups.map((group) => ({ group, members: group.members }))
    }
    // No cross-group dedupe: the same node appears under every group that
    // contains it, so a click always acts on the group it was shown under.
    return groups
      .map((group) => {
        const groupMatches = group.name.toLowerCase().includes(kw)
        const members = groupMatches
          ? group.members
          : group.members.filter((ref) => {
              if (ref.name.toLowerCase().includes(kw)) return true
              if (ref.kind === 'group') {
                const target = groupMap.get(ref.name)
                const leaf = target ? resolveLeaf(groupMap, target) : undefined
                return leaf?.toLowerCase().includes(kw) ?? false
              }
              return false
            })
        return { group, members }
      })
      .filter(({ members }) => members.length > 0)
  }, [groups, keyword, proxyView, groupMap])

  const recordedIntents = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of current?.selected ?? []) {
      const intent = item.intent
      if (item.name && intent) map.set(item.name, intent)
    }
    for (const [group, intent] of Object.entries(sessionIntents)) {
      map.set(group, intent)
    }
    return map
  }, [current, sessionIntents])

  const exitLabel = (group: ProxyGroupView): string => {
    if (!group.now) return ''
    const leaf = resolveLeaf(groupMap, group) ?? group.now
    if (AUTO_TYPES.includes(group.type)) {
      return group.fixed
        ? t('proxies.baize.fixedWith', { node: group.fixed })
        : t('proxies.baize.autoWith', { node: leaf })
    }
    if (currentRef(group)?.kind === 'group') {
      return t('proxies.baize.followWith', { group: group.now, leaf })
    }
    return group.now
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

  const { handleProxyGroupChange } = useProxySelection({
    onSuccess: () => void refreshProxy(),
    onError: () => void refreshProxy(),
  })

  const executeSelect = (
    group: ProxyGroupView,
    memberName: string,
    intent: SelectionIntent,
  ) => {
    setSessionIntents((prev) => ({ ...prev, [group.name]: intent }))
    handleProxyGroupChange(group, { name: memberName }, intent)
  }

  const onSelect = (group: ProxyGroupView, member: ResolvedProxyMember) => {
    if (!SELECTABLE_TYPES.includes(group.type)) return
    if (!isInteractableMember(member)) return
    const intent: SelectionIntent =
      member.kind === 'group'
        ? 'follow'
        : AUTO_TYPES.includes(group.type)
          ? 'fixed'
          : 'pin'
    // Pinning a node while the group follows another group breaks the
    // subscription's nesting; confirm first unless the group is already
    // recorded as pinned. Flat groups never reach this branch.
    const following = currentRef(group)?.kind === 'group'
    if (
      intent === 'pin' &&
      following &&
      group.members.some((ref) => ref.kind === 'group') &&
      recordedIntents.get(group.name) !== 'pin'
    ) {
      setPendingPin({
        group,
        node: member.ref.name,
        followTarget: group.now!,
      })
      return
    }
    executeSelect(group, member.ref.name, intent)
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
            onClick={() => {
              copyLocalAddress().catch(() => {})
            }}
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
            {visibleGroups.map(({ group, members }) => {
              const alwaysOpen = curMode === 'global'
              const open = alwaysOpen || searching || !!openGroups[group.name]
              const exit = exitLabel(group)
              return (
                <div className="bz-group" key={group.name}>
                  <button
                    type="button"
                    className="bz-group-head"
                    aria-expanded={open}
                    onClick={
                      alwaysOpen ? undefined : () => toggleGroup(group.name)
                    }
                  >
                    <span
                      className={`bz-chevron${open ? ' open' : ''}`}
                      aria-hidden="true"
                    >
                      ›
                    </span>
                    <span className="bz-group-name">{group.name}</span>
                    {exit ? <span className="bz-group-now">{exit}</span> : null}
                    <span className="bz-group-meta">
                      {t('proxies.baize.memberCount', {
                        count: group.members.length,
                      })}
                      {' · '}
                      {group.type}
                    </span>
                  </button>
                  {open
                    ? members.map((memberRef, i) => {
                        const member = resolveMember(proxyView!, memberRef)
                        const target =
                          member.kind === 'group'
                            ? groupMap.get(member.ref.name)
                            : undefined
                        return (
                          <NodeRow
                            key={`${group.name}-${i}-${member.ref.name}`}
                            group={group}
                            member={member}
                            selected={group.now === member.ref.name}
                            leaf={
                              target ? resolveLeaf(groupMap, target) : undefined
                            }
                            fixedBadge={
                              AUTO_TYPES.includes(group.type) &&
                              group.fixed === member.ref.name
                            }
                            autoAssign={AUTO_ASSIGN_TYPES.includes(group.type)}
                            onSelect={(m) => onSelect(group, m)}
                          />
                        )
                      })
                    : null}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {pendingPin ? (
        <div className="bz-modal-mask" onClick={() => setPendingPin(null)}>
          <div className="bz-modal" onClick={(e) => e.stopPropagation()}>
            <h3>{t('proxies.baize.detachTitle')}</h3>
            <p className="bz-modal-body">
              {t('proxies.baize.detachBody', {
                group: pendingPin.group.name,
                followTarget: pendingPin.followTarget,
                node: pendingPin.node,
              })}
            </p>
            <div className="bz-modal-actions">
              <button
                type="button"
                className="bz-btn ghost"
                onClick={() => setPendingPin(null)}
              >
                {t('shared.actions.cancel')}
              </button>
              <button
                type="button"
                className="bz-btn"
                onClick={() => {
                  executeSelect(pendingPin.group, pendingPin.node, 'pin')
                  setPendingPin(null)
                }}
              >
                {t('shared.actions.confirm')}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {legacyReview ? (
        <div className="bz-modal-mask" onClick={dismissLegacyReview}>
          <div className="bz-modal" onClick={(e) => e.stopPropagation()}>
            <h3>{t('proxies.baize.legacyTitle')}</h3>
            <p className="bz-modal-body">{t('proxies.baize.legacyDesc')}</p>
            <div className="bz-legacy-list">
              {legacyReview.items.map((item) => (
                <label className="bz-legacy-item" key={item.group}>
                  <input
                    type="checkbox"
                    checked={legacyDecisions[item.group] ?? true}
                    onChange={(e) =>
                      setLegacyDecisions((prev) => ({
                        ...prev,
                        [item.group]: e.target.checked,
                      }))
                    }
                  />
                  <span className="bz-legacy-text">
                    <span>
                      {t('proxies.baize.legacyCurrent', {
                        group: item.group,
                        node: item.node,
                      })}
                    </span>
                    <span className="bz-lbl">
                      {(legacyDecisions[item.group] ?? true)
                        ? t('proxies.baize.legacyRestore', {
                            followTarget: item.followTarget,
                          })
                        : t('proxies.baize.legacyKeep')}
                    </span>
                  </span>
                </label>
              ))}
            </div>
            <div className="bz-modal-actions">
              <button
                type="button"
                className="bz-btn ghost"
                disabled={legacyApplying}
                onClick={dismissLegacyReview}
              >
                {t('proxies.baize.legacyLater')}
              </button>
              <button
                type="button"
                className="bz-btn"
                disabled={legacyApplying}
                onClick={() => {
                  onApplyLegacyReview().catch(() => {})
                }}
              >
                {t('shared.actions.confirm')}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

export default ProxyPage
