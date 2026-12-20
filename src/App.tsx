import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Navbar } from './components/layout/Navbar';
import { AuthProvider } from './contexts/AuthContext';
import { AdminTokensPage } from './pages/AdminTokensPage';
import { BookReaderPage } from './pages/BookReaderPage';
import { CharacterSheetPage } from './pages/CharacterSheetPage';
import { ChronicleBookPage } from './pages/ChronicleBookPage';
import { ChroniclesLibraryPage } from './pages/ChroniclesLibraryPage';
import { CodexPage } from './pages/CodexPage';
import { GlossaryPage } from './pages/GlossaryPage';
import { HomePage } from './pages/HomePage';
import { PortraitsPage } from './pages/PortraitsPage';
import { RankingPage } from './pages/RankingPage';
import { StelePage } from './pages/StelePage';
import { TournamentsPage } from './pages/TournamentsPage';

function AppShell() {
  const { pathname } = useLocation();
  const isImmersiveChronicle =
    /^\/chroniques\/[^/]+\/chapitre\//.test(pathname) ||
    /^\/chroniques\/[^/]+\/partage\//.test(pathname);

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden">
      <Navbar bannerOnly={isImmersiveChronicle} />
      <main
        className={
          isImmersiveChronicle
            ? 'w-full flex-1'
            : 'mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8'
        }
      >
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/ranking" element={<RankingPage />} />
          <Route path="/stele" element={<StelePage />} />
          <Route path="/codex" element={<CodexPage />} />
          <Route path="/glossary" element={<GlossaryPage />} />
          <Route path="/portraits" element={<PortraitsPage />} />
          <Route path="/tournaments" element={<TournamentsPage />} />
          <Route path="/character-sheet" element={<CharacterSheetPage />} />
          <Route path="/chroniques" element={<ChroniclesLibraryPage />} />
          <Route path="/chroniques/:slug" element={<ChronicleBookPage />} />
          <Route path="/chroniques/:slug/partage/:token" element={<ChronicleBookPage />} />
          <Route
            path="/chroniques/:slug/chapitre/:chapterNumber"
            element={<BookReaderPage />}
          />
          <Route
            path="/chroniques/:slug/partage/:token/chapitre/:chapterNumber"
            element={<BookReaderPage />}
          />
          <Route path="/admin" element={<AdminTokensPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      {!isImmersiveChronicle && (
        <footer className="border-t border-sky-400/15 bg-[#030712]/80 px-4 py-4 text-center font-mono text-[11px] text-slate-500">
          [ SYSTÈME D’ARCHIVES JDR ] · Académie Shining Diamond, Stèle Top 10, Chroniques, Glossaire, Tournois & Fiches
        </footer>
      )}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <AppShell />
      </HashRouter>
    </AuthProvider>
  );
}
