import { useState } from 'react'
import { Alert, Button, Card, Checkbox, Form, Input, InputNumber, Rate, Select, Space, Table, Tabs, message } from 'antd'
import { useStore, uid, fmt, modMin, avg, ended, MODES } from '../store'
import { Field, Title, Status, Program } from '../ui'
const opt = (value, label) => ({ value, label })
function ModuleForm({ initial, onDone }) {
  const { db, act } = useStore()
  const save = v => {
    const chapters = v.chapters.map(c => ({ ...c, id: c.id || uid(), items: (c.items || []).map(i => ({ ...i, id: i.id || uid() })) }))
    act('post', '/modules', { ...v, chapters, id: initial?.id }).then(r => r && (message.success('Module envoyé pour validation'), onDone()))
  }
  return <Form layout="vertical" onFinish={save} initialValues={initial || { chapters: [{ items: [{}] }] }}>
    <Field name="title" label="Titre"><Input /></Field>
    <Field name="desc" label="Description"><Input /></Field>
    <Field name="domainId" label="Sous-domaine"><Select options={db.domains.filter(d => d.parent).map(d => opt(d.id, d.name))} /></Field>
    <Form.List name="chapters">{(chapters, ch) => <>
      {chapters.map(c => <Card key={c.key} size="small" extra={<Button danger type="link" onClick={() => ch.remove(c.name)}>Retirer</Button>}>
        <Form.Item name={[c.name, 'id']} hidden><Input /></Form.Item>
        <Field name={[c.name, 'title']} label="Titre du chapitre"><Input /></Field>
        <Form.List name={[c.name, 'items']}>{(items, it) => <>
          {items.map(i => <Space key={i.key} align="baseline" wrap>
            <Form.Item name={[i.name, 'id']} hidden><Input /></Form.Item>
            <Field name={[i.name, 'title']}><Input placeholder="Élément" /></Field>
            <Field name={[i.name, 'min']}><InputNumber min={1} placeholder="Minutes" /></Field>
            <Button type="link" onClick={() => it.remove(i.name)}>Retirer</Button></Space>)}
          <Button onClick={() => it.add()}>Ajouter un élément</Button></>}</Form.List>
      </Card>)}
      <Button onClick={() => ch.add({ items: [{}] })}>Ajouter un chapitre</Button></>}</Form.List>
    <p><Space><Button type="primary" htmlType="submit">Enregistrer et soumettre</Button><Button onClick={onDone}>Annuler</Button></Space></p>
  </Form>
}
function SessionForm({ modules }) {
  const { act } = useStore(), [form] = Form.useForm()
  const module = modules.find(m => m.id === Form.useWatch('moduleId', form))
  const save = v => {
    if (v.end <= v.start) return message.error('L’heure de fin doit suivre l’heure de début')
    act('post', '/sessions', v).then(r => r && (form.resetFields(), message.success('Séance programmée')))
  }
  return <Form form={form} layout="vertical" onFinish={save} onValuesChange={c => c.moduleId && form.setFieldValue('itemIds', [])}>
    <Field name="moduleId" label="Module validé"><Select options={modules.map(m => opt(m.id, m.title))} /></Field>
    <Field name="itemIds" label="Chapitres et éléments à aborder"><Select mode="multiple" options={module?.chapters.map(c => ({ label: c.title, options: c.items.map(i => opt(i.id, i.title)) }))} /></Field>
    <Space wrap>
      <Field name="date" label="Date"><Input type="date" /></Field>
      <Field name="start" label="Début"><Input type="time" /></Field>
      <Field name="end" label="Fin (durée calculée)"><Input type="time" /></Field>
      <Field name="price" label="Tarif (DH)"><InputNumber min={0} /></Field>
      <Field name="seats" label="Places"><InputNumber min={1} /></Field>
      <Field name="mode" label="Mode"><Select style={{ width: 220 }} options={Object.entries(MODES).map(([v, l]) => opt(v, l))} /></Field>
    </Space><br /><Button type="primary" htmlType="submit">Programmer la séance</Button>
  </Form>
}
function Quiz({ sid }) {
  const { db, act } = useStore(), [form] = Form.useForm()
  const quiz = db.quizzes.find(q => q.sessionId === sid)
  const results = db.results.filter(r => r.sessionId === sid)
  const add = v => {
    const choices = v.choices.split('\n').map(x => x.trim()).filter(Boolean)
    if (choices.length < 2 || v.answer > choices.length) return message.error('Vérifiez les propositions et le numéro de la bonne réponse')
    act('post', `/sessions/${sid}/questions`, { q: v.q, choices, answer: v.answer - 1, points: v.points }).then(r => r && form.resetFields())
  }
  return <>
    <ol>{quiz?.questions.map((q, i) => <li key={i}>{q.q} (réponse : {q.choices[q.answer]}, {q.points} pts)</li>)}</ol>
    {results.length ? <p>Des apprenants ont répondu : le QCM est verrouillé.</p> : <Form form={form} layout="vertical" onFinish={add}>
      <Field name="q" label="Énoncé"><Input /></Field>
      <Field name="choices" label="Propositions (une par ligne)"><Input.TextArea rows={4} /></Field>
      <Space><Field name="answer" label="N° de la bonne réponse"><InputNumber min={1} /></Field><Field name="points" label="Points"><InputNumber min={1} /></Field></Space>
      <br /><Button htmlType="submit">Ajouter la question</Button></Form>}
    <Table rowKey="email" dataSource={results} columns={[{ title: 'Apprenant', dataIndex: 'email' }, { title: 'Score', render: (_, r) => `${r.score} / ${r.total}` }]} />
  </>
}
function Follow({ s }) {
  const { db, act } = useStore()
  const list = db.enrollments.filter(e => e.sessionId === s.id), distant = list.filter(e => e.mode === 'distance')
  const checks = db.checks.filter(c => c.sessionId === s.id), reviews = db.reviews.filter(r => r.sessionId === s.id)
  const launch = () => act('post', `/sessions/${s.id}/checks`)
  return <>
    <h3>Inscrits</h3>
    <Table rowKey="id" dataSource={list} scroll={{ x: true }} columns={[
      { title: 'Nom', dataIndex: 'name' }, { title: 'E-mail', dataIndex: 'email' }, { title: 'Téléphone', dataIndex: 'phone' },
      { title: 'Mode', render: (_, e) => MODES[e.mode] },
      { title: 'A participé', render: (_, e) => <Checkbox checked={e.attended} onChange={x => act('put', `/enrollments/${e.id}/attended`, { attended: x.target.checked })} /> },
      { title: 'Taux de réponse', render: (_, e) => { const mine = checks.filter(c => c.emails.includes(e.email)); return mine.length ? `${Math.round(100 * mine.filter(c => c.present.includes(e.email)).length / mine.length)} %` : '–' } }]} />
    {s.mode !== 'presentiel' && <><h3>Vérification de présence</h3>
      <Button type="primary" disabled={!distant.length} onClick={launch}>Lancer la vérification</Button>
      {checks.map(c => <p key={c.id}><b>{new Date(c.at).toLocaleString('fr-FR')}</b><br />Présents ({c.present.length}) : {c.present.join(', ')}<br />Sans réponse ({c.emails.length - c.present.length}) : {c.emails.filter(m => !c.present.includes(m)).join(', ')}</p>)}</>}
    <h3>QCM</h3><Quiz key={s.id} sid={s.id} />
    <h3>Évaluations : {avg(reviews)} / 5</h3>
    {reviews.map(r => <p key={r.email}><Rate disabled value={r.stars} /> {r.comment}</p>)}
  </>
}
export default function Trainer() {
  const { db, user } = useStore()
  const [edit, setEdit] = useState(), [sid, setSid] = useState()
  if (user.status !== 'active') return <Alert type="warning" message="Votre compte doit être validé par l’administrateur avant de proposer des formations." />
  const modules = db.modules.filter(m => m.trainerId === user.id)
  const sessions = db.sessions.filter(s => modules.some(m => m.id === s.moduleId))
  const label = s => `${modules.find(m => m.id === s.moduleId).title}, ${s.date} à ${s.start}${ended(s) ? ' (terminée)' : ''}`
  const selected = sessions.find(s => s.id === sid)
  return <><Title>Espace formateur : {user.name}</Title><Tabs items={[
    { key: 'm', label: 'Mes modules', children: edit ? <ModuleForm key={edit.id || 'new'} initial={edit.id && edit} onDone={() => setEdit()} /> : <>
      <Button type="primary" onClick={() => setEdit({})}>Nouveau module</Button>
      {modules.map(m => <Card key={m.id} title={`${m.title} (${fmt(modMin(m))})`} extra={<><Status value={m.status} /><Button onClick={() => setEdit(m)}>Modifier</Button></>}>
        {m.reason && <Alert type="error" message={`Motif du refus : ${m.reason}`} />}<Program module={m} /></Card>)}</> },
    { key: 's', label: 'Mes séances', children: <><SessionForm modules={modules.filter(m => m.status === 'approved')} />
      <ul>{sessions.map(s => <li key={s.id}>{label(s)}, {s.price} DH</li>)}</ul></> },
    { key: 'f', label: 'Suivi des séances', children: <>
      <Select placeholder="Choisir une séance" style={{ width: '100%' }} value={sid} onChange={setSid} options={sessions.map(s => opt(s.id, label(s)))} />
      {selected && <Follow s={selected} />}</> }]} /></>
}
