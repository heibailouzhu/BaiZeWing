import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { MyRulesCard } from '@/components/rule/my-rules-card'
import { useVisibility } from '@/hooks/use-visibility'
import { useAppRefreshers, useRulesData } from '@/providers/app-data-context'

const ruleType = (r: { type: unknown }) =>
  typeof r.type === 'string'
    ? r.type
    : ((r.type as { Unknown?: string })?.Unknown ?? 'Unknown')

const RulesPage = () => {
  const { t } = useTranslation()
  const { rules = [], ruleProviders } = useRulesData()
  const { refreshRules, refreshRuleProviders } = useAppRefreshers()
  const pageVisible = useVisibility()
  const [keyword, setKeyword] = useState('')

  useEffect(() => {
    refreshRules()
    refreshRuleProviders()
  }, [refreshRules, refreshRuleProviders, pageVisible])

  // 摘要：按 规则类型+策略 聚合条数（原型 rule 行）
  const summary = useMemo(() => {
    const map = new Map<
      string,
      { label: string; proxy: string; count: number }
    >()
    for (const r of rules) {
      const type = ruleType(r)
      const key = `${type}|${r.proxy}`
      const entry = map.get(key) ?? {
        label: type,
        proxy: r.proxy,
        count: 0,
      }
      entry.count += 1
      map.set(key, entry)
    }
    return [...map.values()].sort((a, b) => b.count - a.count)
  }, [rules])

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    if (!kw) return []
    return rules
      .filter(
        (r) =>
          (r.payload ?? '').toLowerCase().includes(kw) ||
          ruleType(r).toLowerCase().includes(kw) ||
          r.proxy.toLowerCase().includes(kw),
      )
      .slice(0, 200)
  }, [rules, keyword])

  const providers = Object.values(ruleProviders ?? {}).filter(Boolean)

  return (
    <div className="bz-page">
      <MyRulesCard />
      <div className="bz-card">
        <h3>
          {t('rules.baize.active')}{' '}
          <span className="bz-lbl">
            {t('rules.baize.summary', { total: rules.length.toLocaleString() })}
          </span>
        </h3>
        {summary.length === 0 ? (
          <div className="bz-empty">{t('rules.baize.empty')}</div>
        ) : (
          summary.map((s) => (
            <div className="bz-rule" key={`${s.label}-${s.proxy}`}>
              <span className="bz-rule-main">{s.label}</span>
              <span>
                {s.proxy} ·{' '}
                {t('rules.baize.count', { n: s.count.toLocaleString() })}
              </span>
            </div>
          ))
        )}
        <div className="bz-row" style={{ marginTop: 14 }}>
          <input
            className="bz-input"
            placeholder={t('rules.baize.searchPlaceholder')}
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
        </div>
        {keyword.trim() && (
          <div style={{ marginTop: 8 }}>
            {filtered.length === 0 ? (
              <div className="bz-empty">{t('rules.baize.noMatch')}</div>
            ) : (
              filtered.map((r, i) => (
                <div className="bz-rule" key={i}>
                  <span className="bz-rule-main">
                    {ruleType(r)}
                    {r.payload ? `, ${r.payload}` : ''}
                  </span>
                  <span>{r.proxy}</span>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      <div className="bz-card">
        <h3>{t('rules.baize.source')}</h3>
        {providers.length === 0 ? (
          <div className="bz-meta">
            <span>
              {t('rules.baize.ruleSet')} <b>{t('rules.baize.ruleSetValue')}</b>
            </span>
            <span>
              {t('rules.baize.update')} <b>{t('rules.baize.updateValue')}</b>
            </span>
          </div>
        ) : (
          providers.map((p) => (
            <div className="bz-rule" key={p!.name}>
              <span className="bz-rule-main">{p!.name}</span>
              <span>
                {typeof p!.behavior === 'string' ? p!.behavior : ''} ·{' '}
                {t('rules.baize.count', { n: p!.ruleCount.toLocaleString() })}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

export default RulesPage
