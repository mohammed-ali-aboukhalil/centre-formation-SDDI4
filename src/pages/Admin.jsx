import { useState } from 'react'
import { Button, Card, Form, Input, Modal, Select, Space, Statistic, Table, Tabs, message } from 'antd'
import { useStore, uid, avg } from '../store'
import { Field, Title, Status, Program } from '../ui'
export default function Admin() {
  const { db, act } = useStore()
  const [refused, setRefused] = useState(), [reason, setReason] = useState('')
  const trainers = db.users.filter(u => u.role === 'trainer'), pending = db.modules.filter(m => m.status === 'pending')
  const setStatus = (table, id, status, reason) => act('put', `/${table}/${id}/status`, { status, reason })
  const addDomain = v => act('post', '/domains', v)
  const rename = (id, name) => name.trim() && act('put', `/domains/${id}`, { name: name.trim() })
  const remove = id => act('delete', `/domains/${id}`)
  const stats = [['Formateurs à valider', trainers.filter(t => t.status === 'pending').length], ['Contenus à valider', pending.length],
    ['Inscriptions', db.enrollments.length], ['Séances', db.sessions.length], ['Note moyenne', avg(db.reviews)]]
  return <><Title>Administration</Title>
    <div className="stats">{stats.map(([t, v]) => <Card key={t}><Statistic title={t} value={v} /></Card>)}</div>
    <Tabs items={[
      { key: 'u', label: 'Utilisateurs et formateurs', children: <Table rowKey="id" dataSource={trainers} scroll={{ x: true }} columns={[
        { title: 'Formateur', render: (_, u) => <>{u.photo && <img className="avatar" src={u.photo} alt="" />} <b>{u.name}</b><br />{u.email} {u.phone}<br />{u.bio}<br />{u.domainIds?.map(i => db.domains.find(d => d.id === i)?.name).join(', ')}</> },
        { title: 'Statut', render: (_, u) => <Status value={u.status} /> },
        { title: 'Actions', render: (_, u) => <Space wrap><Button onClick={() => setStatus('users', u.id, 'active')}>Valider</Button><Button danger onClick={() => setStatus('users', u.id, 'suspended')}>Suspendre</Button></Space> }]} /> },
      { key: 'c', label: 'Contenus', children: db.modules.map(m => <Card key={m.id} title={m.title} extra={<Status value={m.status} />}>
        <Program module={m} />
        {m.status === 'pending' && <p><Space><Button type="primary" onClick={() => setStatus('modules', m.id, 'approved')}>Valider</Button><Button danger onClick={() => setRefused(m.id)}>Refuser</Button></Space></p>}
      </Card>) },
      { key: 'd', label: 'Domaines', children: <>
        <Form layout="inline" onFinish={addDomain}>
          <Field name="name"><Input placeholder="Nom" /></Field>
          <Field name="parent" optional><Select allowClear placeholder="Domaine parent" style={{ width: 200 }} options={db.domains.filter(d => !d.parent).map(d => ({ value: d.id, label: d.name }))} /></Field>
          <Button htmlType="submit" type="primary">Ajouter</Button>
        </Form>
        <Table rowKey="id" dataSource={db.domains} columns={[
          { title: 'Nom (modifiable)', render: (_, d) => <Input key={d.name} defaultValue={d.name} onBlur={e => rename(d.id, e.target.value)} /> },
          { title: 'Parent', render: (_, d) => db.domains.find(x => x.id === d.parent)?.name },
          { render: (_, d) => <Button danger onClick={() => remove(d.id)}>Supprimer</Button> }]} /></> }]} />
    <Modal title="Motif du refus" open={!!refused} onCancel={() => setRefused()} okButtonProps={{ disabled: !reason.trim() }}
      onOk={() => { setStatus('modules', refused, 'rejected', reason); setRefused(); setReason('') }}>
      <Input.TextArea value={reason} onChange={e => setReason(e.target.value)} /></Modal>
  </>
}
