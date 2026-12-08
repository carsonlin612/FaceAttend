import { Avatar } from 'antd'

const PALETTES = [
  ['#6366F1', '#8B5CF6'],
  ['#0EA5E9', '#22D3EE'],
  ['#10B981', '#34D399'],
  ['#F59E0B', '#FBBF24'],
  ['#EC4899', '#F472B6'],
  ['#64748B', '#94A3B8'],
]

export default function EmployeeAvatar({
  name,
  src,
  size = 38,
}: {
  name: string
  src?: string | null
  size?: number
}) {
  const seed = [...(name || '?')].reduce((sum, char) => sum + char.charCodeAt(0), 0)
  const [from, to] = PALETTES[seed % PALETTES.length]
  const initial = name ? [...name].slice(-2).join('') : '?'
  const imageSrc = src
    ? src.startsWith('data:')
      ? src
      : `data:image/jpeg;base64,${src}`
    : undefined
  return (
    <Avatar
      size={size}
      src={imageSrc}
      style={{
        background: `linear-gradient(135deg, ${from}, ${to})`,
        fontSize: Math.max(11, Math.round(size * 0.32)),
        fontWeight: 700,
        flexShrink: 0,
      }}
    >
      {initial}
    </Avatar>
  )
}
