import { useEffect, useMemo, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  App as AntApp,
  Avatar,
  Button,
  Drawer,
  Dropdown,
  Form,
  Input,
  Modal,
} from 'antd'
import {
  BarChartOutlined,
  CalendarOutlined,
  DashboardOutlined,
  DownOutlined,
  HistoryOutlined,
  KeyOutlined,
  LogoutOutlined,
  MenuOutlined,
  ScanOutlined,
  ScheduleOutlined,
  SettingOutlined,
  TeamOutlined,
  ThunderboltOutlined,
  UserOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import BrandMark from '../components/BrandMark'
import LanguageSwitch from '../components/LanguageSwitch'
import { useAuth } from '../auth/AuthContext'
import { authApi, recognitionApi } from '../api'
import { apiError } from '../api/client'
import { dateFormat, useI18n } from '../i18n'

interface NavItem {
  to: string
  label: string
  icon: React.ReactNode
  adminOnly?: boolean
  employeeOnly?: boolean
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: '数据仪表盘', icon: <DashboardOutlined />, adminOnly: true },
  { to: '/attendance', label: '考勤记录', icon: <ScheduleOutlined />, adminOnly: true },
  { to: '/employees', label: '员工管理', icon: <TeamOutlined />, adminOnly: true },
  { to: '/kiosk', label: '人脸打卡', icon: <ScanOutlined /> },
  { to: '/my-attendance', label: '我的考勤', icon: <CalendarOutlined />, employeeOnly: true },
  { to: '/logs', label: '识别日志', icon: <HistoryOutlined />, adminOnly: true },
  { to: '/evaluation', label: '模型评估', icon: <BarChartOutlined />, adminOnly: true },
  { to: '/settings', label: '系统设置', icon: <SettingOutlined />, adminOnly: true },
]

const PAGE_META: { prefix: string; title: string; subtitle: string }[] = [
  { prefix: '/employees', title: '员工管理', subtitle: '维护员工档案、部门归属与人脸底库' },
  { prefix: '/attendance', title: '考勤记录', subtitle: '查询、补录并导出考勤数据' },
  { prefix: '/kiosk', title: '智能打卡台', subtitle: '实时人脸识别 · 眨眼活体检测 · 自动签到签退' },
  { prefix: '/logs', title: '识别日志', subtitle: '每一次识别尝试都有迹可循' },
  { prefix: '/evaluation', title: '模型评估', subtitle: 'SFace 与 dlib 的离线基准对比' },
  { prefix: '/settings', title: '系统设置', subtitle: '工作时间、识别阈值与活体策略' },
  { prefix: '/my-attendance', title: '我的考勤', subtitle: '查看个人出勤记录与异常情况' },
  { prefix: '/', title: '数据仪表盘', subtitle: '今日出勤概况与最近动态' },
]

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { user, logout } = useAuth()
  const { t } = useI18n()
  const navigate = useNavigate()
  const [engine, setEngine] = useState<{ engine: string; gallery_faces: number } | null>(null)

  useEffect(() => {
    recognitionApi
      .engine()
      .then(setEngine)
      .catch(() => setEngine(null))
  }, [])

  const items = NAV_ITEMS.filter((item) => {
    if (item.adminOnly) return user?.role === 'admin'
    if (item.employeeOnly) return user?.role === 'employee'
    return true
  })

  const handleLogout = () => {
    logout()
    onNavigate?.()
    navigate('/login', { replace: true })
  }

  return (
    <div className="sidebar-inner">
      <div className="brand">
        <BrandMark size={42} />
        <div className="brand-copy">
          <div className="brand-name">FaceAttend</div>
          <div className="brand-sub">{t('企业人脸考勤平台')}</div>
        </div>
      </div>

      <div className="nav-section-title">{t('工作空间')}</div>
      <nav className="side-nav">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
            onClick={onNavigate}
          >
            <span className="nav-icon">{item.icon}</span>
            <span className="nav-label">{t(item.label)}</span>
            {item.to === '/kiosk' ? <span className="nav-live">Live</span> : null}
          </NavLink>
        ))}
      </nav>

      <div className="sidebar-spacer" />

      <div className="engine-card">
        <div className="engine-status">
          <span className="live-dot" />
          {t('识别引擎在线')}
        </div>
        <div className="engine-name">{engine ? engine.engine.toUpperCase() : 'LOADING'}</div>
        <div className="engine-meta">
          {engine
            ? t('{count} 张人脸底库', { count: engine.gallery_faces })
            : t('正在连接识别服务…')}
        </div>
      </div>

      <div className="sidebar-user">
        <Avatar
          size={38}
          style={{ background: 'linear-gradient(135deg,#6366F1,#8B5CF6)', fontWeight: 700 }}
          icon={<UserOutlined />}
        />
        <div className="sidebar-user-copy">
          <div className="sidebar-user-name">{user?.employee_name || user?.username}</div>
          <div className="sidebar-user-role">
            {user?.role === 'admin' ? t('系统管理员') : t('员工账号')}
          </div>
        </div>
        <button className="icon-ghost" title={t('退出登录')} onClick={handleLogout}>
          <LogoutOutlined />
        </button>
      </div>
    </div>
  )
}

