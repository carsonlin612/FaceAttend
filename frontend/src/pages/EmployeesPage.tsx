import { useCallback, useEffect, useState } from 'react'
import {
  App as AntApp,
  Button,
  Col,
  DatePicker,
  Descriptions,
  Drawer,
  Dropdown,
  Empty,
  Form,
  Image,
  Input,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  Upload,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import type { RcFile, UploadFile } from 'antd/es/upload/interface'
import {
  ApartmentOutlined,
  DeleteOutlined,
  EditOutlined,
  IdcardOutlined,
  InboxOutlined,
  MoreOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
  StopOutlined,
  UserAddOutlined,
  UserOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import EmployeeAvatar from '../components/EmployeeAvatar'
import StatusTag from '../components/StatusTag'
import { departmentApi, employeeApi, settingsApi } from '../api'
import { apiError } from '../api/client'
import type { Department, Employee, EnrollResult, FaceImage } from '../types'

const { Dragger } = Upload

const statusOptions = [
  { value: 'active', label: '在职' },
  { value: 'inactive', label: '已停用' },
]

export default function EmployeesPage() {
  const { message, modal } = AntApp.useApp()
  const [employees, setEmployees] = useState<Employee[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [departments, setDepartments] = useState<Department[]>([])
  const [search, setSearch] = useState('')
  const [departmentId, setDepartmentId] = useState<number | undefined>()
  const [status, setStatus] = useState<string | undefined>('active')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [minImages, setMinImages] = useState(5)

  const [employeeModalOpen, setEmployeeModalOpen] = useState(false)
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null)
  const [employeeSaving, setEmployeeSaving] = useState(false)
  const [employeeForm] = Form.useForm()

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [selected, setSelected] = useState<Employee | null>(null)
  const [faces, setFaces] = useState<FaceImage[]>([])
  const [facesLoading, setFacesLoading] = useState(false)
  const [fileList, setFileList] = useState<UploadFile[]>([])
  const [enrolling, setEnrolling] = useState(false)
  const [enrollResult, setEnrollResult] = useState<EnrollResult | null>(null)

  const [deptOpen, setDeptOpen] = useState(false)
  const [editingDept, setEditingDept] = useState<Department | null>(null)
  const [deptSaving, setDeptSaving] = useState(false)
  const [deptForm] = Form.useForm()

  const loadDepartments = useCallback(async () => {
    try {
      const data = await departmentApi.list()
      setDepartments(data)
    } catch {
      setDepartments([])
    }
  }, [])

  const loadEmployees = useCallback(async () => {
    setLoading(true)
    try {
      const data = await employeeApi.list({
        search: search || undefined,
        department_id: departmentId,
        status,
        page,
        page_size: pageSize,
      })
      setEmployees(data.items)
      setTotal(data.total)
    } catch (error) {
      message.error(apiError(error, '员工列表加载失败'))
      setEmployees([])
      setTotal(0)
    } finally {
      setLoading(false)
    }
  }, [search, departmentId, status, page, pageSize, message])

  useEffect(() => {
    void loadEmployees()
  }, [loadEmployees])

  useEffect(() => {
    void loadDepartments()
    settingsApi
      .get()
      .then((data) => setMinImages(data.min_enrollment_images))
      .catch(() => setMinImages(5))
  }, [loadDepartments])

  const openCreate = () => {
    setEditingEmployee(null)
    employeeForm.resetFields()
    employeeForm.setFieldsValue({ status: 'active' })
    setEmployeeModalOpen(true)
  }

  const openEdit = (employee: Employee) => {
    setEditingEmployee(employee)
    employeeForm.setFieldsValue({
      employee_no: employee.employee_no,
      name: employee.name,
      department_id: employee.department_id,
      position: employee.position,
      email: employee.email,
      phone: employee.phone,
      hire_date: employee.hire_date ? dayjs(employee.hire_date) : null,
      status: employee.status,
    })
    setEmployeeModalOpen(true)
  }

  const submitEmployee = async () => {
    try {
      const values = await employeeForm.validateFields()
      setEmployeeSaving(true)
      const payload = {
        name: values.name,
        department_id: values.department_id ?? null,
        position: values.position || null,
        email: values.email || null,
        phone: values.phone || null,
        hire_date: values.hire_date ? values.hire_date.format('YYYY-MM-DD') : null,
        status: values.status,
      }
      if (editingEmployee) {
        await employeeApi.update(editingEmployee.id, payload)
        message.success('员工信息已更新')
      } else {
        await employeeApi.create({ ...payload, employee_no: values.employee_no })
        message.success('员工创建成功，请继续录入人脸')
      }
      setEmployeeModalOpen(false)
      void loadEmployees()
    } catch (error) {
      if (error && typeof error === 'object' && 'errorFields' in error) return
      message.error(apiError(error, '保存失败'))
    } finally {
      setEmployeeSaving(false)
    }
  }

  const loadFaces = useCallback(
    async (employeeId: number) => {
      setFacesLoading(true)
      try {
        const data = await employeeApi.faces(employeeId)
        setFaces(data)
      } catch (error) {
        message.error(apiError(error, '人脸底库加载失败'))
        setFaces([])
      } finally {
        setFacesLoading(false)
      }
    },
    [message],
  )

  const openDrawer = async (employee: Employee) => {
    setSelected(employee)
    setDrawerOpen(true)
    setEnrollResult(null)
    setFileList([])
    void loadFaces(employee.id)
    try {
      const fresh = await employeeApi.get(employee.id)
      setSelected(fresh)
    } catch {
      /* keep list snapshot */
    }
  }

  const refreshSelected = async (employeeId: number) => {
    try {
      const fresh = await employeeApi.get(employeeId)
      setSelected(fresh)
    } catch {
      /* ignore */
    }
  }

  const enroll = async () => {
    if (!selected) return
    const files = fileList
      .map((item) => item.originFileObj)
      .filter((file): file is RcFile => Boolean(file))
    if (files.length === 0) {
      message.warning('请先选择照片')
      return
    }
    setEnrolling(true)
    setEnrollResult(null)
    try {
      const result = await employeeApi.enroll(selected.id, files)
      setEnrollResult(result)
      setFileList([])
      if (result.saved > 0) {
        message.success(`成功录入 ${result.saved} 张人脸`)
      } else {
        message.warning('本次没有新增可用人脸，请查看失败原因')
      }
      await loadFaces(selected.id)
      await refreshSelected(selected.id)
      void loadEmployees()
    } catch (error) {
      message.error(apiError(error, '人脸录入失败'))
    } finally {
      setEnrolling(false)
    }
  }

  const removeFace = async (faceId: number) => {
    if (!selected) return
    try {
      await employeeApi.deleteFace(selected.id, faceId)
      message.success('人脸照片已删除')
      await loadFaces(selected.id)
      await refreshSelected(selected.id)
      void loadEmployees()
    } catch (error) {
      message.error(apiError(error, '删除失败'))
    }
  }

  const toggleStatus = (employee: Employee) => {
    const nextStatus = employee.status === 'active' ? 'inactive' : 'active'
    modal.confirm({
      title: nextStatus === 'active' ? '启用该员工？' : '停用该员工？',
      content:
        nextStatus === 'active'
          ? `${employee.name} 将重新参与人脸识别打卡。`
          : `${employee.name} 将无法继续刷脸打卡，历史考勤记录会保留。`,
      okText: nextStatus === 'active' ? '启用' : '停用',
      okButtonProps: { danger: nextStatus === 'inactive' },
      onOk: async () => {
        try {
          await employeeApi.update(employee.id, { status: nextStatus })
          message.success(nextStatus === 'active' ? '员工已启用' : '员工已停用')
          void loadEmployees()
          if (selected?.id === employee.id) {
            setSelected({ ...selected, status: nextStatus })
          }
        } catch (error) {
          message.error(apiError(error, '操作失败'))
        }
      },
    })
  }

  const submitDepartment = async () => {
    try {
      const values = await deptForm.validateFields()
      setDeptSaving(true)
      if (editingDept) {
        await departmentApi.update(editingDept.id, {
          name: values.name,
          code: values.code,
          description: values.description || null,
        })
        message.success('部门已更新')
      } else {
        await departmentApi.create({
          name: values.name,
          code: values.code,
          description: values.description || null,
        })
        message.success('部门已创建')
      }
      setEditingDept(null)
      deptForm.resetFields()
      await loadDepartments()
    } catch (error) {
      if (error && typeof error === 'object' && 'errorFields' in error) return
      message.error(apiError(error, '部门保存失败'))
    } finally {
      setDeptSaving(false)
    }
  }

  const editDepartment = (department: Department) => {
    setEditingDept(department)
    deptForm.setFieldsValue({
      name: department.name,
      code: department.code,
      description: department.description,
    })
  }

  const deleteDepartment = async (department: Department) => {
    try {
      await departmentApi.remove(department.id)
      message.success('部门已删除')
      await loadDepartments()
      void loadEmployees()
    } catch (error) {
      message.error(apiError(error, '删除失败'))
    }
  }

  const columns: ColumnsType<Employee> = [
    {
      title: '员工',
      key: 'employee',
      width: 200,
      fixed: 'left',
      render: (_, row) => (
        <div className="cell-employee">
          <EmployeeAvatar name={row.name} src={row.avatar_base64} size={40} />
          <div>
            <div className="cell-name">{row.name}</div>
            <div className="cell-sub">{row.employee_no}</div>
          </div>
        </div>
      ),
    },
    {
      title: '部门',
      dataIndex: 'department_name',
      key: 'department_name',
      width: 140,
      render: (value: string | null) => <span className="muted-text">{value || '未分配'}</span>,
    },
    {
      title: '职位',
      dataIndex: 'position',
      key: 'position',
      width: 140,
      render: (value: string | null) => value || <span className="muted-text">—</span>,
    },
    {
      title: '联系方式',
      key: 'contact',
      width: 210,
      render: (_, row) => (
        <div className="contact-cell">
          <div>{row.email || '—'}</div>
          <div className="cell-sub">{row.phone || '—'}</div>
        </div>
      ),
    },
    {
      title: '人脸底库',
      dataIndex: 'face_count',
      key: 'face_count',
      width: 118,
      align: 'center',
      render: (value: number) => (
        <span
          className={`face-count-tag ${
            value === 0 ? 'empty' : value < minImages ? 'low' : 'ready'
          }`}
        >
          {value === 0 ? '未录入' : `${value} 张`}
        </span>
      ),
    },
    {
      title: '入职日期',
      dataIndex: 'hire_date',
      key: 'hire_date',
      width: 118,
      render: (value: string | null) => (
        <span className="mono-text">{value ? dayjs(value).format('YYYY-MM-DD') : '—'}</span>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 96,
      render: (value: string) => (
        <StatusTag status={value} label={value === 'active' ? '在职' : '已停用'} />
      ),
    },
    {
      title: '操作',
      key: 'actions',
      width: 150,
      fixed: 'right',
      render: (_, row) => (
        <Space size={2}>
          <Tooltip title="查看档案 / 人脸底库">
            <Button
              type="text"
              size="small"
              icon={<IdcardOutlined />}
              onClick={() => openDrawer(row)}
            />
          </Tooltip>
          <Tooltip title="编辑资料">
            <Button type="text" size="small" icon={<EditOutlined />} onClick={() => openEdit(row)} />
          </Tooltip>
          <Dropdown
            menu={{
              items: [
                {
                  key: 'toggle',
                  icon: row.status === 'active' ? <StopOutlined /> : <UserOutlined />,
                  label: row.status === 'active' ? '停用员工' : '启用员工',
                  danger: row.status === 'active',
                },
              ],
              onClick: () => toggleStatus(row),
            }}
          >
            <Button type="text" size="small" icon={<MoreOutlined />} />
          </Dropdown>
        </Space>
      ),
    },
  ]

  return (
    <div className="employees-page">
      <div className="section-heading">
        <div>
          <h2 className="section-title">员工档案</h2>
          <p className="section-subtitle">
            共 {total} 名员工 · 人脸底库建议每人不少于 {minImages} 张
          </p>
        </div>
      </div>

      <div className="panel filter-panel">
        <div className="filter-controls">
          <Input.Search
            placeholder="搜索姓名 / 工号"
            allowClear
            style={{ width: 240 }}
            prefix={<SearchOutlined style={{ color: '#94A3B8' }} />}
            onSearch={(value) => {
              setSearch(value.trim())
              setPage(1)
            }}
          />
          <Select
            placeholder="全部部门"
            allowClear
            style={{ width: 160 }}
            value={departmentId}
            onChange={(value) => {
              setDepartmentId(value)
              setPage(1)
            }}
            options={departments.map((item) => ({ value: item.id, label: item.name }))}
          />
          <Select
            placeholder="全部状态"
            allowClear
            style={{ width: 130 }}
            value={status}
            onChange={(value) => {
              setStatus(value)
              setPage(1)
            }}
            options={statusOptions}
          />
          <Button icon={<ReloadOutlined />} onClick={() => loadEmployees()}>
            刷新
          </Button>
        </div>
        <div className="filter-actions">
          <Button icon={<ApartmentOutlined />} onClick={() => setDeptOpen(true)}>
            部门管理
          </Button>
          <Button type="primary" icon={<UserAddOutlined />} onClick={openCreate}>
            新增员工
          </Button>
        </div>
      </div>

      <div className="panel table-panel">
        <Table
          rowKey="id"
          columns={columns}
          dataSource={employees}
          loading={loading}
          scroll={{ x: 1180 }}
          locale={{
            emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="没有找到员工" />,
          }}
          pagination={{
            current: page,
            pageSize,
            total,
            showSizeChanger: true,
            pageSizeOptions: [10, 20, 50],
            showTotal: (count) => `共 ${count} 名员工`,
            onChange: (nextPage, nextSize) => {
              setPage(nextPage)
              setPageSize(nextSize)
            },
          }}
        />
      </div>

      <Modal
        title={editingEmployee ? '编辑员工资料' : '新增员工'}
        open={employeeModalOpen}
        onCancel={() => setEmployeeModalOpen(false)}
        onOk={submitEmployee}
        confirmLoading={employeeSaving}
        okText={editingEmployee ? '保存修改' : '创建员工'}
        cancelText="取消"
        width={620}
        destroyOnHidden
      >
        <Form form={employeeForm} layout="vertical" requiredMark={false} style={{ marginTop: 12 }}>
          <Row gutter={14}>
            <Col span={10}>
              <Form.Item
                name="employee_no"
                label="工号"
                rules={[{ required: true, message: '请输入工号' }]}
              >
                <Input placeholder="例如 I24029552" disabled={Boolean(editingEmployee)} />
              </Form.Item>
            </Col>
            <Col span={14}>
              <Form.Item
                name="name"
                label="姓名"
                rules={[{ required: true, message: '请输入姓名' }]}
              >
                <Input placeholder="员工真实姓名" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={14}>
            <Col span={12}>
              <Form.Item name="department_id" label="所属部门">
                <Select
                  allowClear
                  placeholder="选择部门"
                  options={departments.map((item) => ({ value: item.id, label: item.name }))}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="position" label="职位">
                <Input placeholder="例如 Java 后端工程师" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={14}>
            <Col span={12}>
              <Form.Item
                name="email"
                label="邮箱"
                rules={[{ type: 'email', message: '邮箱格式不正确' }]}
              >
                <Input placeholder="name@company.com" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="phone" label="手机号">
                <Input placeholder="可选" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={14}>
            <Col span={12}>
              <Form.Item name="hire_date" label="入职日期">
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="status" label="状态" initialValue="active">
                <Select options={statusOptions} />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      <Drawer
        title="员工档案"
        placement="right"
        width={680}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        destroyOnHidden
      >
        {selected ? (
          <div className="employee-drawer">
            <div className="profile-card">
              <EmployeeAvatar name={selected.name} src={selected.avatar_base64} size={72} />
              <div className="profile-copy">
                <div className="profile-name">
                  {selected.name}
                  <StatusTag
                    status={selected.status}
                    label={selected.status === 'active' ? '在职' : '已停用'}
                  />
                </div>
                <div className="profile-sub">
                  {selected.employee_no}
                  {selected.department_name ? ` · ${selected.department_name}` : ''}
                  {selected.position ? ` · ${selected.position}` : ''}
                </div>
                <div className="profile-faces">
                  人脸底库 <strong>{selected.face_count}</strong> 张
                  {selected.face_count < minImages ? (
                    <span className="profile-warning">建议补充至 {minImages} 张以上</span>
                  ) : (
                    <span className="profile-ok">底库充足</span>
                  )}
                </div>
              </div>
            </div>

            <Descriptions
              className="profile-descriptions"
              column={2}
              size="small"
              items={[
                { key: 'email', label: '邮箱', children: selected.email || '—' },
                { key: 'phone', label: '手机', children: selected.phone || '—' },
                {
                  key: 'hire',
                  label: '入职日期',
                  children: selected.hire_date
                    ? dayjs(selected.hire_date).format('YYYY-MM-DD')
                    : '—',
                },
                {
                  key: 'created',
                  label: '创建时间',
                  children: dayjs(selected.created_at).format('YYYY-MM-DD'),
                },
              ]}
            />

            <div className="face-section">
              <div className="panel-head face-section-head">
                <div>
                  <h3>人脸底库</h3>
                  <p>已录入 {faces.length} 张 · 系统会从每张照片提取 128 维特征向量</p>
                </div>
              </div>

              <Dragger
                multiple
                accept="image/*"
                beforeUpload={() => false}
                fileList={fileList}
                onChange={({ fileList: next }) => setFileList(next)}
                className="face-uploader"
              >
                <p className="ant-upload-drag-icon">
                  <InboxOutlined />
                </p>
                <p className="ant-upload-text">拖拽或点击上传人脸照片</p>
                <p className="ant-upload-hint">
                  建议 5–10 张正脸照，光照均匀、无口罩墨镜遮挡；支持 JPG / PNG
                </p>
              </Dragger>
              <div className="face-upload-actions">
                <span className="muted-text">
                  {fileList.length > 0 ? `已选择 ${fileList.length} 张照片` : '尚未选择照片'}
                </span>
                <Button
                  type="primary"
                  icon={<PlusOutlined />}
                  loading={enrolling}
                  disabled={fileList.length === 0}
                  onClick={enroll}
                >
                  开始录入
                </Button>
              </div>

              {enrollResult ? (
                <div className="enroll-results">
                  <div className="enroll-summary">
                    本次成功 <strong>{enrollResult.saved}</strong> 张，失败{' '}
                    <strong>{enrollResult.failed}</strong> 张，当前底库共{' '}
                    <strong>{enrollResult.face_count}</strong> 张
                  </div>
                  {enrollResult.results.map((result, index) => (
                    <div
                      key={`${result.filename}-${index}`}
                      className={`enroll-row ${result.success ? 'ok' : 'fail'}`}
                    >
                      <span className="enroll-file">{result.filename}</span>
                      <span className="enroll-message">{result.message}</span>
                    </div>
                  ))}
                </div>
              ) : null}

              <div className="face-grid">
                {facesLoading ? (
                  <div className="muted-text">正在加载人脸底库…</div>
                ) : faces.length === 0 ? (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="还没有录入人脸照片"
                  />
                ) : (
                  faces.map((face) => (
                    <div className="face-card" key={face.id}>
                      <div className="face-image">
                        {face.image_base64 ? (
                          <Image
                            src={
                              face.image_base64.startsWith('data:')
                                ? face.image_base64
                                : `data:image/jpeg;base64,${face.image_base64}`
                            }
                            width="100%"
                            height={132}
                            style={{ objectFit: 'cover' }}
                          />
                        ) : (
                          <div className="face-placeholder">
                            <UserOutlined />
                          </div>
                        )}
                        <Popconfirm
                          title="删除这张人脸照片？"
                          okText="删除"
                          cancelText="取消"
                          okButtonProps={{ danger: true }}
                          onConfirm={() => removeFace(face.id)}
                        >
                          <Button
                            className="face-delete"
                            danger
                            size="small"
                            icon={<DeleteOutlined />}
                          />
                        </Popconfirm>
                      </div>
                      <div className="face-meta">
                        <span>质量 {face.quality.toFixed(1)}</span>
                        <span>{dayjs(face.created_at).format('MM-DD')}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
              <div className="face-tip">
                <Tag bordered={false} color="geekblue">
                  提示
                </Tag>
                录入照片越多、角度越丰富，实际打卡时的识别鲁棒性越好。重复照片会被自动跳过。
              </div>
            </div>
          </div>
        ) : null}
      </Drawer>

      <Modal
        title="部门管理"
        open={deptOpen}
        onCancel={() => {
          setDeptOpen(false)
          setEditingDept(null)
          deptForm.resetFields()
        }}
        footer={null}
        width={600}
        destroyOnHidden
      >
        <Form form={deptForm} layout="vertical" requiredMark={false} style={{ marginTop: 8 }}>
          <Row gutter={12}>
            <Col span={9}>
              <Form.Item
                name="name"
                label="部门名称"
                rules={[{ required: true, message: '请输入部门名称' }]}
              >
                <Input placeholder="例如 技术部" />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item
                name="code"
                label="部门编码"
                rules={[{ required: true, message: '请输入编码' }]}
              >
                <Input placeholder="TECH" />
              </Form.Item>
            </Col>
            <Col span={9}>
              <Form.Item name="description" label="描述">
                <Input placeholder="可选" />
              </Form.Item>
            </Col>
          </Row>
          <Space style={{ marginBottom: 16 }}>
            <Button type="primary" loading={deptSaving} onClick={submitDepartment}>
              {editingDept ? '保存修改' : '添加部门'}
            </Button>
            {editingDept ? (
              <Button
                onClick={() => {
                  setEditingDept(null)
                  deptForm.resetFields()
                }}
              >
                取消编辑
              </Button>
            ) : null}
          </Space>
        </Form>

        <div className="dept-list">
          {departments.map((department) => (
            <div className="dept-row" key={department.id}>
              <div className="dept-main">
                <div className="dept-name">{department.name}</div>
                <div className="dept-sub">
                  {department.code} · {department.employee_count} 名员工
                </div>
              </div>
              <Space size={2}>
                <Button
                  type="text"
                  size="small"
                  icon={<EditOutlined />}
                  onClick={() => editDepartment(department)}
                />
                <Popconfirm
                  title="删除该部门？"
                  description="仅当部门下没有员工时才能删除。"
                  okText="删除"
                  cancelText="取消"
                  okButtonProps={{ danger: true }}
                  onConfirm={() => deleteDepartment(department)}
                >
                  <Button type="text" danger size="small" icon={<DeleteOutlined />} />
                </Popconfirm>
              </Space>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  )
}
