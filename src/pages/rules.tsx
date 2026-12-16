import { useEffect, useMemo, useState } from 'react'

import { useVisibility } from '@/hooks/use-visibility'
import { useAppRefreshers, useRulesData } from '@/providers/app-data-context'

const ruleType = (r: { type: unknown }) =>
  typeof r.type === 'string'
    ? r.type
    : ((r.type as { Unknown?: string })?.Unknown ?? 'Unknown')

const RulesPage = () => {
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
    const map = new Map<string, { label: string; proxy: string; count: number }>()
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
      <div className="bz-card">
        <h3>
          生效规则{' '}
          <span className="bz-lbl">
            （共 {rules.length.toLocaleString()} 条 · 大陆直连 / 其余代理）
          </span>
        </h3>
        {summary.length === 0 ? (
          <div className="bz-empty">暂无生效规则，导入订阅后显示</div>
        ) : (
          summary.map((s) => (
            <div className="bz-rule" key={`${s.label}-${s.proxy}`}>
              <span className="bz-rule-main">{s.label}</span>
              <span>
                {s.proxy} · {s.count.toLocaleString()} 条
              </span>
            </div>
          ))
        )}
        <div className="bz-row" style={{ marginTop: 14 }}>
          <input
            className="bz-input"
            placeholder="搜索规则（域名 / 类型 / 策略）"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
        </div>
        {keyword.trim() && (
          <div style={{ marginTop: 8 }}>
            {filtered.length === 0 ? (
              <div className="bz-empty">没有匹配的规则</div>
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
        <h3>规则来源</h3>
        {providers.length === 0 ? (
          <div className="bz-meta">
            <span>
              规则集 <b>订阅内置规则 + 白泽之翼默认直连规则</b>
            </span>
            <span>
              更新 <b>随订阅更新</b>
            </span>
          </div>
        ) : (
          providers.map((p) => (
            <div className="bz-rule" key={p!.name}>
              <span className="bz-rule-main">{p!.name}</span>
              <span>
                {typeof p!.behavior === 'string' ? p!.behavior : ''} · {p!.ruleCount.toLocaleString()} 条
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

export default RulesPage
