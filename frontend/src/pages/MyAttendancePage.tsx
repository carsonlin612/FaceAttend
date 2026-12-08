import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  App as AntApp,
  Button,
  Col,
  Empty,
  Row,
  Table,
  Tooltip,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import {
  CalendarOutlined,
  CheckCircleFilled,
  ClockCircleOutlined,
  MinusOutlined,
  ReloadOutlined,
  ScanOutlined,
  ThunderboltFilled,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { useNavigate } from 'react-router-dom'
import StatCard from '../components/StatCard'
import StatusTag from '../components/StatusTag'
import { attendanceApi } from '../api'
import { apiError } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { countUnit, dateFormat, useI18n } from '../i18n'
import type { AttendanceRecord } from '../types'

export default function MyAttendancePage() {
  const { user } = useAuth()
  const { message } = AntApp.useApp()
  const { t, lang } = useI18n()
  const navigate = useNavigate()
  const [records, setRecords] = useState<AttendanceRecord[]>([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setRecords(await attendanceApi.my(30))
    } catch (error) {
      message.error(apiError(error, '个人考勤加载失败'))
      setRecords([])
    } finally {
      setLoading(false)
    }
  }, [message])

  useEffect(() => {
    void load()
  }, [load])

  const stats = useMemo(() => {
    const late = records.filter(
      (record) => record.status === 'late' || record.status === 'late_and_early_leave',
    ).length
    const missingCheckout = records.filter(
      (record) => record.check_in_at && !record.check_out_at,
    ).length
    const checkIns = records
      .filter((record) => record.check_in_at)
      .map((record) => dayjs(record.check_in_at))
    const average = checkIns.length
      ? checkIns.reduce((sum, time) => sum + time.hour() * 60 + time.minute(), 0) / checkIns.length
      : null
    return {
      days: records.length,
      late,
      missingCheckout,
      average: average
        ? `${String(Math.floor(average / 60)).padStart(2, '0')}:${String(
            Math.round(average % 60),
          ).padStart(2, '0')}`
        : '—',
    }
  }, [records])

  const columns: ColumnsType<AttendanceRecord> = [
    {
      title: t('日期'),
      dataIndex: 'work_date',
      key: 'work_date',
      width: 130,
      render: (value: string) => (
        <div>
          <div className="cell-name">
            {dayjs(value).format(dateFormat('MM月DD日', 'MMM D'))}
          </div>
          <div className="cell-sub">{dayjs(value).format('dddd')}</div>
        </div>
      ),
    },
    {
      title: t('签到时间'),
      dataIndex: 'check_in_at',
      key: 'check_in_at',
      width: 130,
      render: (value: string | null, row) =>
        value ? (
          <span
            className={`mono-text ${
              row.status === 'late' || row.status === 'late_and_early_leave'
                ? 'text-warning'
                : ''
            }`}
          >
            {dayjs(value).format('HH:mm:ss')}
          </span>
        ) : (
          <span className="muted-text">—</span>
        ),
    },
    {
      title: t('签退时间'),
      dataIndex: 'check_out_at',
      key: 'check_out_at',
      width: 130,
      render: (value: string | null) =>
        value ? (
          <span className="mono-text">{dayjs(value).format('HH:mm:ss')}</span>
        ) : (
          <span className="muted-text">—</span>
        ),
    },
    {
      title: t('考勤状态'),
      dataIndex: 'status',
      key: 'status',
      width: 130,
      render: (value: string, row) => <StatusTag status={value} label={row.status_label} />,
    },
    {
      title: t('识别置信度'),
      dataIndex: 'confidence',
      key: 'confidence',
      width: 150,
      render: (value: number) => (
        <div className="confidence-cell">
          <div className="confidence-bar">
            <span style={{ width: `${Math.max(2, Math.min(100, value))}%` }} />
          </div>
          <span className="confidence-text">{value.toFixed(1)}%</span>
        </div>
      ),
    },
    {
      title: t('活体'),
      dataIndex: 'liveness_passed',
      key: 'liveness_passed',
      width: 90,
      align: 'center',
      render: (value: boolean) =>
        value ? (
          <Tooltip title={t('活体检测通过')}>
            <CheckCircleFilled style={{ color: '#10B981', fontSize: 16 }} />
          </Tooltip>
        ) : (
          <Tooltip title={t('未进行活体检测')}>
            <MinusOutlined style={{ color: '#CBD5E1' }} />
          </Tooltip>
        ),
    },
  ]

  return (
    <div className="my-attendance-page">
      <div className="welcome-card">
        <div className="welcome-glow" />
        <div className="welcome-copy">
          <div className="welcome-eyebrow">
            <ScanOutlined /> {t('员工自助中心')}
          </div>
          <h2>{t('你好，{name}', { name: user?.employee_name || user?.username || '' })}</h2>
          <p>
            {user?.department_name ? `${user.department_name} · ` : ''}
            {t('{date}，今天也要准时打卡。', {
              date: dayjs().format(
                dateFormat('YYYY年M月D日 dddd', 'MMMM D, YYYY, dddd'),
              ),
            })}
          </p>
        </div>
        <Button
          type="primary"
          size="large"
          icon={<ThunderboltFilled />}
          className="welcome-cta"
          onClick={() => navigate('/kiosk')}
        >
          {t('去刷脸打卡')}
        </Button>
      </div>

      <Row gutter={[18, 18]}>
        <Col xs={12} xl={6}>
          <StatCard
            label={t('近 30 天出勤')}
            value={stats.days}
            suffix={countUnit(lang, stats.days, '天', 'day', 'days')}
            icon={<CalendarOutlined />}
            tone="indigo"
            hint={t('已有考勤记录的工作日')}
          />
        </Col>
        <Col xs={12} xl={6}>
          <StatCard
            label={t('迟到次数')}
            value={stats.late}
            suffix={countUnit(lang, stats.late, '次', 'time', 'times')}
            icon={<ClockCircleOutlined />}
            tone="amber"
            hint={t('超过上班时间与宽限')}
          />
        </Col>
        <Col xs={12} xl={6}>
          <StatCard
            label={t('平均签到时间')}
            value={stats.average}
            icon={<ScanOutlined />}
            tone="green"
            hint={t('不含未签到日期')}
          />
        </Col>
        <Col xs={12} xl={6}>
          <StatCard
            label={t('未签退')}
            value={stats.missingCheckout}
            suffix={countUnit(lang, stats.missingCheckout, '次', 'time', 'times')}
            icon={<MinusOutlined />}
            tone="rose"
            hint={t('记得下班也要刷脸')}
          />
        </Col>
      </Row>

      <div className="panel table-panel">
        <div className="panel-head">
          <div>
            <h3>{t('我的考勤记录')}</h3>
            <p>{t('最近 30 条 · 签到与签退时间均来自刷脸记录')}</p>
          </div>
          <Button icon={<ReloadOutlined />} onClick={() => load()} loading={loading}>
            {t('刷新')}
          </Button>
        </div>
        <Table
          rowKey="id"
          columns={columns}
          dataSource={records}
          loading={loading}
          scroll={{ x: 860 }}
          locale={{
            emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('还没有考勤记录')} />,
          }}
          pagination={{ pageSize: 10, showTotal: (count) => t('共 {count} 条', { count }) }}
        />
      </div>
    </div>
  )
}
