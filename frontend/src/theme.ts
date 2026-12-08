import type { ThemeConfig } from 'antd'

export const theme: ThemeConfig = {
  token: {
    colorPrimary: '#4F46E5',
    colorInfo: '#4F46E5',
    colorSuccess: '#10B981',
    colorWarning: '#F59E0B',
    colorError: '#EF4444',
    borderRadius: 10,
    fontFamily:
      'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
    colorText: '#1F2937',
    colorTextSecondary: '#6B7280',
    colorBorder: '#E5E7EB',
    colorBgLayout: '#F5F7FA',
    controlHeight: 38,
  },
  components: {
    Button: {
      borderRadius: 10,
      controlHeight: 38,
      fontWeight: 600,
      primaryShadow: '0 8px 18px -8px rgba(79,70,229,.65)',
    },
    Card: {
      borderRadiusLG: 18,
    },
    Table: {
      headerBg: '#F8FAFC',
      headerColor: '#64748B',
      headerSplitColor: 'transparent',
      borderColor: '#F1F5F9',
      rowHoverBg: '#F8FAFF',
      cellPaddingBlock: 14,
    },
    Input: { borderRadius: 10 },
    Select: { borderRadius: 10 },
    Modal: { borderRadiusLG: 18 },
    Drawer: { borderRadiusLG: 18 },
    Menu: { itemBorderRadius: 10 },
    Tag: { borderRadiusSM: 6 },
    Progress: { defaultColor: '#4F46E5' },
  },
}
