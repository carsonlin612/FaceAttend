import { useCallback, useEffect, useState } from 'react'
import {
  App as AntApp,
  Alert,
  Button,
  Col,
  Empty,
  Row,
  Skeleton,
  Table,
  Tag,
} from 'antd'
import {
  CheckCircleFilled,
  CheckCircleOutlined,
  ClockCircleOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  StopOutlined,
  TeamOutlined,
  WarningOutlined,
} from '@ant-design/icons'
import ReactECharts from 'echarts-for-react'
import dayjs from 'dayjs'
import StatCard from '../components/StatCard'
import EmployeeAvatar from '../components/EmployeeAvatar'
import StatusTag from '../components/StatusTag'
import { dashboardApi } from '../api'
import { apiError } from '../api/client'
import { countUnit, dateFormat, recognitionResultText, useI18n } from '../i18n'
import type { DashboardData, RecentLog, RecentRecord } from '../types'

const CHART_FONT =
  'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif'

function logTone(result: string): { className: string; icon: React.ReactNode } {
  if (result === 'success')
    return { className: 'log-success', icon: <CheckCircleFilled /> }
  if (result === 'duplicate') return { className: 'log-duplicate', icon: <CheckCircleFilled /> }
  if (result === 'spoof') return { className: 'log-spoof', icon: <WarningOutlined /> }
  if (result === 'error') return { className: 'log-error', icon: <WarningOutlined /> }
  return { className: 'log-unknown', icon: <WarningOutlined /> }
}

