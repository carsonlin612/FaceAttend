import { useCallback, useEffect, useState } from 'react'
import {
  Alert,
  App as AntApp,
  Button,
  Col,
  Divider,
  Form,
  Input,
  InputNumber,
  Row,
  Skeleton,
  Space,
  Switch,
  TimePicker,
  Tooltip,
} from 'antd'
import {
  ClockCircleOutlined,
  InfoCircleOutlined,
  SafetyCertificateOutlined,
  SaveOutlined,
  ScanOutlined,
  SettingOutlined,
  UndoOutlined,
} from '@ant-design/icons'
import dayjs, { type Dayjs } from 'dayjs'
import { settingsApi } from '../api'
import { apiError } from '../api/client'
import { useI18n } from '../i18n'
import type { SettingsData } from '../types'

type SettingsFormValues = Omit<SettingsData, 'work_start' | 'work_end'> & {
  work_start: Dayjs
  work_end: Dayjs
}

export default function SettingsPage() {
  const { message } = AntApp.useApp()
  const { t } = useI18n()
  const [settings, setSettings] = useState<SettingsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [form] = Form.useForm<SettingsFormValues>()

  const applyToForm = useCallback(
    (data: SettingsData) => {
      form.setFieldsValue({
        ...data,
        work_start: dayjs(`2000-01-01T${data.work_start}:00`),
        work_end: dayjs(`2000-01-01T${data.work_end}:00`),
      })
    },
    [form],
  )

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await settingsApi.get()
      setSettings(data)
      applyToForm(data)
    } catch (error) {
      message.error(apiError(error, '系统设置加载失败'))
    } finally {
      setLoading(false)
    }
  }, [applyToForm, message])

  useEffect(() => {
    void load()
  }, [load])

  const save = async (values: SettingsFormValues) => {
    setSaving(true)
    try {
      const payload = {
        company_name: values.company_name,
        work_start: values.work_start.format('HH:mm'),
        work_end: values.work_end.format('HH:mm'),
        late_grace_minutes: values.late_grace_minutes,
        early_leave_grace_minutes: values.early_leave_grace_minutes,
        duplicate_interval_minutes: values.duplicate_interval_minutes,
        match_threshold_sface: values.match_threshold_sface,
        match_threshold_dlib: values.match_threshold_dlib,
        liveness_required: values.liveness_required,
        min_enrollment_images: values.min_enrollment_images,
      }
      const updated = await settingsApi.update(payload)
      setSettings(updated)
      applyToForm(updated)
      message.success(t('系统设置已保存，新规则立即生效'))
    } catch (error) {
      message.error(apiError(error, '设置保存失败'))
    } finally {
      setSaving(false)
    }
  }

  if (loading && !settings) {
    return (
      <div className="panel" style={{ padding: 28 }}>
        <Skeleton active paragraph={{ rows: 12 }} />
      </div>
    )
  }

  return (
    <div className="settings-page">
      <div className="section-heading">
        <div>
          <h2 className="section-title">{t('运行参数')}</h2>
          <p className="section-subtitle">{t('修改后立即生效，影响后续所有打卡与识别请求')}</p>
        </div>
        <Button icon={<UndoOutlined />} onClick={() => settings && applyToForm(settings)}>
          {t('恢复已保存')}
        </Button>
      </div>

      <Form
        form={form}
        layout="vertical"
        requiredMark={false}
        onFinish={save}
        initialValues={{ liveness_required: true }}
      >
        <Row gutter={[18, 18]}>
          <Col xs={24} xl={12}>
            <div className="panel settings-card">
              <div className="settings-head">
                <div className="settings-icon indigo">
                  <SettingOutlined />
                </div>
                <div>
                  <h3>{t('企业信息')}</h3>
                  <p>{t('用于打卡台与报表展示')}</p>
                </div>
              </div>
              <Form.Item
                name="company_name"
                label={t('公司名称')}
                rules={[{ required: true, message: t('请输入公司名称') }]}
              >
                <Input placeholder={t('FaceAttend 科技有限公司')} maxLength={64} />
              </Form.Item>
            </div>

            <div className="panel settings-card">
              <div className="settings-head">
                <div className="settings-icon amber">
                  <ClockCircleOutlined />
                </div>
                <div>
                  <h3>{t('工作时间与打卡规则')}</h3>
                  <p>{t('决定迟到、早退与重复打卡的判定')}</p>
                </div>
              </div>
              <Row gutter={14}>
                <Col span={12}>
                  <Form.Item
                    name="work_start"
                    label={t('上班时间')}
                    rules={[{ required: true, message: t('请选择上班时间') }]}
                  >
                    <TimePicker format="HH:mm" minuteStep={5} allowClear={false} style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item
                    name="work_end"
                    label={t('下班时间')}
                    rules={[{ required: true, message: t('请选择下班时间') }]}
                  >
                    <TimePicker format="HH:mm" minuteStep={5} allowClear={false} style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
              </Row>
              <Row gutter={14}>
                <Col span={12}>
                  <Form.Item name="late_grace_minutes" label={t('迟到宽限')}>
                    <InputNumber min={0} max={120} suffix={t('分钟')} style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item name="early_leave_grace_minutes" label={t('早退宽限')}>
                    <InputNumber min={0} max={120} suffix={t('分钟')} style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
              </Row>
              <Form.Item
                name="duplicate_interval_minutes"
                label={t('重复打卡抑制窗口')}
                extra={t('同一员工在该时间窗口内重复刷脸，会被标记为重复打卡而不重复写入')}
              >
                <InputNumber min={0} max={1440} suffix={t('分钟')} style={{ width: '100%' }} />
              </Form.Item>
            </div>
          </Col>

          <Col xs={24} xl={12}>
            <div className="panel settings-card">
              <div className="settings-head">
                <div className="settings-icon green">
                  <ScanOutlined />
                </div>
                <div>
                  <h3>{t('人脸识别参数')}</h3>
                  <p>{t('SFace 为生产引擎，dlib 作为对比与兜底')}</p>
                </div>
              </div>
              <Row gutter={14}>
                <Col span={12}>
                  <Form.Item
                    name="match_threshold_sface"
                    label={
                      <span>
                        {t('SFace 匹配阈值')}{' '}
                        <Tooltip title={t('余弦相似度高于该值判定为同一人。推荐 0.363；调高更严格，调低更宽松。')}>
                          <InfoCircleOutlined style={{ color: '#94A3B8' }} />
                        </Tooltip>
                      </span>
                    }
                  >
                    <InputNumber min={0.1} max={0.9} step={0.001} style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item
                    name="match_threshold_dlib"
                    label={t('dlib 匹配阈值')}
                  >
                    <InputNumber min={0.1} max={0.9} step={0.01} style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
              </Row>
              <Form.Item
                name="min_enrollment_images"
                label={t('人脸录入最低张数')}
                extra={t('仅作为录入完成度的提示参考，不会阻止少量照片的录入')}
              >
                <InputNumber min={1} max={50} suffix={t('张')} style={{ width: '100%' }} />
              </Form.Item>
              <Alert
                type="info"
                showIcon
                message={t('阈值调整建议')}
                description={t('优先保持默认值。若现场误识率高，可将 SFace 阈值上调至 0.40~0.45；若本人频繁识别失败，可下调至 0.32 左右并补充底库照片。')}
              />
            </div>

            <div className="panel settings-card">
              <div className="settings-head">
                <div className="settings-icon rose">
                  <SafetyCertificateOutlined />
                </div>
                <div>
                  <h3>{t('活体检测')}</h3>
                  <p>{t('通过眨眼动作拦截照片与屏幕翻拍')}</p>
                </div>
              </div>
              <Form.Item
                name="liveness_required"
                label={t('打卡时要求眨眼活体检测')}
                valuePropName="checked"
                extra={t('关闭后，人脸匹配成功即可打卡，仅建议在演示或调试环境关闭')}
              >
                <Switch checkedChildren={t('开启')} unCheckedChildren={t('关闭')} />
              </Form.Item>
              <Divider style={{ margin: '8px 0 16px' }} />
              <div className="settings-facts">
                <div>
                  <span>{t('活体算法')}</span>
                  <strong>{t('EAR 眨眼序列')}</strong>
                </div>
                <div>
                  <span>{t('关键点')}</span>
                  <strong>{t('dlib 68 点')}</strong>
                </div>
                <div>
                  <span>{t('稳定匹配')}</span>
                  <strong>{t('连续 3 帧')}</strong>
                </div>
              </div>
            </div>
          </Col>
        </Row>

        <div className="settings-save-bar panel">
          <div className="settings-save-hint">
            <InfoCircleOutlined /> {t('保存后立即影响新产生的打卡记录，不会重算历史数据。')}
          </div>
          <Space>
            <Button icon={<UndoOutlined />} onClick={() => settings && applyToForm(settings)}>
              {t('重置修改')}
            </Button>
            <Button
              type="primary"
              htmlType="submit"
              icon={<SaveOutlined />}
              loading={saving}
            >
              {t('保存设置')}
            </Button>
          </Space>
        </div>
      </Form>
    </div>
  )
}
