import { useState } from 'react'
import { Link, useParams, useNavigate } from 'react-router-dom'
import { Button, Card, Empty, Form, Input, InputNumber, Select, Segmented, Space, Tag, message } from 'antd'
import { useStore, uid, fmt, ended, avg, isPublic, MODES } from '../store'
import { Field, Title, Program } from '../ui'
const useInfo = () => {
  const { db } = useStore()
  return s => {
    const m = db.modules.find(m => m.id === s.moduleId), d = db.domains.find(d => d.id === m.domainId)
    const taken = db.enrollments.filter(e => e.sessionId === s.id).length
    return { m, d, trainer: db.users.find(u => u.id === m.trainerId), left: s.seats - taken,
      rating: avg(db.reviews.filter(r => db.sessions.find(x => x.id === r.sessionId)?.moduleId === m.id)) }
  }
}
export function Catalogue() {
  const { db } = useStore(), info = useInfo()
  const [f, setF] = useState({ dom: 'all' })
  const set = k => v => setF({ ...f, [k]: v?.target ? v.target.value : v })
  const list = db.sessions.filter(s => {
    if (!isPublic(db, s) || ended(s)) return false
    const { m, d, trainer } = info(s)
    return (f.dom === 'all' || d.id === f.dom || d.parent === f.dom) && (!f.sub || d.id === f.sub)
      && (!f.q || `${m.title} ${m.desc} ${d.name} ${m.chapters.flatMap(c => [c.title, ...c.items.map(i => i.title)]).join(' ')}`.toLowerCase().includes(f.q.toLowerCase()))
      && (f.max == null || s.price <= f.max) && (!f.date || s.date === f.date) && (!f.trainer || trainer.id === f.trainer)
      && (!f.mode || s.mode === f.mode || s.mode === 'both')
  })
  const opts = a => a.map(x => ({ value: x.id, label: x.name }))
  return <>
    <Title>Formations</Title>
    <Segmented value={f.dom} onChange={v => setF({ ...f, dom: v, sub: undefined })}
      options={[{ value: 'all', label: 'Toutes' }, ...opts(db.domains.filter(d => !d.parent))]} />
    <Space wrap className="filters">
      <Input.Search placeholder="Mot-clé" onChange={set('q')} />
      <Select allowClear placeholder="Sous-domaine" onChange={set('sub')} value={f.sub} options={opts(db.domains.filter(d => d.parent && (f.dom === 'all' || d.parent === f.dom)))} />
      <Select allowClear placeholder="Formateur" onChange={set('trainer')} options={opts(db.users.filter(u => u.role === 'trainer' && u.status === 'active'))} />
      <Select allowClear placeholder="Mode" onChange={set('mode')} options={[{ value: 'presentiel', label: 'Présentiel' }, { value: 'distance', label: 'À distance' }]} />
      <InputNumber placeholder="Tarif max (DH)" min={0} onChange={set('max')} />
      <Input type="date" onChange={set('date')} />
    </Space>
    {!list.length && <Empty description="Aucune séance ne correspond à ces filtres" />}
    {list.map(s => {
      const { m, d, trainer, left, rating } = info(s)
      return <article key={s.id} className="course">
        <div className="thumb"><span>{s.price} DH</span><strong>{d.name}</strong><span>{s.date}</span></div>
        <div className="body"><h3>{m.title} <small>★ {rating}</small></h3><p>{m.desc}</p>
          <Tag>{trainer.name}</Tag><Tag>{MODES[s.mode]}</Tag><Tag>{left > 0 ? `${left} places` : 'Complet'}</Tag></div>
        <Link to={`/seance/${s.id}`}><Button type="primary" shape="round">Voir le programme</Button></Link>
      </article>
    })}
  </>
}
export function Detail() {
  const { id } = useParams(), { db, act, user, setMe } = useStore(), info = useInfo(), go = useNavigate()
  const s = db.sessions.find(x => x.id === id)
  if (!s || !isPublic(db, s)) return <Empty description="Séance indisponible" />
  const { m, trainer, left } = info(s)
  const minutes = (new Date(`${s.date}T${s.end}`) - new Date(`${s.date}T${s.start}`)) / 60000
  const enroll = async v => {
    const r = await act('post', `/sessions/${id}/enroll`, v)
    if (r) { message.success('Inscription enregistrée'); setMe(r); go('/apprenant') }
  }
  return <div className="cols">
    <Card title={m.title}>
      <p>{trainer.name} · {s.date}, {s.start} – {s.end} ({fmt(minutes)})<br />{MODES[s.mode]} · {s.price} DH</p>
      <h3>Au programme de la séance</h3><Program module={m} only={s.itemIds} />
      <h3>Programme complet</h3><Program module={m} />
    </Card>
    <Card title={`S’inscrire (${Math.max(left, 0)} places)`}>
      {ended(s) || left <= 0 ? <p>Les inscriptions sont fermées.</p> :
        <Form layout="vertical" onFinish={enroll} initialValues={{ email: user?.email, mode: s.mode === 'both' ? 'presentiel' : s.mode }}>
          <Field name="name" label="Nom et prénom"><Input /></Field>
          <Field name="email" label="E-mail" rules={[{ required: true, type: 'email' }]}><Input /></Field>
          <Field name="password" label="Mot de passe (6 caractères min.)" rules={[{ required: true, min: 6 }]}><Input.Password /></Field>
          <Field name="phone" label="Téléphone"><Input /></Field>
          <Field name="mode" label="Participation"><Select options={(s.mode === 'both' ? ['presentiel', 'distance'] : [s.mode]).map(v => ({ value: v, label: MODES[v] }))} /></Field>
          <Button type="primary" htmlType="submit" block>S’inscrire</Button>
        </Form>}
    </Card>
  </div>
}
export function Login() {
  const { act, setMe } = useStore()
  const login = async v => { const r = await act('post', '/login', v); if (r) setMe(r) }
  return <Card title="Connexion" className="narrow"><Form layout="vertical" onFinish={login}>
    <Field name="email" label="E-mail"><Input /></Field>
    <Field name="password" label="Mot de passe"><Input.Password /></Field>
    <Button type="primary" htmlType="submit" block>Se connecter</Button>
  </Form></Card>
}
export function Register() {
  const { db, act, setMe } = useStore(), go = useNavigate()
  const [photo, setPhoto] = useState()
  const read = e => {
    const file = e.target.files[0]
    if (!file || file.size > 500000) return message.error('Choisissez une image de moins de 500 Ko')
    const r = new FileReader(); r.onload = () => setPhoto(r.result); r.readAsDataURL(file)
  }
  const save = async v => { const r = await act('post', '/register', { ...v, photo }); if (r) { setMe(r); go('/formateur') } }
  return <Card title="Créer mon espace formateur" className="narrow"><Form layout="vertical" onFinish={save}>
    <Field name="name" label="Nom et prénom"><Input /></Field>
    <Field name="email" label="E-mail" rules={[{ required: true, type: 'email' }]}><Input /></Field>
    <Field name="phone" label="Téléphone"><Input /></Field>
    <Field name="password" label="Mot de passe"><Input.Password /></Field>
    <Form.Item label="Photo de profil"><input type="file" accept="image/*" onChange={read} /></Form.Item>
    <Field name="bio" label="Qualifications et expériences"><Input.TextArea rows={3} /></Field>
    <Field name="domainIds" label="Domaines et spécialités"><Select mode="multiple" options={db.domains.map(d => ({ value: d.id, label: d.name }))} /></Field>
    <Button type="primary" htmlType="submit" block>Envoyer ma demande</Button>
  </Form></Card>
}
