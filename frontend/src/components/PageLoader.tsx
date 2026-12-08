import { Spin } from 'antd'
import BrandMark from './BrandMark'
import { useI18n } from '../i18n'

export default function PageLoader({ label }: { label?: string }) {
  const { t } = useI18n()
  return (
    <div className="page-loader">
      <BrandMark size={48} />
      <Spin size="large" />
      <span>{label ?? t('正在加载数据…')}</span>
    </div>
  )
}
