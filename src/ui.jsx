import { Form, Tag, Typography } from 'antd'
import { chMin, modMin, fmt } from './store'
export const Field = ({ name, label, children, optional, ...p }) =>
  <Form.Item name={name} label={label} rules={[{ required: !optional, message: 'Champ obligatoire' }]} {...p}>{children}</Form.Item>
export const Title = ({ children }) => <Typography.Title level={2}>{children}</Typography.Title>
const S = { approved: ['green', 'Validé'], active: ['green', 'Actif'], pending: ['orange', 'En attente'], rejected: ['red', 'Refusé'], suspended: ['red', 'Suspendu'] }
export const Status = ({ value }) => <Tag color={S[value]?.[0]}>{S[value]?.[1]}</Tag>
export const Program = ({ module: m, only }) => <>
  {m.chapters.map(c => {
    const list = only ? c.items.filter(i => only.includes(i.id)) : c.items
    return list.length > 0 && <div key={c.id}><h4>{c.title} <small>{fmt(chMin({ items: list }))}</small></h4>
      <ul>{list.map(i => <li key={i.id}>{i.title} : {i.min} min</li>)}</ul></div>
  })}
  {!only && <b>Durée totale du module : {fmt(modMin(m))}</b>}
</>
