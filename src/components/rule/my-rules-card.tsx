import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useVerge } from '@/hooks/use-verge'
import { useProxiesData } from '@/providers/app-data-context'
import { showNotice } from '@/services/notice-service'
import {
  type BaizeUserRule,
  normalizeUserRuleInput,
} from '@/utils/user-rules'

type RuleKind = 'domain' | 'suffix' | 'ip'

const kindOf = (rule: BaizeUserRule): RuleKind =>
  rule.rule_type === 'DOMAIN'
    ? 'domain'
    : rule.rule_type === 'DOMAIN-SUFFIX'
      ? 'suffix'
      : 'ip'

interface Draft {
  uid: string | null
  kind: RuleKind
  value: string
  policy: string
}

const newUid = () =>
  `ur-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

export const MyRulesCard = () => {
  const { t } = useTranslation()
  const { verge, patchVerge } = useVerge()
  const { proxyView } = useProxiesData()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [invalid, setInvalid] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const rules = useMemo<BaizeUserRule[]>(
    () =>
      (verge?.baize_user_rules ?? []).map((rule) => ({
        uid: rule.uid,
        rule_type: rule.rule_type as BaizeUserRule['rule_type'],
        value: rule.value,
        policy: rule.policy,
        enabled: rule.enabled,
      })),
    [verge?.baize_user_rules],
  )

  const groupNames = useMemo(
    () =>
      (proxyView?.groups ?? [])
        .filter((group) => !group.hidden)
        .map((group) => group.name),
    [proxyView],
  )

  const save = async (next: BaizeUserRule[]) => {
    setSaving(true)
    try {
      await patchVerge({ baize_user_rules: next })
      showNotice.success('rules.baize.mySaved')
      return true
    } catch (err) {
      showNotice.error('rules.baize.mySaveFailed', {
        message: err instanceof Error ? err.message : String(err),
      })
      return false
    } finally {
      setSaving(false)
    }
  }

  const submitDraft = async () => {
    if (!draft) return
    const normalized = normalizeUserRuleInput(draft.kind, draft.value)
    if (!normalized) {
      setInvalid(true)
      return
    }
    const rule: BaizeUserRule = {
      uid: draft.uid ?? newUid(),
      rule_type: normalized.ruleType,
      value: normalized.value,
      policy: draft.policy,
      enabled:
        rules.find((item) => item.uid === draft.uid)?.enabled ?? true,
    }
    const next = draft.uid
      ? rules.map((item) => (item.uid === draft.uid ? rule : item))
      : [...rules, rule]
    if (await save(next)) setDraft(null)
  }

  const policyLabel = (policy: string) =>
    policy === 'DIRECT'
      ? t('rules.baize.myDirect')
      : policy === 'PROXY'
        ? t('rules.baize.myProxy')
        : policy

  const typeLabel = (rule: BaizeUserRule) =>
    rule.rule_type === 'DOMAIN'
      ? t('rules.baize.myDomain')
      : rule.rule_type === 'DOMAIN-SUFFIX'
        ? t('rules.baize.mySuffix')
        : t('rules.baize.myIp')

  return (
    <div className="bz-card">
      <div className="bz-row bz-row-between">
        <h3 style={{ margin: 0 }}>
          {t('rules.baize.myTitle')}{' '}
          <span className="bz-lbl">{t('rules.baize.myHint')}</span>
        </h3>
        <button
          className="bz-btn small"
          onClick={() => {
            setInvalid(false)
            setDraft({ uid: null, kind: 'suffix', value: '', policy: 'DIRECT' })
          }}
        >
          + {t('rules.baize.myAdd')}
        </button>
      </div>

      {rules.length === 0 ? (
        <div className="bz-empty">{t('rules.baize.myEmpty')}</div>
      ) : (
        <div style={{ marginTop: 8 }}>
          {rules.map((rule) => (
            <div
              className={`bz-rule${rule.enabled ? '' : ' bz-myrule-off'}`}
              key={rule.uid}
            >
              <span className="bz-rule-main">
                <span className="bz-tag">{typeLabel(rule)}</span> {rule.value}
                {' → '}
                {policyLabel(rule.policy)}
              </span>
              <span className="bz-row" style={{ gap: 8 }}>
                <button
                  className={`bz-switch${rule.enabled ? ' on' : ''}`}
                  aria-label={rule.value}
                  disabled={saving}
                  onClick={() =>
                    void save(
                      rules.map((item) =>
                        item.uid === rule.uid
                          ? { ...item, enabled: !item.enabled }
                          : item,
                      ),
                    )
                  }
                />
                <button
                  className="bz-btn ghost small"
                  onClick={() => {
                    setInvalid(false)
                    setDraft({
                      uid: rule.uid,
                      kind: kindOf(rule),
                      value: rule.value,
                      policy: rule.policy,
                    })
                  }}
                >
                  {t('rules.baize.myEdit')}
                </button>
                {confirmDelete === rule.uid ? (
                  <button
                    className="bz-btn danger small"
                    disabled={saving}
                    onClick={() => {
                      setConfirmDelete(null)
                      void save(rules.filter((item) => item.uid !== rule.uid))
                    }}
                  >
                    {t('rules.baize.myConfirmDelete')}
                  </button>
                ) : (
                  <button
                    className="bz-btn danger small"
                    onClick={() => setConfirmDelete(rule.uid)}
                  >
                    {t('rules.baize.myDelete')}
                  </button>
                )}
              </span>
            </div>
          ))}
        </div>
      )}

      {draft && (
        <div className="bz-modal-mask" onClick={() => setDraft(null)}>
          <div className="bz-modal" onClick={(e) => e.stopPropagation()}>
            <h3>
              {draft.uid
                ? t('rules.baize.myEditTitle')
                : t('rules.baize.myAddTitle')}
            </h3>
            <div className="bz-field">
              <label>{t('rules.baize.myType')}</label>
              <select
                className="bz-input"
                value={draft.kind}
                onChange={(e) =>
                  setDraft({ ...draft, kind: e.target.value as RuleKind })
                }
              >
                <option value="domain">{t('rules.baize.myDomain')}</option>
                <option value="suffix">{t('rules.baize.mySuffix')}</option>
                <option value="ip">{t('rules.baize.myIp')}</option>
              </select>
            </div>
            <div className="bz-field">
              <label>{t('rules.baize.myValue')}</label>
              <input
                className="bz-input"
                placeholder={t('rules.baize.myValuePlaceholder')}
                value={draft.value}
                autoFocus
                onChange={(e) => {
                  setInvalid(false)
                  setDraft({ ...draft, value: e.target.value })
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void submitDraft()
                }}
              />
              {invalid && (
                <div className="bz-err">{t('rules.baize.myInvalid')}</div>
              )}
            </div>
            <div className="bz-field">
              <label>{t('rules.baize.myPolicy')}</label>
              <select
                className="bz-input"
                value={draft.policy}
                onChange={(e) => setDraft({ ...draft, policy: e.target.value })}
              >
                <option value="DIRECT">{t('rules.baize.myDirect')}</option>
                <option value="PROXY">{t('rules.baize.myProxy')}</option>
                {groupNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
                {draft.policy !== 'DIRECT' &&
                  draft.policy !== 'PROXY' &&
                  !groupNames.includes(draft.policy) && (
                    <option value={draft.policy}>{draft.policy}</option>
                  )}
              </select>
            </div>
            <div className="bz-row" style={{ justifyContent: 'flex-end' }}>
              <button className="bz-btn ghost" onClick={() => setDraft(null)}>
                {t('rules.baize.myCancel')}
              </button>
              <button
                className="bz-btn"
                disabled={saving || !draft.value.trim()}
                onClick={() => void submitDraft()}
              >
                {t('rules.baize.mySave')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
