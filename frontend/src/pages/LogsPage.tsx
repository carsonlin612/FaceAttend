import { useCallback, useEffect, useState } from 'react'
import {
  App as AntApp,
  Button,
  Empty,
  Select,
  Table,
  Tag,
  Tooltip,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import {
  CheckCircleFilled,
  CloseCircleOutlined,
  ReloadOutlined,
  SafetyCertificateFilled,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { recognitionApi } from '../api'
import { apiError } from '../api/client'
import { recognitionResultText, useI18n } from '../i18n'
import type { RecognitionLog } from '../types'

const RESULT_META: Record<
  string,
  { color: string; label: string; className: string }
> = {
  success: { color: 'green', label: '识别成功', className: 'success' },
  duplicate: { color: 'blue', label: '重复打卡', className: 'duplicate' },
  unknown: { color: 'orange', label: '陌生人', className: 'unknown' },
  spoof: { color: 'red', label: '活体拦截', className: 'spoof' },
  error: { color: 'default', label: '识别异常', className: 'error' },
}

export default function LogsPage() {
  const { message } = AntApp.useApp()
  const { t } = useI18n()
  const [logs, setLogs] = useState<RecognitionLog[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [result, setResult] = useState<string | undefined>()
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(15)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await recognitionApi.logs({ result, page, page_size: pageSize })
      setLogs(data.items)
      setTotal(data.total)
    } catch (error) {
      message.error(apiError(error, '识别日志加载失败'))
      setLogs([])
    } finally {
      setLoading(false)
    }
  }, [result, page, pageSize, message])

  useEffect(() => {
    void load()
  }, [load])

  const columns: ColumnsType<RecognitionLog> = [
    {
      title: t('时间'),
      dataIndex: 'created_at',
      key: 'created_at',
      width: 180,
      render: (value: string) => (
        <span className="mono-text">{dayjs(value).format('YYYY-MM-DD HH:mm:ss')}</span>
      ),
    },
    {
      title: t('识别对象'),
      dataIndex: 'predicted_name',
      key: 'predicted_name',
      width: 180,
      render: (value: string | null) => (
        <div className="cell-employee">
          <div className="log-avatar">{value ? [...value][0] : '?'}</div>
          <span>{value || t('未知人员')}</span>
        </div>
      ),
    },
    {
      title: t('识别结果'),
      dataIndex: 'result',
      key: 'result',
      width: 130,
      render: (value: string, row) => {
        const meta = RESULT_META[value] || RESULT_META.error
        return (
          <Tag color={meta.color} bordered={false}>
            {recognitionResultText(value, row.result_label || meta.label)}
          </Tag>
        )
      },
    },
    {
      title: t('置信度'),
      dataIndex: 'confidence',
      key: 'confidence',
      width: 170,
      render: (value: number) => (
        <div className="confidence-cell">
          <div className="confidence-bar">
            <span style={{ width: `${Math.max(2, Math.min(100, value))}%` }} />
          </div>
          <span className="confidence-text">
            {value > 0 ? `${value.toFixed(1)}%` : '—'}
          </span>
        </div>
      ),
    },
    {
      title: t('特征距离'),
      dataIndex: 'distance',
      key: 'distance',
      width: 110,
      render: (value: number) => <span className="mono-text">{value.toFixed(3)}</span>,
    },
    {
      title: t('活体检测'),
      dataIndex: 'liveness_passed',
      key: 'liveness_passed',
      width: 110,
      align: 'center',
      render: (value: boolean) =>
        value ? (
          <Tooltip title={t('眨眼活体检测通过')}>
            <span className="liveness-pass">
              <CheckCircleFilled /> {t('通过')}
            </span>
          </Tooltip>
        ) : (
          <span className="liveness-fail">
            <CloseCircleOutlined /> {t('未通过')}
          </span>
        ),
    },
    {
      title: t('来源 IP'),
      dataIndex: 'ip',
      key: 'ip',
      width: 130,
      render: (value: string | null) => <span className="mono-text">{value || '—'}</span>,
    },
  ]

  return (
    <div className="logs-page">
      <div className="section-heading">
        <div>
          <h2 className="section-title">{t('识别审计日志')}</h2>
          <p className="section-subtitle">
            {t('共 {count} 条记录 · 包含成功、陌生人、重复与活体拦截事件', { count: total })}
          </p>
        </div>
        <Button icon={<ReloadOutlined />} onClick={() => load()} loading={loading}>
          {t('刷新日志')}
        </Button>
      </div>

      <div className="panel filter-panel">
        <div className="filter-controls">
          <Select
            placeholder={t('全部结果')}
            allowClear
            style={{ width: 170 }}
            value={result}
            onChange={(value) => {
              setResult(value)
              setPage(1)
            }}
            options={Object.entries(RESULT_META).map(([value, meta]) => ({
              value,
              label: t(meta.label),
            }))}
          />
          <Tag bordered={false} className="soft-tag">
            <SafetyCertificateFilled /> {t('日志仅管理员可见')}
          </Tag>
        </div>
      </div>

      <div className="panel table-panel">
        <Table
          rowKey="id"
          columns={columns}
          dataSource={logs}
          loading={loading}
          scroll={{ x: 1040 }}
          locale={{
            emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('暂无识别日志')} />,
          }}
          pagination={{
            current: page,
            pageSize,
            total,
            showSizeChanger: true,
            pageSizeOptions: [15, 30, 50],
            showTotal: (count) => t('共 {count} 条', { count }),
            onChange: (nextPage, nextSize) => {
              setPage(nextPage)
              setPageSize(nextSize)
            },
          }}
        />
      </div>
    </div>
  )
}
