import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { LangProvider } from './LangContext'
import { BottomNav } from './components/BottomNav'
import { Home } from './pages/Home'
import { Discover } from './pages/Discover'
import { Courts } from './pages/Courts'
import { CourtDetail } from './pages/CourtDetail'
import { Teams } from './pages/Teams'
import { TeamDetail } from './pages/TeamDetail'
import { PlayerDetail } from './pages/PlayerDetail'
import { Referees } from './pages/Referees'
import { Boards } from './pages/Boards'
import { More } from './pages/More'
import { Profile } from './pages/Profile'
import { Booking } from './pages/Booking'
import { Success } from './pages/Success'

function Shell() {
  const { pathname } = useLocation()
  const hideNav = pathname === '/success' || pathname.startsWith('/book/')

  return (
    <div className={`app-shell${hideNav ? ' app-shell--flush' : ''}`}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/discover" element={<Discover />} />
        <Route path="/courts" element={<Courts />} />
        <Route path="/court/:id" element={<CourtDetail />} />
        <Route path="/teams" element={<Teams />} />
        <Route path="/team/:id" element={<TeamDetail />} />
        <Route path="/player/:id" element={<PlayerDetail />} />
        <Route path="/referees" element={<Referees />} />
        <Route path="/boards" element={<Boards />} />
        <Route path="/more" element={<More />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/book/:type/:id" element={<Booking />} />
        <Route path="/success" element={<Success />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      {!hideNav && <BottomNav />}
    </div>
  )
}

export default function App() {
  return (
    <LangProvider>
      <BrowserRouter>
        <Shell />
      </BrowserRouter>
    </LangProvider>
  )
}
