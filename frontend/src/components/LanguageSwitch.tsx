import { Segmented } from 'antd'
import { useI18n } from '../i18n'

export default function LanguageSwitch({ className = '' }: { className?: string }) {
  const { lang, setLang, t } = useI18n()
  return (
    <div
      className={`lang-switch ${className}`.trim()}
      title={t('切换语言')}
      aria-label={t('切换语言')}
    >
      <Segmented
        size="small"
        value={lang}
        onChange={(value) => setLang(value as 'zh' | 'en')}
        options={[
          { label: '中文', value: 'zh' },
          { label: 'EN', value: 'en' },
        ]}
      />
    </div>
  )
}
