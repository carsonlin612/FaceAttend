import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { App as AntApp, Button, Form, Input } from 'antd'
import {
  AuditOutlined,
  LockOutlined,
  SafetyCertificateOutlined,
  ScanOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons'
import BrandMark from '../components/BrandMark'
import { useAuth } from '../auth/AuthContext'
import { apiError } from '../api/client'

interface LoginForm {
  username: string
  password: string
}

const PLATFORM_MODULES = [
  {
    icon: <TeamOutlined />,
    title: '组织与员工',
    text: '部门、员工档案与账号权限',
  },
  {
    icon: <ScanOutlined />,
    title: '人脸考勤',
    text: '实时识别、活体检测与签到签退',
  },
  {
    icon: <AuditOutlined />,
    title: '审计与报表',
    text: '识别日志、考勤统计与数据导出',
  },
]

export default function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const { message } = AntApp.useApp()
  const [form] = Form.useForm<LoginForm>()
  const [submitting, setSubmitting] = useState(false)

  const submit = async (values: LoginForm) => {
    setSubmitting(true)
    try {
      const user = await login(values.username.trim(), values.password)
      message.success(`欢迎回来，${user.employee_name || user.username}`)
      const from = (location.state as { from?: string } | null)?.from
      if (from && from !== '/login') {
        navigate(from, { replace: true })
      } else {
        navigate(user.role === 'admin' ? '/' : '/my-attendance', { replace: true })
      }
    } catch (error) {
      message.error(apiError(error, '登录失败，请检查账号和密码'))
    } finally {
      setSubmitting(false)
    }
  }

  const fillDemo = (role: 'admin' | 'employee') => {
    form.setFieldsValue(
      role === 'admin'
        ? { username: 'admin', password: 'Admin@123' }
        : { username: 'carson', password: 'Employee@123' },
    )
  }

  return (
    <div className="login-page">
      <section className="login-brand">
        <div className="login-brand-top">
          <BrandMark size={40} />
          <div>
            <div className="login-brand-name">FaceAttend</div>
            <div className="login-brand-sub">企业人脸考勤平台</div>
          </div>
        </div>

        <div className="login-brand-body">
          <div className="login-kicker">WORKFORCE ATTENDANCE</div>
          <h1>
            企业考勤
            <br />
            管理平台
          </h1>
          <p className="login-lead">
            面向组织与员工的人脸考勤管理，覆盖人脸底库、实时打卡、考勤统计与识别审计。
          </p>

          <div className="login-modules">
            {PLATFORM_MODULES.map((module) => (
              <div className="login-module" key={module.title}>
                <div className="login-module-icon">{module.icon}</div>
                <div className="login-module-copy">
                  <div className="login-module-title">{module.title}</div>
                  <div className="login-module-text">{module.text}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="login-brand-foot">© 2026 FaceAttend</div>
      </section>

      <section className="login-form-pane">
        <div className="login-form-wrap">
          <div className="login-form-card">
            <div className="login-form-head">
              <div className="login-form-eyebrow">管理控制台</div>
              <h2>账号登录</h2>
              <p>请输入企业账号与密码。</p>
            </div>

            <Form
              form={form}
              layout="vertical"
              size="large"
              requiredMark={false}
              onFinish={submit}
              initialValues={{ username: '', password: '' }}
            >
              <Form.Item
                name="username"
                label="账号"
                rules={[{ required: true, message: '请输入账号' }]}
              >
                <Input
                  prefix={<UserOutlined />}
                  placeholder="请输入企业账号"
                  autoComplete="username"
                  autoFocus
                  spellCheck={false}
                />
              </Form.Item>
              <Form.Item
                name="password"
                label="密码"
                rules={[{ required: true, message: '请输入密码' }]}
              >
                <Input.Password
                  prefix={<LockOutlined />}
                  placeholder="请输入登录密码"
                  autoComplete="current-password"
                />
              </Form.Item>

              <Button
                type="primary"
                htmlType="submit"
                block
                loading={submitting}
                autoInsertSpace={false}
                className="login-submit"
              >
                登录
              </Button>
            </Form>

            <div className="login-demo">
              <div className="login-demo-head">
                <span>演示环境</span>
                <span>点击填充账号</span>
              </div>
              <div className="demo-actions">
                <button type="button" className="demo-account" onClick={() => fillDemo('admin')}>
                  <span className="demo-role">管理员</span>
                  <span className="demo-cred">admin / Admin@123</span>
                </button>
                <button
                  type="button"
                  className="demo-account"
                  onClick={() => fillDemo('employee')}
                >
                  <span className="demo-role">员工</span>
                  <span className="demo-cred">carson / Employee@123</span>
                </button>
              </div>
            </div>

            <div className="login-footnote">
              <SafetyCertificateOutlined /> 密码经 Argon2 哈希存储 · 会话使用 JWT 鉴权
            </div>
          </div>

          <footer className="login-footer">© 2026 FaceAttend. 保留所有权利。</footer>
        </div>
      </section>
    </div>
  )
}
