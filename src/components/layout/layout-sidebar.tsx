import { getVersion } from '@tauri-apps/api/app'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink } from 'react-router'

import logoUrl from '@/assets/image/baizewing-logo.png'
import { useClash } from '@/hooks/use-clash'
import { navItems } from '@/pages/_navigation'

import { UpdateButton } from './update-button'

/** 白泽侧边栏（按原型）：品牌区 + 五项导航 + 底部版本/归因 */
export const LayoutSidebar = () => {
  const { t } = useTranslation()
  const { version: coreVersion } = useClash()
  const [appVersion, setAppVersion] = useState('')

  useEffect(() => {
    getVersion()
      .then(setAppVersion)
      .catch(() => {})
  }, [])

  return (
    <aside className="bz-side">
      <div className="bz-brand" data-tauri-drag-region="true">
        {/* logo 图片位：src/assets/image/baizewing-logo.png（新图标覆盖此文件即可） */}
        <img className="bz-logo" src={logoUrl} alt={t('layout.baize.brand')} />
        <div>
          <b>{t('layout.baize.brand')}</b>
          <small>{appVersion ? `v${appVersion} · mihomo` : 'mihomo'}</small>
        </div>
        <UpdateButton className="the-newbtn" />
      </div>

      <nav className="bz-nav">
        {navItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === '/'}
            className={({ isActive }) => (isActive ? 'on' : undefined)}
          >
            <span>{item.icon}</span>
            {t(item.label)}
          </NavLink>
        ))}
      </nav>

      <div className="bz-ver">
        {t('layout.baize.core', { version: coreVersion || '-' })}
        <br />
        {t('layout.baize.forkFrom')}
      </div>
    </aside>
  )
}
