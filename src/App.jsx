import { Link, NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { useStore } from './store'
import { Catalogue, Detail, Login, Register } from './pages/Public'
import Admin from './pages/Admin'
import Trainer from './pages/Trainer'
import Learner, { PresenceAlert } from './pages/Learner'
const HOME = { admin: '/admin', trainer: '/formateur', learner: '/apprenant' }
export default function App() {
  const { user, setMe } = useStore()
  const guard = (role, el) => user?.role === role ? el : <Navigate to="/connexion" />
  return <div className="shell">
    <aside>
      <Link to="/" className="logo">CF</Link>
      <NavLink to="/">Formations</NavLink>
      {user ? <><NavLink to={HOME[user.role]}>Mon espace</NavLink><button onClick={() => setMe(null)}>Déconnexion</button></>
        : <><NavLink to="/connexion">Connexion</NavLink><NavLink to="/devenir-formateur">Devenir formateur</NavLink></>}
    </aside>
    <main>
      <Routes>
        <Route path="/" element={<Catalogue />} />
        <Route path="/seance/:id" element={<Detail />} />
        <Route path="/connexion" element={user ? <Navigate to={HOME[user.role]} /> : <Login />} />
        <Route path="/devenir-formateur" element={<Register />} />
        <Route path="/admin" element={guard('admin', <Admin />)} />
        <Route path="/formateur" element={guard('trainer', <Trainer />)} />
        <Route path="/apprenant" element={guard('learner', <Learner />)} />
      </Routes>
      {user?.role === 'learner' && <PresenceAlert />}
    </main>
  </div>
}
