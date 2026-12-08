import { Spin } from 'antd'
import BrandMark from './BrandMark'

export default function PageLoader({ label = '正在加载数据…' }: { label?: string }) {
  return (
    <div className="page-loader">
      <BrandMark size={48} />
      <Spin size="large" />
      <span>{label}</span>
    </div>
  )
}
