import { useLockFn } from 'ahooks'
import dayjs from 'dayjs'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { closeAllConnections } from 'tauri-plugin-mihomo-api'

import { BzSwitch } from '@/components/baize/ui'
import { useProfiles } from '@/hooks/use-profiles'
import {
  deleteProfile,
  enhanceProfiles,
  importProfile,
  patchProfile,
  updateProfile,
} from '@/services/cmds'
import { mutate } from '@/services/mutate'
import { showNotice } from '@/services/notice-service'
import { isValidUrl, normalizeSubUrl } from '@/utils/network'
import parseTraffic from '@/utils/parse-traffic'

const maskUrl = (url?: string | null) => {
  if (!url) return ''
  try {
    const u = new URL(url)
    u.searchParams.forEach((_, key) => u.searchParams.set(key, '••••••••'))
    return decodeURIComponent(u.toString())
  } catch {
    return url.replace(/([?&][^=]+)=[^&]+/g, '$1=••••••••')
  }
}

const fmtBytes = (n?: number) => {
  const [v, unit] = parseTraffic(n ?? 0)
  return `${v} ${unit}`
}

type Item = import('@/services/bindings').PrfItem_Serialize
type ProfileOption = import('@/services/bindings').ProfilePatch['option']

const ProfileCard = (props: {
  item: Item
  isCurrent: boolean
  busy: boolean
  onUpdate: (uid: string) => void
  onSwitch: (uid: string) => void
  onDelete: (uid: string) => void
  onEdit: (item: Item) => void
}) => {
  const { item, isCurrent, busy, onUpdate, onSwitch, onDelete, onEdit } = props
  const { t } = useTranslation()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const extra = item.extra
  const used = (extra?.upload ?? 0) + (extra?.download ?? 0)
  const total = extra?.total ?? 0
  const pct = total > 0 ? Math.min(100, (used / total) * 100) : 0
  const expire = extra?.expire
  const daysLeft = expire
    ? Math.ceil((expire * 1000 - Date.now()) / 86400000)
    : null

  return (
    <div className="bz-card">
      <h3>
        {isCurrent
          ? t('profiles.baize.current')
          : t('profiles.baize.subscription')}
      </h3>
      <div className="bz-row bz-row-between">
        <b>{item.name || t('profiles.baize.unnamed')}</b>
        <div className="bz-row">
          {!isCurrent && (
            <button
              type="button"
              className="bz-btn ghost small"
              disabled={busy}
              onClick={() => item.uid && onSwitch(item.uid)}
            >
              {t('profiles.baize.switch')}
            </button>
          )}
          {item.type === 'remote' && (
            <button
              type="button"
              className="bz-btn small"
              disabled={busy}
              onClick={() => item.uid && onUpdate(item.uid)}
            >
              {busy ? t('profiles.baize.updating') : t('profiles.baize.update')}
            </button>
          )}
          <button
            type="button"
            className="bz-btn ghost small"
            disabled={busy}
            onClick={() => onEdit(item)}
          >
            {t('profiles.baize.edit')}
          </button>
          <button
            type="button"
            className="bz-btn danger small"
            disabled={busy}
            onClick={() => {
              // Tauri 里 window.confirm 弹不出，用按钮二次确认
              if (!confirmDelete) {
                setConfirmDelete(true)
                return
              }
              setConfirmDelete(false)
              if (item.uid) onDelete(item.uid)
            }}
            onBlur={() => setConfirmDelete(false)}
          >
            {confirmDelete
              ? t('profiles.baize.confirmDelete')
              : t('profiles.baize.delete')}
          </button>
        </div>
      </div>
      {item.url ? <div className="bz-sub-url">{maskUrl(item.url)}</div> : null}
      {extra && total > 0 ? (
        <>
          <div className="bz-row bz-row-between">
            <span className="bz-lbl">
              {t('profiles.baize.used', {
                used: fmtBytes(used),
                total: fmtBytes(total),
              })}
            </span>
            <span className="bz-lbl">{pct.toFixed(1)}%</span>
          </div>
          <div className="bz-bar">
            <i style={{ width: `${pct}%` }} />
          </div>
        </>
      ) : null}
      <div className="bz-meta">
        {expire ? (
          <span>
            {t('profiles.baize.expire')}{' '}
            <b>{dayjs(expire * 1000).format('YYYY-MM-DD')}</b>
          </span>
        ) : null}
        {daysLeft !== null ? (
          <span>
            {t('profiles.baize.remaining')}{' '}
            <b>
              {daysLeft >= 0
                ? t('profiles.baize.days', { days: daysLeft })
                : t('profiles.baize.expired')}
            </b>
          </span>
        ) : null}
        {item.updated ? (
          <span>
            {t('profiles.baize.lastUpdate')}{' '}
            <b>{dayjs(item.updated * 1000).fromNow()}</b>
          </span>
        ) : null}
        {item.type === 'remote' ? (
          <span>
            {item.option?.allow_auto_update === false
              ? t('profiles.baize.autoUpdateOff')
              : t('profiles.baize.autoUpdateEvery', {
                  hours: Math.max(
                    1,
                    Math.round((item.option?.update_interval ?? 1440) / 60),
                  ),
                })}
          </span>
        ) : null}
      </div>
      {item.desc ? <div className="bz-lbl">{item.desc}</div> : null}
    </div>
  )
}

