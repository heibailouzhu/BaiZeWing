import { describe, expect, it } from 'vitest'

import { normalizeDomain, normalizeUserRuleInput } from './user-rules'

describe('normalizeDomain', () => {
  it('strips scheme, path, port and wildcard', () => {
    expect(normalizeDomain('https://*.Example.COM:8443/a/b?x=1')).toBe(
      'example.com',
    )
    expect(normalizeDomain('.example.com')).toBe('example.com')
  })
})

describe('normalizeUserRuleInput', () => {
  it('builds domain and suffix rules', () => {
    expect(normalizeUserRuleInput('domain', 'https://a.example.com/x')).toEqual(
      { ruleType: 'DOMAIN', value: 'a.example.com' },
    )
    expect(normalizeUserRuleInput('suffix', 'example.com')).toEqual({
      ruleType: 'DOMAIN-SUFFIX',
      value: 'example.com',
    })
    expect(normalizeUserRuleInput('domain', 'not a domain')).toBeNull()
  })

  it('adds host masks to bare IPs and keeps CIDRs', () => {
    expect(normalizeUserRuleInput('ip', '1.2.3.4')).toEqual({
      ruleType: 'IP-CIDR',
      value: '1.2.3.4/32',
    })
    expect(normalizeUserRuleInput('ip', '2001:db8::1')).toEqual({
      ruleType: 'IP-CIDR6',
      value: '2001:db8::1/128',
    })
    expect(normalizeUserRuleInput('ip', '10.0.0.0/8')).toEqual({
      ruleType: 'IP-CIDR',
      value: '10.0.0.0/8',
    })
    expect(normalizeUserRuleInput('ip', '999.1.1.1')).toBeNull()
    expect(normalizeUserRuleInput('ip', '10.0.0.0/33')).toBeNull()
  })
})
