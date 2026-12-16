import type { ComponentType } from 'react'

import { navigationItems } from './_navigation-meta'
import LogsPage from './logs'
import ProfilePage from './profiles'
import ProxyPage from './proxies'
import RulesPage from './rules'
import SettingPage from './settings'

type NavigationItem = {
  label: (typeof navigationItems)[keyof typeof navigationItems]['label']
  path: string
  icon: string
  Component: ComponentType
}

// 原型导航图标：🌐 代理 / 🔗 订阅 / 📋 规则 / 🧾 日志 / ⚙️ 设置
export const navItems: NavigationItem[] = [
  { ...navigationItems.proxies, icon: '🌐', Component: ProxyPage },
  { ...navigationItems.profiles, icon: '🔗', Component: ProfilePage },
  { ...navigationItems.rules, icon: '📋', Component: RulesPage },
  { ...navigationItems.logs, icon: '🧾', Component: LogsPage },
  { ...navigationItems.settings, icon: '⚙️', Component: SettingPage },
]
