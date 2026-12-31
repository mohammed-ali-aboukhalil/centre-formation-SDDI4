import { createContext, useContext, useEffect, useState } from 'react'
import axios from 'axios'
import { io } from 'socket.io-client'
import { Spin, message } from 'antd'
const Ctx = createContext(), api = axios.create({ baseURL: '/api' })
const saved = () => JSON.parse(sessionStorage.getItem('me'))
api.interceptors.request.use(c => { const t = saved()?.token; if (t) c.headers.Authorization = `Bearer ${t}`; return c })
export const uid = () => Math.random().toString(36).slice(2, 9)
export const chMin = c => c.items.reduce((s, i) => s + Number(i.min || 0), 0)
export const modMin = m => m.chapters.reduce((s, c) => s + chMin(c), 0)
export const fmt = n => n < 60 ? `${n} min` : `${Math.floor(n / 60)} h ${String(n % 60).padStart(2, '0')} min`
export const ended = s => new Date(`${s.date}T${s.end}`) < new Date()
export const avg = a => a.length ? (a.reduce((s, r) => s + r.stars, 0) / a.length).toFixed(1) : '–'
export const MODES = { presentiel: 'Présentiel', distance: 'À distance', both: 'Présentiel ou à distance' }
export const isPublic = (db, s) => {
  const m = db.modules.find(m => m.id === s.moduleId)
  return m?.status === 'approved' && db.users.find(u => u.id === m.trainerId)?.status === 'active'
}
export function Store({ children }) {
  const [db, setDb] = useState(), [me, set] = useState(saved)
  const setMe = v => { sessionStorage.setItem('me', JSON.stringify(v)); setDb(); set(v) }
  useEffect(() => {
    let alive = true
    const load = () => api.get('/state').then(r => alive && setDb(r.data))
      .catch(e => e.response?.status === 401 ? setMe(null) : message.error('Serveur inaccessible'))
    load()
    const socket = io({ auth: { token: me?.token } })
    socket.on('connect', load); socket.on('refresh', load)
    socket.on('presence', () => { load(); message.info('Vérification de présence en cours') })
    return () => { alive = false; socket.disconnect() }
  }, [me])
  const act = (method, url, data) => api({ method, url, data }).then(r => r.data)
    .catch(e => { message.error(e.response?.data?.error || 'Erreur serveur') })
  if (!db) return <Spin size="large" fullscreen />
  const user = me && (db.users.find(u => u.id === me.user.id) || me.user)
  return <Ctx.Provider value={{ db, user, setMe, act }}>{children}</Ctx.Provider>
}
export const useStore = () => useContext(Ctx)
