import { useLockFn } from 'ahooks'
import dayjs from 'dayjs'
import { useMemo, useState } from 'react'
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
      <h3>{isCurrent ? '当前订阅' : '订阅'}</h3>
      <div className="bz-row bz-row-between">
        <b>{item.name || '未命名订阅'}</b>
        <div className="bz-row">
          {!isCurrent && (
            <button
              type="button"
              className="bz-btn ghost small"
              disabled={busy}
              onClick={() => item.uid && onSwitch(item.uid)}
            >
              切换使用
            </button>
          )}
          {item.type === 'remote' && (
            <button
              type="button"
              className="bz-btn small"
              disabled={busy}
              onClick={() => item.uid && onUpdate(item.uid)}
            >
              {busy ? '更新中…' : '🔄 更新订阅'}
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
            {confirmDelete ? '确认删除？' : '删除'}
          </button>
        </div>
      </div>
      {item.url ? <div className="bz-sub-url">{maskUrl(item.url)}</div> : null}
      {extra && total > 0 ? (
        <>
          <div className="bz-row bz-row-between">
            <span className="bz-lbl">
              已用 {fmtBytes(used)} / 共 {fmtBytes(total)}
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
            到期时间 <b>{dayjs(expire * 1000).format('YYYY-MM-DD')}</b>
          </span>
        ) : null}
        {daysLeft !== null ? (
          <span>
            剩余 <b>{daysLeft >= 0 ? `${daysLeft} 天` : '已过期'}</b>
          </span>
        ) : null}
        {item.updated ? (
          <span>
            上次更新 <b>{dayjs(item.updated * 1000).fromNow()}</b>
          </span>
        ) : null}
      </div>
    </div>
  )
}

const ProfilePage = () => {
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
          <h3>当前订阅</h3>
          <div className="bz-empty">还没有订阅，在下方粘贴订阅链接导入</div>
        </div>
      )}

      <div className="bz-card">
        <h3>添加订阅</h3>
        <div className="bz-row">
          <input
            className="bz-input"
            value={url}
            placeholder="粘贴 XBoard 订阅链接（https://…）"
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
            {importing ? '导入中…' : '导入'}
          </button>
        </div>
        <div className="bz-lbl" style={{ marginTop: 10 }}>
          支持 Clash YAML 订阅；链接仅保存在本地，不会上传。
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
