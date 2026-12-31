import express from 'express'
import { createServer } from 'http'
import { Server } from 'socket.io'
import mysql from 'mysql2/promise'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import fs from 'fs'
import { randomUUID } from 'crypto'
// Modifiez ici si votre MySQL a un mot de passe
const cfg = { host: process.env.DB_HOST || 'localhost', user: process.env.DB_USER || 'root', password: process.env.DB_PASSWORD || '2005' }
const SECRET = process.env.JWT_SECRET || randomUUID()
const uid = () => randomUUID().slice(0, 8)
const J = v => typeof v === 'string' ? JSON.parse(v) : v
const ended = s => new Date(`${s.date}T${s.end}`) < new Date()

const init = await mysql.createConnection({ ...cfg, multipleStatements: true })
await init.query(fs.readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'))
await init.end()
const pool = mysql.createPool({ ...cfg, database: 'centre_formation' })
const q = async (sql, p = [], c = pool) => (await c.query(sql, p))[0]
const add = (table, row, c) => q(`INSERT INTO ${table} SET ?`, [row], c)
const tx = async fn => {
  const c = await pool.getConnection()
  try { await c.beginTransaction(); const r = await fn(c); await c.commit(); return r }
  catch (e) { await c.rollback(); throw e } finally { c.release() }
}
if (!(await q('SELECT id FROM users LIMIT 1')).length) {
  for (const [id, name, parent] of [['info', 'Informatique'], ['web', 'Développement web', 'info'], ['ia', 'Intelligence artificielle', 'info'], ['data', 'Data Science', 'info'], ['cyber', 'Cybersécurité', 'info'], ['mgmt', 'Management'], ['gp', 'Gestion de projets', 'mgmt'], ['mkt', 'Marketing digital', 'mgmt']])
    await add('domains', { id, name, parent })
  for (const [id, role, name, email, pw, status] of [['a', 'admin', 'Administrateur', 'admin@centre.ma', 'admin123', 'active'], ['t', 'trainer', 'Ahmed Alami', 'ahmed@centre.ma', 'ahmed123', 'active'], ['t2', 'trainer', 'Sara Bennani', 'sara@centre.ma', 'sara123', 'pending'], ['l', 'learner', 'Yassine', 'yassine@mail.ma', 'yassine123', 'active']])
    await add('users', { id, role, name, email, password: bcrypt.hashSync(pw, 10), status })
  await add('modules', { id: 'm1', trainerId: 't', domainId: 'web', title: 'Initiation à React.js', description: 'Composants, props et événements.', status: 'approved', reason: '' })
  const chapters = [['Introduction à React', [['Présentation de React', 20], ['Installation de l’environnement', 30], ['Création d’un premier projet', 40]]], ['Composants React', [['Composants fonctionnels', 30], ['Les Props', 40], ['Gestion des événements', 30]]]]
  for (const [i, [title, list]] of chapters.entries()) {
    await add('chapters', { id: 'c' + i, moduleId: 'm1', title, pos: i })
    for (const [j, [t, min]] of list.entries()) await add('items', { id: `i${i}${j}`, chapterId: 'c' + i, title: t, min, pos: j })
  }
  const base = { moduleId: 'm1', itemIds: '["i00","i01"]', start: '09:00', end: '12:00' }
  await add('sessions', { ...base, id: 's1', date: '2027-01-09', price: 250, mode: 'both', seats: 20 })
  await add('sessions', { ...base, id: 's0', date: '2026-12-20', price: 200, mode: 'distance', seats: 15 })
  await add('enrollments', { id: 'e0', sessionId: 's0', name: 'Yassine', email: 'yassine@mail.ma', mode: 'distance', attended: 1 })
  await add('questions', { sessionId: 's0', q: 'Quel Hook permet de gérer un état local ?', choices: '["useEffect","useState","useContext","useRef"]', answer: 1, points: 2 })
}

const app = express()
app.use(express.json({ limit: '1mb' }))
const http = createServer(app), io = new Server(http)
const verify = t => { try { return jwt.verify(t, SECRET) } catch { return null } }
io.use((s, next) => { s.data.user = verify(s.handshake.auth.token); next() })
io.on('connection', s => s.data.user && s.join(s.data.user.email))
const fail = (msg, status = 400) => { throw Object.assign(new Error(msg), { status }) }
const ERR = { ER_DUP_ENTRY: 'Déjà enregistré', ER_ROW_IS_REFERENCED_2: 'Élément utilisé : suppression impossible' }
const route = (method, path, role, fn) => app[method]('/api' + path, async (req, res) => {
  try {
    const token = req.headers.authorization?.slice(7), t = token && verify(token)
    if (token && !t) fail('Session expirée', 401)
    const me = t ? (await q('SELECT * FROM users WHERE id=?', [t.id]))[0] : null
    if (role && (me?.role !== role || me.status !== 'active')) fail('Accès refusé', 403)
    const out = await fn(req, me)
    if (method !== 'get') io.emit('refresh')
    res.json(out || { ok: true })
  } catch (e) { res.status(e.status || 500).json({ error: ERR[e.code] || e.message }) }
})
const session = ({ id, role, name, email, status }) => ({ token: jwt.sign({ id, email }, SECRET, { expiresIn: '8h' }), user: { id, role, name, email, status } })

route('post', '/login', null, async ({ body }) => {
  const [u] = await q('SELECT * FROM users WHERE email=?', [body.email?.trim().toLowerCase()])
  if (!u || u.status === 'suspended' || !bcrypt.compareSync(body.password || '', u.password)) fail('E-mail ou mot de passe incorrect')
  return session(u)
})
route('post', '/register', null, async ({ body: b }) => {
  if (!b.name || !b.email || !(b.password?.length >= 6)) fail('Nom, e-mail et mot de passe (6 caractères) requis')
  const u = { id: uid(), role: 'trainer', status: 'pending', name: b.name, email: b.email.trim().toLowerCase(), password: bcrypt.hashSync(b.password, 10), phone: b.phone, photo: b.photo, bio: b.bio, domainIds: JSON.stringify(b.domainIds || []) }
  await add('users', u)
  return session(u)
})
route('post', '/sessions/:id/enroll', null, ({ body: b, params }) => tx(async c => {
  const [s] = await q("SELECT s.* FROM sessions s JOIN modules m ON m.id=s.moduleId JOIN users u ON u.id=m.trainerId WHERE s.id=? AND m.status='approved' AND u.status='active' FOR UPDATE", [params.id], c)
  if (!s || ended(s)) fail('Inscriptions fermées')
  if (!['presentiel', 'distance'].includes(b.mode) || (s.mode !== 'both' && s.mode !== b.mode)) fail('Mode indisponible')
  if (!b.email || !(b.password?.length >= 6)) fail('E-mail et mot de passe requis')
  const email = b.email.trim().toLowerCase()
  let [u] = await q('SELECT * FROM users WHERE email=?', [email], c)
  if (u && (u.role !== 'learner' || !bcrypt.compareSync(b.password, u.password))) fail('Cette adresse a déjà un compte : mot de passe incorrect')
  if (!u) { u = { id: uid(), role: 'learner', status: 'active', name: b.name, email, password: bcrypt.hashSync(b.password, 10), phone: b.phone }; await add('users', u, c) }
  const [{ n }] = await q('SELECT COUNT(*) n FROM enrollments WHERE sessionId=?', [s.id], c)
  if (n >= s.seats) fail('La séance est complète')
  await add('enrollments', { id: uid(), sessionId: s.id, name: b.name, email, phone: b.phone, mode: b.mode }, c)
  return session(u)
}))

route('get', '/state', null, async (_, me) => {
  const [domains, users, modules, chapters, items, sessions, enrollments, questions, results, reviews, checks, answers] = await Promise.all(
    ['domains', 'users', 'modules', 'chapters ORDER BY pos', 'items ORDER BY pos', 'sessions', 'enrollments', 'questions ORDER BY id', 'results', 'reviews', 'presence_checks ORDER BY at', 'presence_responses'].map(t => q('SELECT * FROM ' + t)))
  const admin = me?.role === 'admin', email = me?.email
  const own = new Set(modules.filter(m => m.trainerId === me?.id).map(m => m.id))
  const taught = new Set(sessions.filter(s => own.has(s.moduleId)).map(s => s.id))
  const joined = new Set(enrollments.filter(e => e.email === email).map(e => e.sessionId))
  const active = new Set(users.filter(u => u.role === 'trainer' && u.status === 'active').map(u => u.id))
  const see = (sid, mail) => admin || taught.has(sid) || mail === email
  const visible = modules.filter(m => admin || own.has(m.id) || (m.status === 'approved' && active.has(m.trainerId)) || sessions.some(s => s.moduleId === m.id && joined.has(s.id)))
  return {
    domains,
    users: users.filter(u => admin || u.id === me?.id || active.has(u.id)).map(({ password, ...u }) => admin || u.id === me?.id ? { ...u, domainIds: J(u.domainIds) || [] } : { id: u.id, name: u.name, role: u.role, status: u.status }),
    modules: visible.map(({ description, ...m }) => ({ ...m, desc: description, chapters: m.status !== 'approved' && !admin && !own.has(m.id) ? [] : chapters.filter(c => c.moduleId === m.id).map(c => ({ ...c, items: items.filter(i => i.chapterId === c.id) })) })),
    sessions: sessions.filter(s => visible.some(m => m.id === s.moduleId)).map(s => ({ ...s, itemIds: J(s.itemIds) })),
    enrollments: enrollments.map(e => see(e.sessionId, e.email) ? { ...e, attended: !!e.attended } : { sessionId: e.sessionId }),
    quizzes: sessions.filter(s => admin || taught.has(s.id) || joined.has(s.id)).map(s => ({ sessionId: s.id, questions: questions.filter(x => x.sessionId === s.id).map(x => ({ q: x.q, points: x.points, choices: J(x.choices), answer: admin || taught.has(s.id) ? x.answer : undefined })) })).filter(z => z.questions.length),
    results: results.filter(r => see(r.sessionId, r.email)),
    reviews: reviews.map(r => see(r.sessionId, r.email) ? r : { sessionId: r.sessionId, stars: r.stars }),
    checks: checks.map(c => { const a = answers.filter(a => a.checkId === c.id && see(c.sessionId, a.email)); return { ...c, at: Number(c.at), emails: a.map(x => x.email), present: a.filter(x => x.present).map(x => x.email) } }).filter(c => c.emails.length)
  }
})

route('put', '/users/:id/status', 'admin', async ({ body, params }) => { await q("UPDATE users SET status=? WHERE id=? AND role='trainer'", [body.status, params.id]) })
route('put', '/modules/:id/status', 'admin', async ({ body, params }) => {
  if (body.status === 'rejected' && !body.reason?.trim()) fail('Motif obligatoire')
  await q('UPDATE modules SET status=?, reason=? WHERE id=?', [body.status, body.reason || '', params.id])
})
route('post', '/domains', 'admin', async ({ body }) => { await add('domains', { id: uid(), name: body.name, parent: body.parent || null }) })
route('put', '/domains/:id', 'admin', async ({ body, params }) => { await q('UPDATE domains SET name=? WHERE id=?', [body.name, params.id]) })
route('delete', '/domains/:id', 'admin', async ({ params }) => { await q('DELETE FROM domains WHERE id=?', [params.id]) })

route('post', '/modules', 'trainer', ({ body: b }, me) => tx(async c => {
  const id = b.id || uid(), row = { title: b.title, description: b.desc, domainId: b.domainId, status: 'pending', reason: '' }
  if (b.id) {
    if (!(await q('SELECT id FROM modules WHERE id=? AND trainerId=?', [id, me.id], c)).length) fail('Accès refusé', 403)
    await q('UPDATE modules SET ? WHERE id=?', [row, id], c)
    await q('DELETE FROM chapters WHERE moduleId=?', [id], c)
  } else await add('modules', { ...row, id, trainerId: me.id }, c)
  for (const [i, ch] of b.chapters.entries()) {
    await add('chapters', { id: ch.id, moduleId: id, title: ch.title, pos: i }, c)
    for (const [j, it] of ch.items.entries()) await add('items', { id: it.id, chapterId: ch.id, title: it.title, min: it.min, pos: j }, c)
  }
}))
route('post', '/sessions', 'trainer', async ({ body: b }, me) => {
  if (!(await q("SELECT id FROM modules WHERE id=? AND trainerId=? AND status='approved'", [b.moduleId, me.id])).length) fail('Module non validé')
  if (b.end <= b.start || b.seats < 1 || b.price < 0) fail('Horaires, places ou tarif invalides')
  await add('sessions', { id: uid(), moduleId: b.moduleId, itemIds: JSON.stringify(b.itemIds), date: b.date, start: b.start, end: b.end, price: b.price, mode: b.mode, seats: b.seats })
})
const owned = async (id, me) => {
  if (!(await q('SELECT s.id FROM sessions s JOIN modules m ON m.id=s.moduleId WHERE s.id=? AND m.trainerId=?', [id, me.id])).length) fail('Accès refusé', 403)
}
route('post', '/sessions/:id/questions', 'trainer', async ({ body: b, params: { id } }, me) => {
  await owned(id, me)
  if ((await q('SELECT 1 FROM results WHERE sessionId=?', [id])).length) fail('QCM verrouillé')
  await add('questions', { sessionId: id, q: b.q, choices: JSON.stringify(b.choices), answer: b.answer, points: b.points })
})
route('post', '/sessions/:id/checks', 'trainer', async ({ params: { id } }, me) => {
  await owned(id, me)
  const emails = (await q("SELECT email FROM enrollments WHERE sessionId=? AND mode='distance'", [id])).map(e => e.email)
  if (!emails.length) fail('Aucun apprenant à distance')
  const checkId = uid()
  await tx(async c => {
    await add('presence_checks', { id: checkId, sessionId: id, at: Date.now(), delay: 30 }, c)
    for (const email of emails) await add('presence_responses', { checkId, email }, c)
  })
  io.to(emails).emit('presence')
})
route('put', '/enrollments/:id/attended', 'trainer', async ({ body, params }, me) => {
  await q('UPDATE enrollments e JOIN sessions s ON s.id=e.sessionId JOIN modules m ON m.id=s.moduleId SET e.attended=? WHERE e.id=? AND m.trainerId=?', [!!body.attended, params.id, me.id])
})

route('post', '/checks/:id/confirm', 'learner', async ({ params }, me) => {
  const [c] = await q('SELECT c.* FROM presence_checks c JOIN presence_responses r ON r.checkId=c.id WHERE c.id=? AND r.email=?', [params.id, me.email])
  if (!c || Date.now() > Number(c.at) + c.delay * 1000) fail('Délai dépassé')
  await q('UPDATE presence_responses SET present=1 WHERE checkId=? AND email=?', [c.id, me.email])
  await q('UPDATE enrollments SET attended=1 WHERE sessionId=? AND email=?', [c.sessionId, me.email])
})
const enrolled = async (id, me) => {
  const [e] = await q('SELECT e.attended, s.date, s.end FROM enrollments e JOIN sessions s ON s.id=e.sessionId WHERE e.sessionId=? AND e.email=?', [id, me.email])
  return e || fail('Non inscrit', 403)
}
route('post', '/sessions/:id/quiz', 'learner', async ({ body, params: { id } }, me) => {
  await enrolled(id, me)
  const list = await q('SELECT answer, points FROM questions WHERE sessionId=? ORDER BY id', [id])
  await add('results', { sessionId: id, email: me.email, total: list.reduce((a, x) => a + x.points, 0), score: list.reduce((a, x, i) => a + (body.answers[i] === x.answer ? x.points : 0), 0) })
})
route('post', '/sessions/:id/review', 'learner', async ({ body, params: { id } }, me) => {
  const e = await enrolled(id, me)
  if (!e.attended || !ended(e)) fail('Évaluation possible après la séance suivie')
  if (!(body.stars >= 1 && body.stars <= 5)) fail('Note entre 1 et 5')
  await add('reviews', { sessionId: id, email: me.email, stars: body.stars, comment: body.comment })
})
http.listen(4000, () => console.log('API : http://localhost:4000'))
