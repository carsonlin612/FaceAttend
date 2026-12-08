import { useCallback, useEffect, useState } from 'react'
import {
  App as AntApp,
  Button,
  Col,
  DatePicker,
  Dropdown,
  Empty,
  Form,
  Input,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Table,
  Tooltip,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import {
  CheckCircleFilled,
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  FileExcelOutlined,
  FileTextOutlined,
  MinusOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import type { Dayjs } from 'dayjs'
import EmployeeAvatar from '../components/EmployeeAvatar'
import StatusTag from '../components/StatusTag'
import { attendanceApi, departmentApi, employeeApi } from '../api'
import { apiError, downloadBlob } from '../api/client'
import { countUnit, getLang, useI18n } from '../i18n'
import type { AttendanceRecord, Department, Employee } from '../types'

const { RangePicker } = DatePicker

interface TodayPayload {
  total_employees: number
  checked_in: number
  late: number
  not_checked_in: number
  records: AttendanceRecord[]
}

const SOURCE_LABELS: Record<string, string> = {
  kiosk: '刷脸打卡',
  manual: '人工补录',
  import: '历史导入',
  seed: '演示数据',
}

export default function AttendancePage() {
  const { message } = AntApp.useApp()
  const { t, lang } = useI18n()
  const [records, setRecords] = useState<AttendanceRecord[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [departments, setDepartments] = useState<Department[]>([])
  const [today, setToday] = useState<TodayPayload | null>(null)

  const [range, setRange] = useState<[Dayjs, Dayjs]>([
    dayjs().subtract(29, 'day'),
    dayjs(),
  ])
  const [departmentId, setDepartmentId] = useState<number | undefined>()
  const [status, setStatus] = useState<string | undefined>()
  const [keyword, setKeyword] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(12)

  const [manualOpen, setManualOpen] = useState(false)
  const [manualSaving, setManualSaving] = useState(false)
  const [employeeOptions, setEmployeeOptions] = useState<Employee[]>([])
  const [manualForm] = Form.useForm()

  const [editing, setEditing] = useState<AttendanceRecord | null>(null)
  const [editSaving, setEditSaving] = useState(false)
  const [editForm] = Form.useForm()

  const loadToday = useCallback(async () => {
    try {
      const payload = (await attendanceApi.today()) as unknown as TodayPayload
      setToday(payload)
    } catch {
      setToday(null)
    }
  }, [])

  const loadRecords = useCallback(async () => {
    setLoading(true)
    try {
      const data = await attendanceApi.records({
        start_date: range?.[0]?.format('YYYY-MM-DD'),
        end_date: range?.[1]?.format('YYYY-MM-DD'),
        department_id: departmentId,
        status,
        keyword: keyword || undefined,
        page,
        page_size: pageSize,
      })
      setRecords(data.items)
      setTotal(data.total)
    } catch (error) {
      message.error(apiError(error, '考勤记录加载失败'))
      setRecords([])
      setTotal(0)
    } finally {
      setLoading(false)
    }
  }, [range, departmentId, status, keyword, page, pageSize, message])

  useEffect(() => {
    departmentApi.list().then(setDepartments).catch(() => setDepartments([]))
    void loadToday()
  }, [loadToday])

  useEffect(() => {
    void loadRecords()
  }, [loadRecords])

  const openManual = async () => {
    setManualOpen(true)
    manualForm.resetFields()
    manualForm.setFieldsValue({ work_date: dayjs() })
    if (employeeOptions.length === 0) {
      try {
        const data = await employeeApi.list({ page_size: 200, status: 'active' })
        setEmployeeOptions(data.items)
      } catch (error) {
        message.error(apiError(error, '员工列表加载失败'))
      }
    }
  }

  const submitManual = async () => {
    try {
      const values = await manualForm.validateFields()
      setManualSaving(true)
      await attendanceApi.createManual({
        employee_id: values.employee_id,
        work_date: values.work_date.format('YYYY-MM-DD'),
        check_in_at: values.check_in_at
          ? values.check_in_at.format('YYYY-MM-DDTHH:mm:ss')
          : null,
        check_out_at: values.check_out_at
          ? values.check_out_at.format('YYYY-MM-DDTHH:mm:ss')
          : null,
        note: values.note || null,
      })
      message.success(t('考勤补录成功'))
      setManualOpen(false)
      setPage(1)
      void loadRecords()
      void loadToday()
    } catch (error) {
      if (error && typeof error === 'object' && 'errorFields' in error) return
      message.error(apiError(error, '补录失败'))
    } finally {
      setManualSaving(false)
    }
  }

  const openEdit = (record: AttendanceRecord) => {
    setEditing(record)
    editForm.setFieldsValue({
      check_in_at: record.check_in_at ? dayjs(record.check_in_at) : null,
      check_out_at: record.check_out_at ? dayjs(record.check_out_at) : null,
      note: record.note || '',
    })
  }

  const submitEdit = async () => {
    if (!editing) return
    try {
      const values = await editForm.validateFields()
      setEditSaving(true)
      await attendanceApi.update(editing.id, {
        check_in_at: values.check_in_at
          ? values.check_in_at.format('YYYY-MM-DDTHH:mm:ss')
          : null,
        check_out_at: values.check_out_at
          ? values.check_out_at.format('YYYY-MM-DDTHH:mm:ss')
          : null,
        note: values.note || null,
      })
      message.success(t('考勤记录已更新'))
      setEditing(null)
      void loadRecords()
      void loadToday()
    } catch (error) {
      if (error && typeof error === 'object' && 'errorFields' in error) return
      message.error(apiError(error, '更新失败'))
    } finally {
      setEditSaving(false)
    }
  }

  const removeRecord = async (record: AttendanceRecord) => {
    try {
      await attendanceApi.remove(record.id)
      message.success(t('考勤记录已删除'))
      void loadRecords()
      void loadToday()
    } catch (error) {
      message.error(apiError(error, '删除失败'))
    }
  }

  const exportRecords = async (fmt: 'xlsx' | 'csv') => {
    try {
      const blob = await attendanceApi.export({
        start_date: range?.[0]?.format('YYYY-MM-DD'),
        end_date: range?.[1]?.format('YYYY-MM-DD'),
        department_id: departmentId,
        status,
        keyword: keyword || undefined,
        fmt,
      })
      const prefix = getLang() === 'zh' ? '考勤记录' : 'attendance_records'
      downloadBlob(blob, `${prefix}_${dayjs().format('YYYYMMDD')}.${fmt}`)
      message.success(t('已导出 {fmt} 文件', { fmt: fmt.toUpperCase() }))
    } catch (error) {
      message.error(apiError(error, '导出失败'))
    }
  }

  const columns: ColumnsType<AttendanceRecord> = [
    {
      title: t('员工'),
      key: 'employee',
      width: 190,
      fixed: 'left',
      render: (_, row) => (
        <div className="cell-employee">
          <EmployeeAvatar name={row.employee_name} size={36} />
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
      key: 'department_name',
      width: 130,
      render: (value: string | null) => <span className="muted-text">{value || '—'}</span>,
    },
    {
      title: t('日期'),
      dataIndex: 'work_date',
      key: 'work_date',
      width: 118,
      render: (value: string) => (
        <span className="mono-text">{dayjs(value).format('YYYY-MM-DD')}</span>
      ),
    },
    {
      title: t('签到'),
      dataIndex: 'check_in_at',
      key: 'check_in_at',
      width: 108,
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
      title: t('签退'),
      dataIndex: 'check_out_at',
      key: 'check_out_at',
      width: 108,
      render: (value: string | null, row) =>
        value ? (
          <span
            className={`mono-text ${
              row.status === 'early_leave' || row.status === 'late_and_early_leave'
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
      title: t('状态'),
      dataIndex: 'status',
      key: 'status',
      width: 118,
      render: (value: string, row) => <StatusTag status={value} label={row.status_label} />,
    },
    {
      title: t('识别置信度'),
      dataIndex: 'confidence',
      key: 'confidence',
      width: 138,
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
      width: 78,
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
    {
      title: t('来源'),
      dataIndex: 'source',
      key: 'source',
      width: 108,
      render: (value: string) => (
        <span className="source-chip">
          {SOURCE_LABELS[value] ? t(SOURCE_LABELS[value]) : value}
        </span>
      ),
    },
    {
      title: t('操作'),
      key: 'actions',
      width: 100,
      fixed: 'right',
      render: (_, row) => (
        <Space size={2}>
          <Tooltip title={t('编辑')}>
            <Button type="text" size="small" icon={<EditOutlined />} onClick={() => openEdit(row)} />
          </Tooltip>
          <Popconfirm
            title={t('删除这条考勤记录？')}
            description={t('删除后不可恢复，仅用于纠正误录数据。')}
            okText={t('删除')}
            cancelText={t('取消')}
            okButtonProps={{ danger: true }}
            onConfirm={() => removeRecord(row)}
          >
            <Tooltip title={t('删除')}>
              <Button type="text" danger size="small" icon={<DeleteOutlined />} />
            </Tooltip>
          </Popconfirm>
        </Space>
      ),
    },
  ]

  return (
    <div className="attendance-page">
      <Row gutter={[18, 18]}>
        <Col xs={12} md={6}>
          <div className="mini-stat panel">
            <span className="mini-stat-label">{t('今日应到')}</span>
            <strong>{today?.total_employees ?? '—'}</strong>
            <span className="mini-stat-unit">
              {countUnit(lang, today?.total_employees ?? 0, '人', 'person', 'people')}
            </span>
          </div>
        </Col>
        <Col xs={12} md={6}>
          <div className="mini-stat panel success">
            <span className="mini-stat-label">{t('已签到')}</span>
            <strong>{today?.checked_in ?? '—'}</strong>
            <span className="mini-stat-unit">
              {countUnit(lang, today?.checked_in ?? 0, '人', 'person', 'people')}
            </span>
          </div>
        </Col>
        <Col xs={12} md={6}>
          <div className="mini-stat panel warning">
            <span className="mini-stat-label">{t('迟到')}</span>
            <strong>{today?.late ?? '—'}</strong>
            <span className="mini-stat-unit">
              {countUnit(lang, today?.late ?? 0, '人', 'person', 'people')}
            </span>
          </div>
        </Col>
        <Col xs={12} md={6}>
          <div className="mini-stat panel danger">
            <span className="mini-stat-label">{t('未签到')}</span>
            <strong>{today?.not_checked_in ?? '—'}</strong>
            <span className="mini-stat-unit">
              {countUnit(lang, today?.not_checked_in ?? 0, '人', 'person', 'people')}
            </span>
          </div>
        </Col>
      </Row>

      <div className="panel filter-panel">
        <div className="filter-controls">
          <RangePicker
            value={range}
            allowClear={false}
            onChange={(values) => {
              if (values?.[0] && values?.[1]) {
                setRange([values[0], values[1]])
                setPage(1)
              }
            }}
          />
          <Select
            placeholder={t('全部部门')}
            allowClear
            style={{ width: 150 }}
            value={departmentId}
            onChange={(value) => {
              setDepartmentId(value)
              setPage(1)
            }}
            options={departments.map((item) => ({ value: item.id, label: item.name }))}
          />
          <Select
            placeholder={t('全部状态')}
            allowClear
            style={{ width: 140 }}
            value={status}
            onChange={(value) => {
              setStatus(value)
              setPage(1)
            }}
            options={[
              { value: 'present', label: t('正常') },
              { value: 'late', label: t('迟到') },
              { value: 'early_leave', label: t('早退') },
              { value: 'late_and_early_leave', label: t('迟到且早退') },
              { value: 'absent', label: t('缺勤') },
            ]}
          />
          <Input.Search
            placeholder={t('搜索姓名 / 工号')}
            allowClear
            style={{ width: 210 }}
            prefix={<SearchOutlined style={{ color: '#94A3B8' }} />}
            onSearch={(value) => {
              setKeyword(value.trim())
              setPage(1)
            }}
          />
          <Button icon={<ReloadOutlined />} onClick={() => loadRecords()}>
            {t('刷新')}
          </Button>
        </div>
        <div className="filter-actions">
          <Button type="primary" icon={<PlusOutlined />} onClick={openManual}>
            {t('补录考勤')}
          </Button>
          <Dropdown
            menu={{
              items: [
                { key: 'xlsx', icon: <FileExcelOutlined />, label: t('导出 Excel (.xlsx)') },
                { key: 'csv', icon: <FileTextOutlined />, label: t('导出 CSV (.csv)') },
              ],
              onClick: ({ key }) => exportRecords(key as 'xlsx' | 'csv'),
            }}
          >
            <Button icon={<DownloadOutlined />}>{t('导出报表')}</Button>
          </Dropdown>
        </div>
      </div>

      <div className="panel table-panel">
        <div className="panel-head">
          <div>
            <h3>{t('考勤明细')}</h3>
            <p>{t('共 {count} 条记录 · 默认展示近 30 天', { count: total })}</p>
          </div>
        </div>
        <Table
          rowKey="id"
          columns={columns}
          dataSource={records}
          loading={loading}
          scroll={{ x: 1280 }}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={t('当前筛选条件下没有考勤记录')}
              />
            ),
          }}
          pagination={{
            current: page,
            pageSize,
            total,
            showSizeChanger: true,
            pageSizeOptions: [12, 20, 50, 100],
            showTotal: (count) => t('共 {count} 条', { count }),
            onChange: (nextPage, nextSize) => {
              setPage(nextPage)
              setPageSize(nextSize)
            },
          }}
        />
      </div>

      <Modal
        title={t('补录考勤')}
        open={manualOpen}
        onCancel={() => setManualOpen(false)}
        onOk={submitManual}
        confirmLoading={manualSaving}
        okText={t('保存补录')}
        cancelText={t('取消')}
        width={560}
        destroyOnHidden
      >
        <div className="modal-tip">
          {t('人工补录的记录会标记来源为「人工补录」，并自动计算迟到 / 早退状态。')}
        </div>
        <Form form={manualForm} layout="vertical" requiredMark={false}>
          <Form.Item
            name="employee_id"
            label={t('员工')}
            rules={[{ required: true, message: t('请选择员工') }]}
          >
            <Select
              showSearch
              optionFilterProp="label"
              placeholder={t('搜索并选择员工')}
              options={employeeOptions.map((item) => ({
                value: item.id,
                label: `${item.name} · ${item.employee_no}`,
              }))}
            />
          </Form.Item>
          <Row gutter={12}>
            <Col span={8}>
              <Form.Item
                name="work_date"
                label={t('考勤日期')}
                rules={[{ required: true, message: t('请选择日期') }]}
              >
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="check_in_at" label={t('签到时间')}>
                <DatePicker showTime={{ format: 'HH:mm' }} format="MM-DD HH:mm" style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="check_out_at" label={t('签退时间')}>
                <DatePicker showTime={{ format: 'HH:mm' }} format="MM-DD HH:mm" style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="note" label={t('备注')}>
            <Input.TextArea
              rows={2}
              placeholder={t('例如：忘记打卡，经主管确认补录')}
              maxLength={200}
              showCount
            />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={editing ? t('编辑考勤 · {name}', { name: editing.employee_name }) : t('编辑考勤')}
        open={Boolean(editing)}
        onCancel={() => setEditing(null)}
        onOk={submitEdit}
        confirmLoading={editSaving}
        okText={t('保存修改')}
        cancelText={t('取消')}
        width={520}
        destroyOnHidden
      >
        <Form form={editForm} layout="vertical" requiredMark={false}>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="check_in_at" label={t('签到时间')}>
                <DatePicker showTime={{ format: 'HH:mm' }} format="YYYY-MM-DD HH:mm" style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="check_out_at" label={t('签退时间')}>
                <DatePicker showTime={{ format: 'HH:mm' }} format="YYYY-MM-DD HH:mm" style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="note" label={t('备注')}>
            <Input.TextArea rows={3} maxLength={200} showCount />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
