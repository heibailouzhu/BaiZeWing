import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useClashLog } from '@/hooks/use-clash-log'
import { useLogData } from '@/hooks/use-log-data'
import { exportDiagnostic } from '@/services/diagnostic'

const levelClass = (type: string) => {
  const t = type.toLowerCase()
  if (t.includes('err') || t.includes('fatal')) return 'bz-log-err'
  if (t.includes('warn')) return 'bz-log-warn'
  if (t.includes('info')) return 'bz-log-inf'
  return ''
}

const LogPage = () => {
  const { t } = useTranslation()
  const [clashLog, setClashLog] = useClashLog()
  const enableLog = clashLog.enable
  const logState = clashLog.logFilter
  const [keyword, setKeyword] = useState('')
  const boxRef = useRef<HTMLDivElement>(null)
  const nearBottomRef = useRef(true)

  const {
    response: { data: logData },
    refreshGetClashLog,
  } = useLogData()

  const filteredLogs = useMemo(() => {
    if (!logData?.length) return []
    const kw = keyword.trim().toLowerCase()
    return logData.filter((data) => {
      if (logState !== 'all' && !data.type.includes(logState)) return false
      if (!kw) return true
      return `${data.time || ''} ${data.type} ${data.payload}`
        .toLowerCase()
        .includes(kw)
    })
  }, [logData, logState, keyword])

  useEffect(() => {
    const el = boxRef.current
    if (el && nearBottomRef.current) {
      el.scrollTop = el.scrollHeight
    }
  }, [filteredLogs.length])

  return (
    <div className="bz-page">
      <div className="bz-card">
        <div className="bz-row bz-row-between">
          <h3 style={{ margin: 0 }}>{t('logs.baize.title')}</h3>
          <div className="bz-row">
            <button
              type="button"
              className="bz-btn ghost small"
              onClick={() =>
                setClashLog((pre) => ({ ...pre!, enable: !enableLog }))
              }
            >
              {enableLog ? t('logs.baize.pause') : t('logs.baize.resume')}
            </button>
            <button
              type="button"
              className="bz-btn ghost small"
              onClick={() => refreshGetClashLog(true)}
            >
              {t('shared.actions.clear')}
            </button>
            <button
              type="button"
              className="bz-btn ghost"
              onClick={() => void exportDiagnostic()}
            >
              📦 {t('logs.actions.exportDiagnostic')}
            </button>
          </div>
        </div>
        <div className="bz-row" style={{ margin: '12px 0' }}>
          <select
            className="bz-input"
            style={{ flex: '0 0 140px' }}
            value={logState}
            onChange={(e) =>
              setClashLog((pre) => ({
                ...pre!,
                logFilter: e.target.value as LogFilter,
              }))
            }
          >
            <option value="all">{t('shared.filters.logLevels.all')}</option>
            <option value="debug">{t('shared.filters.logLevels.debug')}</option>
            <option value="info">{t('shared.filters.logLevels.info')}</option>
            <option value="warn">{t('shared.filters.logLevels.warn')}</option>
            <option value="err">{t('shared.filters.logLevels.error')}</option>
          </select>
          <input
            className="bz-input"
            placeholder={t('logs.baize.searchPlaceholder')}
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
        </div>
        <div
          className="bz-logbox"
          ref={boxRef}
          onScroll={(e) => {
            const el = e.currentTarget
            nearBottomRef.current =
              el.scrollHeight - el.scrollTop - el.clientHeight <= 40
          }}
        >
          {filteredLogs.length === 0 ? (
            <div className="bz-log-t">{t('logs.baize.empty')}</div>
          ) : (
            filteredLogs.map((log, i) => (
              <div key={i}>
                <span className="bz-log-t">
                  [{log.time || ''}] [{log.type}]
                </span>{' '}
                <span className={levelClass(log.type)}>{log.payload}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}

export default LogPage
