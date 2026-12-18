import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Navbar } from './components/layout/Navbar';
import { AuthProvider } from './contexts/AuthContext';
import { AdminTokensPage } from './pages/AdminTokensPage';
import { CharacterSheetPage } from './pages/CharacterSheetPage';
import { CodexPage } from './pages/CodexPage';
import { GlossaryPage } from './pages/GlossaryPage';
import { HomePage } from './pages/HomePage';
import { PortraitsPage } from './pages/PortraitsPage';
import { RankingPage } from './pages/RankingPage';
import { StelePage } from './pages/StelePage';
import { TournamentsPage } from './pages/TournamentsPage';

export default function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <div className="flex min-h-screen flex-col overflow-x-hidden">
          <Navbar />
          <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/ranking" element={<RankingPage />} />
              <Route path="/stele" element={<StelePage />} />
              <Route path="/codex" element={<CodexPage />} />
              <Route path="/glossary" element={<GlossaryPage />} />
              <Route path="/portraits" element={<PortraitsPage />} />
              <Route path="/tournaments" element={<TournamentsPage />} />
              <Route path="/character-sheet" element={<CharacterSheetPage />} />
              <Route path="/admin" element={<AdminTokensPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
          <footer className="border-t border-sky-400/15 bg-[#030712]/80 px-4 py-4 text-center font-mono text-[11px] text-slate-500">
            [ SYSTÈME D’ARCHIVES JDR ] · Académie Shining Diamond, Stèle Top 10, Glossaire, Tournois & Fiches
          </footer>
        </div>
      </HashRouter>
    </AuthProvider>
  );
}