type ProxyMode = 'direct' | 'system' | 'clash'

const INTERVAL_HOURS = [1, 6, 12, 24]

const EditDialog = (props: {
  item: Item
  saving: boolean
  onClose: () => void
  onSave: (item: Item, patch: EditPatch) => void
}) => {
  const { item, saving, onClose, onSave } = props
  const { t } = useTranslation()
  const isRemote = item.type === 'remote'
  const [name, setName] = useState(item.name ?? '')
  const [desc, setDesc] = useState(item.desc ?? '')
  // Current URL stays masked; pasting a new one replaces it.
  const [newUrl, setNewUrl] = useState('')
  const [autoUpdate, setAutoUpdate] = useState(
    item.option?.allow_auto_update !== false,
  )
  const currentHours = Math.max(
    1,
    Math.round((item.option?.update_interval ?? 1440) / 60),
  )
  const [hours, setHours] = useState(currentHours)
  const [userAgent, setUserAgent] = useState(item.option?.user_agent ?? '')
  const [proxyMode, setProxyMode] = useState<ProxyMode>(
    item.option?.self_proxy
      ? 'clash'
      : item.option?.with_proxy
        ? 'system'
        : 'direct',
  )
  const [timeout, setTimeoutSecs] = useState(
    item.option?.timeout_seconds ? String(item.option.timeout_seconds) : '',
  )
  const [acceptInvalidCerts, setAcceptInvalidCerts] = useState(
    item.option?.danger_accept_invalid_certs ?? false,
  )
  const [invalidUrl, setInvalidUrl] = useState(false)
  const hourOptions = INTERVAL_HOURS.includes(currentHours)
    ? INTERVAL_HOURS
    : [...INTERVAL_HOURS, currentHours].sort((a, b) => a - b)

  const submit = () => {
    const url = newUrl.trim()
    if (url && !isValidUrl(url)) {
      setInvalidUrl(true)
      return
    }
    const timeoutNum = timeout.trim() ? Number(timeout) : undefined
    onSave(item, {
      name: name.trim() || item.name || undefined,
      desc: desc.trim(),
      // XBoard links need flag=clash, same as import.
      url: url ? normalizeSubUrl(url) : undefined,
      option: {
        // patch replaces option wholesale; spread keeps merge/script/rules…
        ...item.option,
        allow_auto_update: autoUpdate,
        update_interval: hours * 60,
        user_agent: userAgent.trim() || undefined,
        with_proxy: proxyMode === 'system',
        self_proxy: proxyMode === 'clash',
        timeout_seconds:
          timeoutNum && Number.isFinite(timeoutNum) && timeoutNum > 0
            ? Math.round(timeoutNum)
            : undefined,
        danger_accept_invalid_certs: acceptInvalidCerts,
      },
    })
  }

  return (
    <div className="bz-modal-mask" onClick={onClose}>
      <div className="bz-modal" onClick={(e) => e.stopPropagation()}>
        <h3>{t('profiles.baize.editTitle')}</h3>
        <div className="bz-field">
          <label>{t('profiles.baize.editName')}</label>
          <input
            className="bz-input"
            value={name}
            autoFocus
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div className="bz-field">
          <label>{t('profiles.baize.editDesc')}</label>
          <input
            className="bz-input"
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
          />
        </div>
        {isRemote && (
          <>
            <div className="bz-field">
              <label>{t('profiles.baize.editUrl')}</label>
              <div className="bz-sub-url">{maskUrl(item.url)}</div>
              <input
                className="bz-input"
                value={newUrl}
                placeholder={t('profiles.baize.editUrlPlaceholder')}
                onChange={(e) => {
                  setInvalidUrl(false)
                  setNewUrl(e.target.value)
                }}
              />
              {invalidUrl && (
                <div className="bz-err">{t('profiles.baize.editUrlInvalid')}</div>
              )}
            </div>
            <div className="bz-field">
              <label>{t('profiles.baize.autoUpdate')}</label>
              <div className="bz-row">
                <BzSwitch checked={autoUpdate} onChange={setAutoUpdate} />
                <select
                  className="bz-input"
                  value={hours}
                  disabled={!autoUpdate}
                  onChange={(e) => setHours(Number(e.target.value))}
                >
                  {hourOptions.map((h) => (
                    <option key={h} value={h}>
                      {t('profiles.baize.autoUpdateEvery', { hours: h })}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="bz-field">
              <label>{t('profiles.baize.editUserAgent')}</label>
              <input
                className="bz-input"
                value={userAgent}
                placeholder={t('profiles.baize.editUserAgentPlaceholder')}
                onChange={(e) => setUserAgent(e.target.value)}
              />
            </div>
            <div className="bz-field">
              <label>{t('profiles.baize.editProxyMode')}</label>
              <select
                className="bz-input"
                value={proxyMode}
                onChange={(e) => setProxyMode(e.target.value as ProxyMode)}
              >
                <option value="direct">{t('profiles.baize.proxyDirect')}</option>
                <option value="system">{t('profiles.baize.proxySystem')}</option>
                <option value="clash">{t('profiles.baize.proxyClash')}</option>
              </select>
            </div>
            <div className="bz-field">
              <label>{t('profiles.baize.editTimeout')}</label>
              <input
                className="bz-input"
                inputMode="numeric"
                value={timeout}
                placeholder="60"
                onChange={(e) =>
                  setTimeoutSecs(e.target.value.replace(/\D/g, '').slice(0, 4))
                }
              />
            </div>
            <div className="bz-field">
              <label>{t('profiles.baize.editAcceptInvalidCerts')}</label>
              <BzSwitch
                checked={acceptInvalidCerts}
                onChange={setAcceptInvalidCerts}
              />
            </div>
          </>
        )}
        <div className="bz-row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="bz-btn ghost" onClick={onClose}>
            {t('profiles.baize.editCancel')}
          </button>
          <button
            type="button"
            className="bz-btn"
            disabled={saving}
            onClick={submit}
          >
            {saving ? t('profiles.baize.editSaving') : t('profiles.baize.editSave')}
          </button>
        </div>
      </div>
    </div>
  )
}

type EditPatch = {
  name?: string
  desc: string
  url?: string
  option: ProfileOption
}

const ProfilePage = () => {
  const { t } = useTranslation()
  const { profiles, patchProfiles, mutateProfiles } = useProfiles()
  const [url, setUrl] = useState('')
  const [importing, setImporting] = useState(false)
  const [busyUid, setBusyUid] = useState<string | null>(null)
  const [editing, setEditing] = useState<Item | null>(null)
  const [savingEdit, setSavingEdit] = useState(false)

  const items = useMemo(
    () =>
      (profiles?.items ?? []).filter(
        (i): i is Item => !!i && (i.type === 'remote' || i.type === 'local'),
      ),
    [profiles],
  )
  const current = items.find((i) => i.uid === profiles?.current)
  const others = items.filter((i) => i.uid !== profiles?.current)

  const onImport = useLockFn(async () => {
    const value = url.trim()
    if (!value) return
    if (!isValidUrl(value)) {
      showNotice.error('profiles.page.feedback.errors.invalidUrl')
      return
    }
    // 白泽之翼：XBoard 订阅自动补 flag=clash，后续更新复用该 URL
    const normalizedUrl = normalizeSubUrl(value)
    setImporting(true)
    try {
      try {
        await mutate(() => importProfile(normalizedUrl), {
          id: 'import-profile',
          errorNotice: false,
        })
      } catch (initialErr) {
        const detail = String(
          (initialErr as Error)?.message ?? initialErr,
        ).toLowerCase()
        if (detail.includes('legacy tls')) throw initialErr
        showNotice.info('profiles.page.feedback.notifications.importRetry')
        await mutate(
          () =>
            importProfile(normalizedUrl, {
              with_proxy: false,
              self_proxy: true,
            }),
          { id: 'import-profile', errorNotice: false },
        )
      }
      showNotice.success('shared.feedback.notifications.importSuccess')
      setUrl('')
      await mutateProfiles()
      await mutate(() => enhanceProfiles(), {
        id: 'enhance-profiles',
        errorNotice: false,
      }).catch(() => {})
    } catch (err) {
      showNotice.error('profiles.page.feedback.notifications.importFail', err)
    } finally {
      setImporting(false)
    }
  })

  const onUpdate = useLockFn(async (uid: string) => {
    setBusyUid(uid)
    try {
      await mutate(() => updateProfile(uid), {
        id: `update-profile:${uid}`,
        errorNotice: false,
      })
      showNotice.success('shared.feedback.notifications.importSuccess')
    } catch (err) {
      showNotice.error(err)
    } finally {
      setBusyUid(null)
      void mutateProfiles()
    }
  })

  const onSwitch = useLockFn(async (uid: string) => {
    setBusyUid(uid)
    try {
      const outcome = await patchProfiles({ current: uid })
      if (outcome?.status === 'busy') {
        showNotice.info('profiles.page.feedback.notifications.switchBusy', 2000)
        return
      }
      if (outcome?.status === 'valid') {
        mutate(() => closeAllConnections(), {
          id: 'close-all-connections',
          errorNotice: false,
        }).catch(() => {})
        showNotice.success(
          'profiles.page.feedback.notifications.profileSwitched',
          1000,
        )
      }
    } catch (err) {
      showNotice.error(err)
    } finally {
      setBusyUid(null)
      void mutateProfiles()
    }
  })

  const onSaveEdit = useLockFn(async (item: Item, patch: EditPatch) => {
    if (!item.uid) return
    setSavingEdit(true)
    try {
      await mutate(() => patchProfile(item.uid!, patch), {
        id: 'patch-profile',
        errorNotice: false,
      })
      if (patch.url) {
        // URL changed: pull the new subscription right away so traffic and
        // expiry refresh; on failure the old file stays in place.
        await mutate(() => updateProfile(item.uid!), {
          id: `update-profile:${item.uid}`,
          errorNotice: false,
        })
      }
      showNotice.success('profiles.baize.editSaved')
      setEditing(null)
    } catch (err) {
      showNotice.error(err)
    } finally {
      setSavingEdit(false)
      void mutateProfiles()
    }
  })

  const onDelete = useLockFn(async (uid: string) => {
    const wasCurrent = profiles?.current === uid
    setBusyUid(uid)
    try {
      await mutate(() => deleteProfile(uid), {
        id: 'delete-profile',
        errorNotice: false,
      })
      await mutateProfiles()
      if (wasCurrent) {
        await mutate(() => enhanceProfiles(), {
          id: 'enhance-profiles',
          errorNotice: false,
        }).catch(() => {})
      }
    } catch (err) {
      showNotice.error(err)
    } finally {
      setBusyUid(null)
    }
  })

  return (
    <div className="bz-page">
      {current ? (
        <ProfileCard
          item={current}
          isCurrent
          busy={busyUid === current.uid}
          onUpdate={onUpdate}
          onSwitch={onSwitch}
          onDelete={onDelete}
          onEdit={setEditing}
        />
      ) : (
        <div className="bz-card">
          <h3>{t('profiles.baize.current')}</h3>
          <div className="bz-empty">{t('profiles.baize.empty')}</div>
        </div>
      )}

      <div className="bz-card">
        <h3>{t('profiles.baize.add')}</h3>
        <div className="bz-row">
          <input
            className="bz-input"
            value={url}
            placeholder={t('profiles.baize.urlPlaceholder')}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void onImport()
            }}
          />
          <button
            type="button"
            className="bz-btn"
            disabled={importing || !url.trim()}
            onClick={() => void onImport()}
          >
            {importing
              ? t('profiles.baize.importing')
              : t('profiles.baize.import')}
          </button>
        </div>
        <div className="bz-lbl" style={{ marginTop: 10 }}>
          {t('profiles.baize.localOnly')}
        </div>
      </div>

      {others.map((item) => (
        <ProfileCard
          key={item.uid}
          item={item}
          isCurrent={false}
          busy={busyUid === item.uid}
          onUpdate={onUpdate}
          onSwitch={onSwitch}
          onDelete={onDelete}
          onEdit={setEditing}
        />
      ))}

      {editing && (
        <EditDialog
          item={editing}
          saving={savingEdit}
          onClose={() => setEditing(null)}
          onSave={(item, patch) => void onSaveEdit(item, patch)}
        />
      )}
    </div>
  )
}

export default ProfilePage
