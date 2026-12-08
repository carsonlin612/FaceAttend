import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Alert,
  App as AntApp,
  Button,
  Col,
  Empty,
  Image,
  Row,
  Skeleton,
  Table,
  Tag,
  Tooltip,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import {
  AimOutlined,
  ClockCircleOutlined,
  DatabaseOutlined,
  ExperimentOutlined,
  InfoCircleOutlined,
  ReloadOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons'
import ReactECharts from 'echarts-for-react'
import dayjs from 'dayjs'
import StatCard from '../components/StatCard'
import { evaluationApi } from '../api'
import { apiError } from '../api/client'
import { countUnit, useI18n } from '../i18n'
import type { EngineMetrics, EvaluationSummary } from '../types'

const CHART_FONT =
  'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif'

const ROBUSTNESS_LABELS: Record<string, string> = {
  normal: '正常',
  dim: '低光照',
  bright: '强光',
  pose15: '侧脸 15°',
  pose30: '侧脸 30°',
}

const ASSET_LABELS: Record<string, string> = {
  confusion_matrix: '混淆矩阵',
  roc_curve: 'ROC 曲线',
  threshold_tuning: '阈值调优',
  latency: '推理耗时',
  dataset_distribution: '数据集分布',
  robustness: '鲁棒性测试',
}

function pct(value: number, digits = 2): string {
  return `${(value * 100).toFixed(digits)}%`
}

export default function EvaluationPage() {
  const { message } = AntApp.useApp()
  const { t, lang } = useI18n()
  const [data, setData] = useState<EvaluationSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setData(await evaluationApi.summary())
    } catch (err) {
      setError(apiError(err, '评估报告加载失败'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const sface = useMemo(
    () => data?.engines.find((engine) => engine.name === 'sface') || data?.engines[0],
    [data],
  )

  const rocOption = useMemo(() => {
    if (!data) return {}
    return {
      textStyle: { fontFamily: CHART_FONT },
      color: ['#4F46E5', '#F59E0B'],
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(15,23,42,.92)',
        borderWidth: 0,
        textStyle: { color: '#F8FAFC', fontSize: 12 },
        formatter: (params: { seriesName: string; value: [number, number] }[]) => {
          const first = params[0]
          if (!first) return ''
          return `${first.seriesName}<br/>FPR ${(first.value[0] * 100).toFixed(2)}%<br/>TPR ${(first.value[1] * 100).toFixed(2)}%`
        },
      },
      legend: {
        top: 0,
        right: 4,
        icon: 'roundRect',
        itemWidth: 10,
        itemHeight: 10,
        textStyle: { color: '#64748B', fontSize: 12 },
      },
      grid: { left: 10, right: 18, top: 40, bottom: 10, containLabel: true },
      xAxis: {
        type: 'value',
        name: 'FPR',
        min: 0,
        max: 1,
        nameTextStyle: { color: '#94A3B8', fontSize: 11 },
        axisLabel: { color: '#94A3B8', fontSize: 11 },
        splitLine: { lineStyle: { color: '#EEF2F7', type: 'dashed' } },
      },
      yAxis: {
        type: 'value',
        name: 'TPR',
        min: 0,
        max: 1,
        nameTextStyle: { color: '#94A3B8', fontSize: 11 },
        axisLabel: { color: '#94A3B8', fontSize: 11 },
        splitLine: { lineStyle: { color: '#EEF2F7', type: 'dashed' } },
      },
      series: data.engines.map((engine, index) => ({
        name: engine.display_name,
        type: 'line',
        smooth: true,
        showSymbol: false,
        lineStyle: { width: index === 0 ? 3 : 2 },
        data: engine.roc.fpr.map((fpr, i) => [fpr, engine.roc.tpr[i]]),
      })),
    }
  }, [data])

  const thresholdOption = useMemo(() => {
    if (!data) return {}
    return {
      textStyle: { fontFamily: CHART_FONT },
      color: ['#4F46E5', '#F59E0B'],
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(15,23,42,.92)',
        borderWidth: 0,
        textStyle: { color: '#F8FAFC', fontSize: 12 },
        valueFormatter: (value: number) => (typeof value === 'number' ? pct(value) : ''),
      },
      legend: {
        top: 0,
        right: 4,
        icon: 'roundRect',
        itemWidth: 10,
        itemHeight: 10,
        textStyle: { color: '#64748B', fontSize: 12 },
      },
      grid: { left: 10, right: 18, top: 40, bottom: 10, containLabel: true },
      xAxis: {
        type: 'value',
        name: t('判定阈值'),
        min: 0.2,
        max: 0.7,
        nameTextStyle: { color: '#94A3B8', fontSize: 11 },
        axisLabel: { color: '#94A3B8', fontSize: 11 },
        splitLine: { show: false },
      },
      yAxis: {
        type: 'value',
        name: t('准确率'),
        min: 0,
        max: 1,
        nameTextStyle: { color: '#94A3B8', fontSize: 11 },
        axisLabel: { color: '#94A3B8', fontSize: 11, formatter: (v: number) => `${v * 100}%` },
        splitLine: { lineStyle: { color: '#EEF2F7', type: 'dashed' } },
      },
      series: data.engines.map((engine) => ({
        name: engine.display_name,
        type: 'line',
        smooth: true,
        symbol: 'none',
        lineStyle: { width: 2.5 },
        data: engine.threshold_curve.thresholds.map((threshold, i) => [
          threshold,
          engine.threshold_curve.accuracy[i],
        ]),
        markLine: {
          silent: true,
          symbol: 'none',
          lineStyle: { color: '#CBD5E1', type: 'dashed' },
          label: { color: '#94A3B8', fontSize: 10 },
          data: [{ xAxis: engine.threshold }],
        },
      })),
    }
  }, [data, t])

  const robustnessOption = useMemo(() => {
    if (!data?.robustness) return {}
    return {
      textStyle: { fontFamily: CHART_FONT },
      color: ['#4F46E5', '#10B981'],
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(15,23,42,.92)',
        borderWidth: 0,
        textStyle: { color: '#F8FAFC', fontSize: 12 },
        valueFormatter: (value: number) => (typeof value === 'number' ? pct(value) : ''),
      },
      legend: {
        top: 0,
        right: 4,
        icon: 'roundRect',
        itemWidth: 10,
        itemHeight: 10,
        textStyle: { color: '#64748B', fontSize: 12 },
      },
      grid: { left: 10, right: 18, top: 40, bottom: 10, containLabel: true },
      xAxis: {
        type: 'category',
        data: data.robustness.map((row) =>
          ROBUSTNESS_LABELS[row.group] ? t(ROBUSTNESS_LABELS[row.group]) : row.group,
        ),
        axisLine: { lineStyle: { color: '#E2E8F0' } },
        axisTick: { show: false },
        axisLabel: { color: '#64748B', fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        min: 0,
        max: 1,
        axisLabel: { color: '#94A3B8', fontSize: 11, formatter: (v: number) => `${v * 100}%` },
        splitLine: { lineStyle: { color: '#EEF2F7', type: 'dashed' } },
      },
      series: [
        {
          name: t('识别准确率'),
          type: 'bar',
          barWidth: 18,
          itemStyle: { borderRadius: [6, 6, 0, 0] },
          data: data.robustness.map((row) => row.accuracy),
        },
        {
          name: t('人脸检出率'),
          type: 'bar',
          barWidth: 18,
          itemStyle: { borderRadius: [6, 6, 0, 0] },
          data: data.robustness.map((row) => row.detection_rate),
        },
      ],
    }
  }, [data, t])

  const latencyOption = useMemo(() => {
    if (!data) return {}
    return {
      textStyle: { fontFamily: CHART_FONT },
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(15,23,42,.92)',
        borderWidth: 0,
        textStyle: { color: '#F8FAFC', fontSize: 12 },
      },
      grid: { left: 10, right: 24, top: 24, bottom: 10, containLabel: true },
      xAxis: {
        type: 'category',
        data: data.engines.map((engine) => engine.display_name),
        axisLine: { lineStyle: { color: '#E2E8F0' } },
        axisTick: { show: false },
        axisLabel: { color: '#64748B', fontSize: 10, interval: 0 },
      },
      yAxis: {
        type: 'value',
        name: t('ms / 帧'),
        nameTextStyle: { color: '#94A3B8', fontSize: 11 },
        axisLabel: { color: '#94A3B8', fontSize: 11 },
        splitLine: { lineStyle: { color: '#EEF2F7', type: 'dashed' } },
      },
      series: [
        {
          type: 'bar',
          barWidth: 42,
          colorBy: 'data',
          color: ['#4F46E5', '#F59E0B'],
          itemStyle: { borderRadius: [8, 8, 0, 0] },
          label: {
            show: true,
            position: 'top',
            color: '#475569',
            fontSize: 11,
            formatter: '{c} ms',
          },
          data: data.engines.map((engine) => Number(engine.avg_latency_ms.toFixed(1))),
        },
      ],
    }
  }, [data, t])

  const columns: ColumnsType<EngineMetrics> = [
    {
      title: t('识别引擎'),
      dataIndex: 'display_name',
      key: 'display_name',
      render: (value: string, row) => (
        <div>
          <div className="cell-name">{value}</div>
          <div className="cell-sub">
            {row.name === 'sface' ? t('OpenCV 官方 ONNX 模型') : t('dlib ResNet 模型')}
          </div>
        </div>
      ),
    },
    {
      title: t('判定阈值'),
      dataIndex: 'threshold',
      key: 'threshold',
      align: 'right',
      render: (value: number) => value.toFixed(3),
    },
    {
      title: t('准确率'),
      dataIndex: 'accuracy',
      key: 'accuracy',
      align: 'right',
      render: (value: number) => <strong className="text-success">{pct(value)}</strong>,
    },
    {
      title: t('精确率'),
      dataIndex: 'precision',
      key: 'precision',
      align: 'right',
      render: (value: number) => pct(value),
    },
    {
      title: t('召回率'),
      dataIndex: 'recall',
      key: 'recall',
      align: 'right',
      render: (value: number) => pct(value),
    },
    {
      title: 'F1',
      dataIndex: 'f1',
      key: 'f1',
      align: 'right',
      render: (value: number) => value.toFixed(4),
    },
    {
      title: 'ROC-AUC',
      dataIndex: 'roc_auc',
      key: 'roc_auc',
      align: 'right',
      render: (value: number) => value.toFixed(5),
    },
    {
      title: t('检出率'),
      dataIndex: 'detection_rate',
      key: 'detection_rate',
      align: 'right',
      render: (value: number) => pct(value),
    },
    {
      title: t('单帧耗时'),
      dataIndex: 'avg_latency_ms',
      key: 'avg_latency_ms',
      align: 'right',
      render: (value: number) => `${value.toFixed(1)} ms`,
    },
    {
      title: t('底库 / 测试'),
      key: 'samples',
      align: 'center',
      render: (_, row) => `${row.gallery_faces} / ${row.probe_images}`,
    },
  ]

  if (loading && !data) {
    return (
      <div className="panel" style={{ padding: 28 }}>
        <Skeleton active paragraph={{ rows: 10 }} />
      </div>
    )
  }

  if (error && !data) {
    return (
      <Alert
        type="error"
        showIcon
        message={t('评估报告加载失败')}
        description={error}
        action={
          <Button size="small" onClick={() => load()}>
            {t('重试')}
          </Button>
        }
      />
    )
  }

  if (!data || !sface) {
    return (
      <Empty
        description={t('尚未生成评估报告，请先运行后端评估脚本')}
        image={Empty.PRESENTED_IMAGE_SIMPLE}
      />
    )
  }

  const galleryImages = data.assets.filter((asset) =>
    ['confusion_matrix', 'dataset_distribution', 'latency'].includes(
      asset.replace('.png', ''),
    ),
  )

  return (
    <div className="evaluation-page">
      <div className="section-heading">
        <div>
          <h2 className="section-title">{t('离线模型评估')}</h2>
          <p className="section-subtitle">
            {data.generated_at
              ? t('报告生成于 {date}', {
                  date: dayjs(data.generated_at).format('YYYY-MM-DD HH:mm'),
                })
              : t('最新评估结果')}{' '}
            ·{' '}
            {t('{people} 人 / {images} 张图像', {
              people: data.dataset.people ?? '—',
              images: data.dataset.images ?? '—',
            })}
          </p>
        </div>
        <Button icon={<ReloadOutlined />} onClick={() => load()} loading={loading}>
          {t('刷新报告')}
        </Button>
      </div>

      <Row gutter={[18, 18]}>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            label={t('SFace 准确率')}
            value={pct(sface.accuracy, 1)}
            icon={<AimOutlined />}
            tone="indigo"
            hint={t('测试集 {count} 张正脸', { count: sface.probe_images })}
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            label="ROC-AUC"
            value={sface.roc_auc.toFixed(5)}
            icon={<ExperimentOutlined />}
            tone="green"
            hint={t('越接近 1 表示区分能力越强')}
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            label={t('单帧推理耗时')}
            value={sface.avg_latency_ms.toFixed(1)}
            suffix="ms"
            icon={<ThunderboltOutlined />}
            tone="amber"
            hint="OpenCV ONNX Runtime · CPU"
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            label={t('测试底库')}
            value={sface.gallery_faces}
            suffix={countUnit(lang, sface.gallery_faces, '张', 'photo', 'photos')}
            icon={<DatabaseOutlined />}
            tone="blue"
            hint={t('{ratio}% 底库 / {rest}% 测试 · seed {seed}', {
              ratio: data.dataset.split_ratio ? data.dataset.split_ratio * 100 : 70,
              rest: data.dataset.split_ratio ? 100 - data.dataset.split_ratio * 100 : 30,
              seed: data.dataset.seed ?? 42,
            })}
          />
        </Col>
      </Row>

      <Row gutter={[18, 18]} className="dashboard-row">
        <Col xs={24} xl={14}>
          <div className="panel chart-panel">
            <div className="panel-head">
              <div>
                <h3>{t('ROC 曲线对比')}</h3>
                <p>{t('正样本为同一人，负样本为不同人的人脸特征对')}</p>
              </div>
            </div>
            <ReactECharts option={rocOption} style={{ height: 300 }} notMerge />
          </div>
        </Col>
        <Col xs={24} xl={10}>
          <div className="panel chart-panel">
            <div className="panel-head">
              <div>
                <h3>{t('单帧推理耗时')}</h3>
                <p>{t('同一 CPU 环境下的平均处理时间')}</p>
              </div>
            </div>
            <ReactECharts option={latencyOption} style={{ height: 300 }} notMerge />
          </div>
        </Col>
      </Row>

      <Row gutter={[18, 18]} className="dashboard-row">
        <Col xs={24} xl={12}>
          <div className="panel chart-panel">
            <div className="panel-head">
              <div>
                <h3>{t('阈值调优')}</h3>
                <p>{t('判定阈值对准确率的影响 · 虚线为当前生产阈值')}</p>
              </div>
            </div>
            <ReactECharts option={thresholdOption} style={{ height: 280 }} notMerge />
          </div>
        </Col>
        <Col xs={24} xl={12}>
          <div className="panel chart-panel">
            <div className="panel-head">
              <div>
                <h3>{t('鲁棒性测试')}</h3>
                <p>{t('低光照、强光与侧脸场景下的表现')}</p>
              </div>
            </div>
            <ReactECharts option={robustnessOption} style={{ height: 280 }} notMerge />
          </div>
        </Col>
      </Row>

      <div className="panel table-panel">
        <div className="panel-head">
          <div>
            <h3>{t('引擎指标明细')}</h3>
            <p>{t('测试协议：按身份分层 70% 底库 / 30% 探针，随机种子 42')}</p>
          </div>
          <Tooltip title={t('准确率、精确率、召回率与 F1 均在当前判定阈值下计算')}>
            <Tag bordered={false} className="soft-tag">
              <InfoCircleOutlined /> {t('指标说明')}
            </Tag>
          </Tooltip>
        </div>
        <Table
          rowKey="name"
          columns={columns}
          dataSource={data.engines}
          pagination={false}
          scroll={{ x: 1180 }}
          size="middle"
        />
        <div className="evaluation-note">
          <InfoCircleOutlined />
          <span>
            {t(
              '测试集来自公开 LFW 子集与自采样本，共 {people} 个身份、{images} 张图像，规模较小，指标用于验证工程链路与模型选型，不等同于生产环境基准。',
              { people: data.dataset.people ?? '—', images: data.dataset.images ?? '—' },
            )}
          </span>
        </div>
      </div>

      {galleryImages.length > 0 ? (
        <div className="panel gallery-panel">
          <div className="panel-head">
            <div>
              <h3>{t('实验图表')}</h3>
              <p>{t('由评估脚本自动生成，点击可查看大图')}</p>
            </div>
            <Tag bordered={false} className="soft-tag">
              <ClockCircleOutlined /> {t('离线生成')}
            </Tag>
          </div>
          <Image.PreviewGroup>
            <div className="gallery-grid">
              {galleryImages.map((asset) => (
                <div className="gallery-item" key={asset}>
                  <Image
                    src={`/static/evaluation/${asset}`}
                    alt={
                      ASSET_LABELS[asset.replace('.png', '')]
                        ? t(ASSET_LABELS[asset.replace('.png', '')])
                        : asset
                    }
                    width="100%"
                    style={{ objectFit: 'cover', height: 190 }}
                  />
                  <div className="gallery-caption">
                    {ASSET_LABELS[asset.replace('.png', '')]
                      ? t(ASSET_LABELS[asset.replace('.png', '')])
                      : asset}
                  </div>
                </div>
              ))}
            </div>
          </Image.PreviewGroup>
        </div>
      ) : null}

      <div className="evaluation-repro panel">
        <div className="repro-title">{t('复现方式')}</div>
        <div className="repro-body">
          <code>cd backend</code>
          <code>python scripts/evaluate_engines.py</code>
          <span>{t('脚本会重新划分数据、评估两个引擎并覆盖静态目录中的报告与图表。')}</span>
        </div>
      </div>
    </div>
  )
}
