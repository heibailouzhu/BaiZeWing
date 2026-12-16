import type { ReactNode } from 'react'

/** 原型开关：44x24 胶囊 */
export const BzSwitch = (props: {
  checked: boolean
  disabled?: boolean
  onChange: (value: boolean) => void
  title?: string
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={props.checked}
    title={props.title}
    disabled={props.disabled}
    className={`bz-switch${props.checked ? ' on' : ''}`}
    onClick={() => props.onChange(!props.checked)}
  />
)

export const BzCard = (props: {
  title?: ReactNode
  children: ReactNode
  style?: React.CSSProperties
}) => (
  <div className="bz-card" style={props.style}>
    {props.title ? <h3>{props.title}</h3> : null}
    {props.children}
  </div>
)

export const BzSetRow = (props: {
  title: string
  desc?: string
  children: ReactNode
}) => (
  <div className="bz-setrow">
    <div>
      <div className="bz-set-t">{props.title}</div>
      {props.desc ? <div className="bz-set-d">{props.desc}</div> : null}
    </div>
    {props.children}
  </div>
)
