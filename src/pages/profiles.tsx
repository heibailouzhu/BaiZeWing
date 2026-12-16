import { useLockFn } from 'ahooks'
import dayjs from 'dayjs'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { closeAllConnections } from 'tauri-plugin-mihomo-api'

import { useProfiles } from '@/hooks/use-profiles'
import {
  deleteProfile,
  enhanceProfiles,
  importProfile,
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

const ProfileCard = (props: {
  item: Item
  isCurrent: boolean
  busy: boolean
  onUpdate: (uid: string) => void
  onSwitch: (uid: string) => void
  onDelete: (uid: string) => void
}) => {
  const { item, isCurrent, busy, onUpdate, onSwitch, onDelete } = props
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
      </div>
    </div>
  )
}

const ProfilePage = () => {
  const { t } = useTranslation()
  const { profiles, patchProfiles, mutateProfiles } = useProfiles()
  const [url, setUrl] = useState('')
  const [importing, setImporting] = useState(false)
  const [busyUid, setBusyUid] = useState<string | null>(null)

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
        />
      ))}
    </div>
  )
}

export default ProfilePage
