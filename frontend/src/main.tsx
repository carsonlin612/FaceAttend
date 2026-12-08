import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { App as AntApp, ConfigProvider } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import enUS from 'antd/locale/en_US'
import 'dayjs/locale/zh-cn'
import App from './App'
import { AuthProvider } from './auth/AuthContext'
import { I18nProvider, useI18n } from './i18n'
import { theme } from './theme'
import './styles.css'

function Root() {
  const { lang } = useI18n()
  return (
    <ConfigProvider theme={theme} locale={lang === 'zh' ? zhCN : enUS}>
      <AntApp>
        <BrowserRouter>
          <AuthProvider>
            <App />
          </AuthProvider>
        </BrowserRouter>
      </AntApp>
    </ConfigProvider>
  )
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <I18nProvider>
      <Root />
    </I18nProvider>
  </React.StrictMode>,
)
