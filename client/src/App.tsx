import { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { Header } from './components/Header';
import { AccessGate } from './components/AccessGate';
import { HomePage } from './pages/HomePage';
import { TopicModePage } from './pages/TopicModePage';
import { JoinCodePage } from './pages/JoinCodePage';
import { SoloQuizPage } from './pages/SoloQuizPage';
import { RoomPage } from './pages/RoomPage';
import { HistoryPage } from './pages/HistoryPage';
import { MistakesPage } from './pages/MistakesPage';
import { AdminPage } from './pages/AdminPage';
import { api } from './lib/api';
import { getSavedPlayerName } from './lib/utils';

export default function App() {
  const { pathname } = useLocation();

  // Log one silent visit ping per browser session (excludes /admin so owner visits aren't counted)
  useEffect(() => {
    if (pathname.startsWith('/admin')) return;
    if (sessionStorage.getItem('compworld_visit_logged')) return;
    sessionStorage.setItem('compworld_visit_logged', '1');
    api
      .pingVisit({
        page: pathname,
        playerName: getSavedPlayerName() || undefined,
        referrer: document.referrer
          ? (() => {
              try {
                return new URL(document.referrer).hostname;
              } catch {
                return '';
              }
            })()
          : undefined,
      })
      .catch(() => {});
  }, [pathname]);

  return (
    <div className="min-h-screen">
      <Header />
      <AccessGate>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/topic/:topicId" element={<TopicModePage />} />
          <Route path="/join" element={<JoinCodePage />} />
          <Route path="/join/:code" element={<JoinCodePage />} />
          <Route path="/quiz/solo/:sessionId" element={<SoloQuizPage />} />
          <Route path="/room/:code" element={<RoomPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/mistakes" element={<MistakesPage />} />
          <Route path="/admin" element={<AdminPage />} />
        </Routes>
      </AccessGate>
    </div>
  );
}