export default function MainLayout() {
  const { user, logout } = useAuth()
  const { t } = useI18n()
  const navigate = useNavigate()
  const location = useLocation()
  const { message } = AntApp.useApp()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [passwordOpen, setPasswordOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form] = Form.useForm()

  const meta = useMemo(() => {
    return (
      PAGE_META.find((entry) => entry.prefix !== '/' && location.pathname.startsWith(entry.prefix)) ||
      PAGE_META[PAGE_META.length - 1]
    )
  }, [location.pathname])

  const handleLogout = () => {
    logout()
    navigate('/login', { replace: true })
  }

  const handleChangePassword = async () => {
    try {
      const values = await form.validateFields()
      setSaving(true)
      await authApi.changePassword(values.old_password, values.new_password)
      message.success(t('密码已修改，下次登录请使用新密码'))
      setPasswordOpen(false)
      form.resetFields()
    } catch (error) {
      if (error && typeof error === 'object' && 'errorFields' in error) return
      message.error(apiError(error))
    } finally {
      setSaving(false)
    }
  }

  const dropdownItems = [
    {
      key: 'identity',
      disabled: true,
      label: (
        <div className="dropdown-identity">
          <div className="dropdown-name">{user?.employee_name || user?.username}</div>
          <div className="dropdown-role">
            {user?.role === 'admin'
              ? t('系统管理员')
              : user?.department_name || t('员工账号')}
          </div>
        </div>
      ),
    },
    { type: 'divider' as const },
    { key: 'password', icon: <KeyOutlined />, label: t('修改密码') },
    { key: 'logout', icon: <LogoutOutlined />, label: t('退出登录'), danger: true },
  ]

  const onDropdownClick = ({ key }: { key: string }) => {
    if (key === 'password') {
      form.resetFields()
      setPasswordOpen(true)
    }
    if (key === 'logout') handleLogout()
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <SidebarContent />
      </aside>

      <Drawer
        open={mobileOpen}
        placement="left"
        width={272}
        closable={false}
        onClose={() => setMobileOpen(false)}
        styles={{ body: { padding: 0, background: '#0F172A' } }}
        className="mobile-drawer"
      >
        <SidebarContent onNavigate={() => setMobileOpen(false)} />
      </Drawer>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-title-wrap">
            <button className="mobile-menu-btn" onClick={() => setMobileOpen(true)}>
              <MenuOutlined />
            </button>
            <div>
              <h1 className="page-title">{t(meta.title)}</h1>
              <p className="page-subtitle">{t(meta.subtitle)}</p>
            </div>
          </div>

          <div className="topbar-actions">
            <LanguageSwitch className="topbar-lang" />
            <div className="date-chip">
              <CalendarOutlined />
              <span>{dayjs().format(dateFormat('M月D日 dddd', 'MMM D, dddd'))}</span>
            </div>
            <Button
              type="primary"
              className="kiosk-cta"
              icon={<ThunderboltOutlined />}
              onClick={() => navigate('/kiosk')}
            >
              {t('实时打卡')}
            </Button>
            <Dropdown
              menu={{ items: dropdownItems, onClick: onDropdownClick }}
              placement="bottomRight"
              trigger={['click']}
            >
              <button className="topbar-user" aria-label={t('账号菜单')}>
                <Avatar
                  size={32}
                  style={{
                    background: 'linear-gradient(135deg,#6366F1,#8B5CF6)',
                    fontWeight: 700,
                  }}
                  icon={<UserOutlined />}
                />
                <span className="topbar-user-copy">
                  <span className="topbar-user-name">
                    {user?.employee_name || user?.username}
                  </span>
                  <span className="topbar-user-role">
                    {user?.role === 'admin' ? t('系统管理员') : t('员工账号')}
                  </span>
                </span>
                <DownOutlined className="topbar-user-chevron" />
              </button>
            </Dropdown>
          </div>
        </header>

        <main className="content">
          <Outlet />
        </main>
      </div>

      <Modal
        title={t('修改登录密码')}
        open={passwordOpen}
        onCancel={() => setPasswordOpen(false)}
        onOk={handleChangePassword}
        confirmLoading={saving}
        okText={t('确认修改')}
        cancelText={t('取消')}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" requiredMark={false} style={{ marginTop: 16 }}>
          <Form.Item
            name="old_password"
            label={t('当前密码')}
            rules={[{ required: true, message: t('请输入当前密码') }]}
          >
            <Input.Password placeholder={t('请输入当前密码')} autoComplete="current-password" />
          </Form.Item>
          <Form.Item
            name="new_password"
            label={t('新密码')}
            rules={[
              { required: true, message: t('请输入新密码') },
              { min: 6, message: t('密码至少 6 位') },
            ]}
          >
            <Input.Password placeholder={t('至少 6 位字符')} autoComplete="new-password" />
          </Form.Item>
          <Form.Item
            name="confirm"
            label={t('确认新密码')}
            dependencies={['new_password']}
            rules={[
              { required: true, message: t('请再次输入新密码') },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || getFieldValue('new_password') === value) return Promise.resolve()
                  return Promise.reject(new Error(t('两次输入的密码不一致')))
                },
              }),
            ]}
          >
            <Input.Password placeholder={t('再次输入新密码')} autoComplete="new-password" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
