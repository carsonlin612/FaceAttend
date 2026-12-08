export default function StatusTag({
  status,
  label,
}: {
  status: string
  label?: string
}) {
  const text = label || status
  return (
    <span className={`status-pill status-${status}`}>
      <span className="status-dot" />
      {text}
    </span>
  )
}
