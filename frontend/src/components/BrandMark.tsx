import { ScanOutlined } from '@ant-design/icons'

export default function BrandMark({
  size = 42,
  className = '',
}: {
  size?: number
  className?: string
}) {
  return (
    <div
      className={`brand-mark ${className}`}
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.3) }}
    >
      <ScanOutlined style={{ fontSize: Math.round(size * 0.52) }} />
    </div>
  )
}
