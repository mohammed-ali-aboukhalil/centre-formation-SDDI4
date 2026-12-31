import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { ConfigProvider } from 'antd'
import fr from 'antd/locale/fr_FR'
import App from './App'
import { Store } from './store'
import './styles.css'
createRoot(document.getElementById('root')).render(
  <ConfigProvider locale={fr} theme={{ token: { colorPrimary: '#2f5fe3', borderRadius: 10 } }}>
    <BrowserRouter><Store><App /></Store></BrowserRouter>
  </ConfigProvider>)
