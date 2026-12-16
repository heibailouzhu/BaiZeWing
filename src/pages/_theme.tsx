import getSystem from '@/utils/get-system'
const OS = getSystem()

const fontFamily = `-apple-system, BlinkMacSystemFont,"PingFang SC","Microsoft YaHei UI", "Microsoft YaHei", Roboto, "Helvetica Neue", Arial, sans-serif, "Apple Color Emoji"${
  OS === 'windows' ? ', twemoji mozilla' : ''
}`

// 浅色（原型深色的对应浅版）
export const defaultTheme = {
  primary_color: '#4a7bf5',
  secondary_color: '#8a5cf0',
  primary_text: '#1a2236',
  secondary_text: '#64708c',
  info_color: '#4a7bf5',
  error_color: '#e5484d',
  warning_color: '#e09500',
  success_color: '#1db866',
  background_color: '#eef1f8',
  font_family: fontFamily,
}

// 深色（原型原色：bg #0f1420 / panel #161d2e / accent #5b8cff）
export const defaultDarkTheme = {
  ...defaultTheme,
  primary_color: '#5b8cff',
  secondary_color: '#9b6bff',
  primary_text: '#e8ecf5',
  background_color: '#0f1420',
  secondary_text: '#8b96b3',
  info_color: '#5b8cff',
  error_color: '#ff5d5d',
  warning_color: '#ffb224',
  success_color: '#3ddc84',
}