export default function DashboardPage() {
  const { message } = AntApp.useApp()
  const { lang, t } = useI18n()
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true)
      else setLoading(true)
      setError(null)
      try {
        const response = await dashboardApi.summary(7)
        setData(response)
      } catch (err) {
        const text = apiError(err)
        setError(text)
        if (silent) message.error(text)
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [message],
  )

  useEffect(() => {
    void load()
  }, [load])

  if (loading && !data) {
    return (
      <div className="dashboard-skeleton">
        <Row gutter={[18, 18]}>
          {[0, 1, 2, 3].map((key) => (
            <Col xs={24} sm={12} xl={6} key={key}>
              <div className="panel" style={{ padding: 24 }}>
                <Skeleton active paragraph={{ rows: 2 }} title={false} />
              </div>
            </Col>
          ))}
        </Row>
        <div className="panel" style={{ padding: 24, marginTop: 18 }}>
          <Skeleton active paragraph={{ rows: 8 }} />
        </div>
      </div>
    )
  }

  if (error && !data) {
    return (
      <Alert
        type="error"
        showIcon
        message={t('仪表盘数据加载失败')}
        description={error}
        action={
          <Button size="small" onClick={() => load()}>
            {t('重试')}
          </Button>
        }
      />
    )
  }

  if (!data) return null

  const { summary, trend, departments, recent_records, recent_logs } = data
  const totalFaces = departments.reduce((sum, item) => sum + item.value, 0)

  const trendOption = {
    textStyle: { fontFamily: CHART_FONT },
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(15, 23, 42, 0.92)',
      borderWidth: 0,
      textStyle: { color: '#F8FAFC', fontSize: 12 },
      axisPointer: { type: 'line', lineStyle: { color: '#CBD5E1', type: 'dashed' } },
    },
    legend: {
      data: [t('出勤人数'), t('迟到人数')],
      right: 8,
      top: 0,
      icon: 'roundRect',
      itemWidth: 10,
      itemHeight: 10,
      textStyle: { color: '#64748B', fontSize: 12 },
    },
    grid: { left: 8, right: 16, top: 44, bottom: 8, containLabel: true },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: trend.map((point) => dayjs(point.date).format('MM-DD')),
      axisLine: { lineStyle: { color: '#E2E8F0' } },
      axisTick: { show: false },
      axisLabel: { color: '#94A3B8', fontSize: 11 },
    },
    yAxis: {
      type: 'value',
      minInterval: 1,
      splitLine: { lineStyle: { color: '#EEF2F7', type: 'dashed' } },
      axisLabel: { color: '#94A3B8', fontSize: 11 },
    },
    series: [
      {
        name: t('出勤人数'),
        type: 'line',
        smooth: true,
        symbol: 'circle',
        symbolSize: 7,
        data: trend.map((point) => point.present),
        lineStyle: { width: 3, color: '#4F46E5' },
        itemStyle: { color: '#4F46E5', borderWidth: 2, borderColor: '#fff' },
        areaStyle: {
          color: {
            type: 'linear',
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: 'rgba(79,70,229,0.22)' },
              { offset: 1, color: 'rgba(79,70,229,0.01)' },
            ],
          },
        },
      },
      {
        name: t('迟到人数'),
        type: 'line',
        smooth: true,
        symbol: 'circle',
        symbolSize: 6,
        data: trend.map((point) => point.late),
        lineStyle: { width: 2, color: '#F59E0B' },
        itemStyle: { color: '#F59E0B', borderWidth: 2, borderColor: '#fff' },
      },
    ],
  }

  const pieOption = {
    textStyle: { fontFamily: CHART_FONT },
    color: ['#4F46E5', '#8B5CF6', '#22D3EE', '#10B981', '#F59E0B', '#F472B6'],
    tooltip: {
      trigger: 'item',
      backgroundColor: 'rgba(15, 23, 42, 0.92)',
      borderWidth: 0,
      textStyle: { color: '#F8FAFC', fontSize: 12 },
      formatter: lang === 'zh' ? '{b}<br/>{c} 人 · {d}%' : '{b}<br/>{c} people · {d}%',
    },
    legend: {
      bottom: 0,
      left: 'center',
      icon: 'circle',
      itemWidth: 8,
      itemHeight: 8,
      textStyle: { color: '#64748B', fontSize: 11 },
    },
    series: [
      {
        type: 'pie',
        radius: ['58%', '78%'],
        center: ['50%', '44%'],
        avoidLabelOverlap: true,
        itemStyle: { borderColor: '#fff', borderWidth: 3, borderRadius: 6 },
        label: { show: false },
        emphasis: { scale: true, scaleSize: 6 },
        data: departments.map((item) => ({
          name: item.name === '未分配部门' ? t('未分配部门') : item.name,
          value: item.value,
        })),
      },
    ],
    graphic: [
      {
        type: 'text',
        left: 'center',
        top: '36%',
        style: {
          text: String(totalFaces),
          fontSize: 30,
          fontWeight: 700,
          fill: '#1E293B',
          textAlign: 'center',
          fontFamily: CHART_FONT,
        },
      },
      {
        type: 'text',
        left: 'center',
        top: '50%',
        style: {
          text: t('在职员工'),
          fontSize: 12,
          fill: '#94A3B8',
          textAlign: 'center',
          fontFamily: CHART_FONT,
        },
      },
    ],
  }

  const recordColumns = [
    {
      title: t('员工'),
      dataIndex: 'employee_name',
      key: 'employee',
      render: (_: unknown, row: RecentRecord) => (
        <div className="cell-employee">
          <EmployeeAvatar name={row.employee_name} size={34} />
          <div>
            <div className="cell-name">{row.employee_name}</div>
            <div className="cell-sub">{row.employee_no}</div>
          </div>
        </div>
      ),
    },
    {
      title: t('部门'),
      dataIndex: 'department_name',
      key: 'department',
      render: (value: string | null) => <span className="muted-text">{value || '—'}</span>,
    },
    {
      title: t('签到时间'),
      dataIndex: 'check_in_at',
      key: 'check_in_at',
      render: (value: string | null) =>
        value ? (
          <span className="mono-text">{dayjs(value).format('HH:mm:ss')}</span>
        ) : (
          <span className="muted-text">{t('未签到')}</span>
        ),
    },
    {
      title: t('状态'),
      dataIndex: 'status',
      key: 'status',
      render: (value: string, row: RecentRecord) => (
        <StatusTag status={value} label={row.status_label} />
      ),
    },
  ]

  return (
    <div className="dashboard-page">
      <div className="section-heading">
        <div>
          <h2 className="section-title">{t('今日出勤概览')}</h2>
          <p className="section-subtitle">
            {dayjs().format(dateFormat('YYYY年M月D日', 'MMMM D, YYYY'))} ·{' '}
            {t('数据实时更新')}
          </p>
        </div>
        <Button icon={<ReloadOutlined spin={refreshing} />} onClick={() => load(true)}>
          {t('刷新数据')}
        </Button>
      </div>

      <Row gutter={[18, 18]}>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            label={t('在职员工')}
            value={summary.total_employees}
            suffix={countUnit(lang, summary.total_employees, '人', 'person', 'people')}
            icon={<TeamOutlined />}
            tone="indigo"
            hint={t('已录入人脸底库的员工')}
            delay={0}
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            label={t('今日已签到')}
            value={summary.checked_in}
            suffix={countUnit(lang, summary.checked_in, '人', 'person', 'people')}
            icon={<CheckCircleOutlined />}
            tone="green"
            hint={
              <span className="hint-strong">
                {t('出勤率 {rate}%', { rate: summary.attendance_rate.toFixed(1) })}
              </span>
            }
            delay={60}
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            label={t('迟到人数')}
            value={summary.late}
            suffix={countUnit(lang, summary.late, '人', 'person', 'people')}
            icon={<ClockCircleOutlined />}
            tone="amber"
            hint={t('超过上班时间 + 宽限')}
            delay={120}
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            label={t('尚未打卡')}
            value={summary.not_checked_in}
            suffix={countUnit(lang, summary.not_checked_in, '人', 'person', 'people')}
            icon={<StopOutlined />}
            tone="rose"
            hint={
              <span className="hint-strong">
                <WarningOutlined />{' '}
                {t('今日异常尝试 {count} 次', { count: summary.unknown_attempts })}
              </span>
            }
            delay={180}
          />
        </Col>
      </Row>

      <Row gutter={[18, 18]} className="dashboard-row">
        <Col xs={24} xl={16}>
          <div className="panel chart-panel">
            <div className="panel-head">
              <div>
                <h3>{t('近 7 日出勤趋势')}</h3>
                <p>{t('每日签到人数与迟到人数对比')}</p>
              </div>
              <Tag className="soft-tag" bordered={false}>
                <SafetyCertificateOutlined /> {t('数据来自打卡流水')}
              </Tag>
            </div>
            <ReactECharts
              option={trendOption}
              style={{ height: 300, width: '100%' }}
              notMerge
              lazyUpdate
            />
          </div>
        </Col>
        <Col xs={24} xl={8}>
          <div className="panel chart-panel">
            <div className="panel-head">
              <div>
                <h3>{t('部门人员分布')}</h3>
                <p>{t('按在职员工统计')}</p>
              </div>
            </div>
            <ReactECharts
              option={pieOption}
              style={{ height: 300, width: '100%' }}
              notMerge
              lazyUpdate
            />
          </div>
        </Col>
      </Row>

      <Row gutter={[18, 18]} className="dashboard-row">
        <Col xs={24} xl={15}>
          <div className="panel list-panel">
            <div className="panel-head">
              <div>
                <h3>{t('最近考勤动态')}</h3>
                <p>{t('最新签到与签退记录')}</p>
              </div>
              <span className="panel-count">
                {t('{count} 条', { count: recent_records.length })}
              </span>
            </div>
            <Table
              rowKey="id"
              columns={recordColumns}
              dataSource={recent_records}
              pagination={false}
              size="middle"
              scroll={{ x: 560 }}
              locale={{
                emptyText: (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description={t('暂无考勤记录')}
                  />
                ),
              }}
            />
          </div>
        </Col>
        <Col xs={24} xl={9}>
          <div className="panel list-panel">
            <div className="panel-head">
              <div>
                <h3>{t('识别日志')}</h3>
                <p>{t('最近的人脸识别尝试')}</p>
              </div>
              <span className="panel-count">
                {t('{count} 条', { count: recent_logs.length })}
              </span>
            </div>
            <div className="log-list">
              {recent_logs.length === 0 ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('暂无识别记录')} />
              ) : (
                recent_logs.map((log: RecentLog) => {
                  const tone = logTone(log.result)
                  return (
                    <div className="log-row" key={log.id}>
                      <div className={`log-icon ${tone.className}`}>{tone.icon}</div>
                      <div className="log-main">
                        <div className="log-name">
                          {log.predicted_name || t('未知人员')}
                        </div>
                        <div className="log-time">
                          {dayjs(log.created_at).format('MM-DD HH:mm:ss')}
                        </div>
                      </div>
                      <div className="log-side">
                        <span className={`log-label ${tone.className}`}>
                          {recognitionResultText(log.result, log.result_label)}
                        </span>
                        <span className="log-confidence">
                          {log.confidence > 0 ? `${log.confidence.toFixed(1)}%` : '—'}
                        </span>
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </div>
        </Col>
      </Row>
    </div>
  )
}
