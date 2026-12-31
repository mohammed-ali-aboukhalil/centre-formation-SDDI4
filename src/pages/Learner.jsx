import { useEffect, useState } from 'react'
import { Button, Card, Empty, Form, Input, Modal, Radio, Rate, Space, Tabs, message } from 'antd'
import { useStore, ended } from '../store'
import { Field, Title, Program } from '../ui'
export function PresenceAlert() {
  const { db, act, user } = useStore()
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t) }, [])
  const check = db.checks.find(c => c.emails.includes(user.email) && !c.present.includes(user.email) && now < c.at + c.delay * 1000)
  const confirm = () => act('post', `/checks/${check.id}/confirm`)
  return <Modal title="Vérification de présence" open={!!check} closable={false} maskClosable={false} footer={<Button type="primary" onClick={confirm}>Je suis présent</Button>}>
    <p>Confirmez votre présence pour cette séance.</p>
    <h1>{check && Math.max(0, Math.ceil((check.at + check.delay * 1000 - now) / 1000))} s</h1>
  </Modal>
}
function SessionCard({ e }) {
  const { db, act, user } = useStore()
  const s = db.sessions.find(x => x.id === e.sessionId), m = db.modules.find(x => x.id === s.moduleId)
  const quiz = db.quizzes.find(q => q.sessionId === s.id)
  const mine = x => x.sessionId === s.id && x.email === user.email
  const result = db.results.find(mine), review = db.reviews.find(mine)
  const answer = v => act('post', `/sessions/${s.id}/quiz`, { answers: quiz.questions.map((_, i) => v[i]) })
  const rate = v => act('post', `/sessions/${s.id}/review`, v)
  return <Card title={`${m.title}, ${s.date} de ${s.start} à ${s.end}`}>
    {m.status === 'approved' ? <Program module={m} only={s.itemIds} /> : <p>Programme en cours de revalidation.</p>}
    {quiz && <><h3>QCM</h3>{result ? <p>Votre score : <b>{result.score} / {result.total}</b></p> :
      <Form layout="vertical" onFinish={answer}>{quiz.questions.map((q, i) => <Field key={i} name={i} label={q.q}>
        <Radio.Group><Space direction="vertical">{q.choices.map((c, j) => <Radio key={j} value={j}>{c}</Radio>)}</Space></Radio.Group></Field>)}
        <Button htmlType="submit" type="primary">Valider mes réponses</Button></Form>}</>}
    {ended(s) && e.attended && <><h3>Évaluation de la séance</h3>{review ? <p><Rate disabled value={review.stars} /> {review.comment}</p> :
      <Form onFinish={rate}><Field name="stars" label="Note"><Rate /></Field><Field name="comment" optional><Input.TextArea placeholder="Commentaire (facultatif)" /></Field>
        <Button htmlType="submit">Envoyer mon évaluation</Button></Form>}</>}
  </Card>
}
export default function Learner() {
  const { db, user } = useStore()
  const mine = db.enrollments.filter(e => e.email === user.email)
  const list = past => {
    const l = mine.filter(e => ended(db.sessions.find(s => s.id === e.sessionId)) === past)
    return l.length ? l.map(e => <SessionCard key={e.id} e={e} />) : <Empty description="Aucune séance" />
  }
  return <><Title>Mon espace : {user.name}</Title>
    <Tabs items={[{ key: 'n', label: `Prochaines séances`, children: list(false) }, { key: 'p', label: 'Historique', children: list(true) }]} /></>
}
