import { useI18n } from '../i18n'

export default function StatusTag({
  status,
  label,
}: {
  status: string
  label?: string
}) {
  const { t } = useI18n()
  const key =
    {
      present: '正常',
      late: '迟到',
      early_leave: '早退',
      late_and_early_leave: '迟到且早退',
      absent: '缺勤',
      active: '在职',
      inactive: '已停用',
    }[status] ?? label ?? status
  const text = t(key)
  return (
    <span className={`status-pill status-${status}`}>
      <span className="status-dot" />
      {text}
    </span>
  )
}
