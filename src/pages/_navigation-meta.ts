// 白泽五页导航（按原型）：代理为默认页，占根路由，
// 旧 start_page 的 "/" 与 "/home" 都会落到代理页。
export const navigationItems = {
  proxies: {
    label: 'layout.components.navigation.tabs.proxies',
    path: '/',
  },
  profiles: {
    label: 'layout.components.navigation.tabs.profiles',
    path: '/profile',
  },
  rules: { label: 'layout.components.navigation.tabs.rules', path: '/rules' },
  logs: { label: 'layout.components.navigation.tabs.logs', path: '/logs' },
  settings: {
    label: 'layout.components.navigation.tabs.settings',
    path: '/settings',
  },
} as const
