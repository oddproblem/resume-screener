import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Link, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ScreeningProvider } from './context/ScreeningContext';
import Navbar from './components/Navbar';
import RoleModal from './components/RoleModal';
import api from './api/client';

const Screener = lazy(() => import('./pages/Screener'));
const HistoryPage = lazy(() => import('./pages/HistoryPage'));
const AdminPage = lazy(() => import('./pages/AdminPage'));
const PrivacyPage = lazy(() => import('./pages/PrivacyPage'));
const NotFound = lazy(() => import('./pages/NotFound'));

// Logs one page view per route change (also creates the visitor session cookie on first load)
function PageViewTracker() {
  const location = useLocation();

  useEffect(() => {
    if (location.pathname.startsWith('/admin')) return;
    api.post('/api/visit', {
      path: location.pathname,
      referrer: document.referrer || null,
    }).catch(() => {});
  }, [location.pathname]);

  return null;
}

function PageTitleHandler() {
  const location = useLocation();

  useEffect(() => {
    switch (location.pathname) {
      case '/':
        document.title = 'Unthinkable | Enterprise HR Resume Screener & Fit Platform';
        break;

      case '/history':
        document.title = 'Candidate Repository | Unthinkable Screener';
        break;
      case '/admin':
        document.title = 'Admin | Unthinkable Screener';
        break;
      case '/privacy':
        document.title = 'Privacy | Unthinkable Screener';
        break;
      default:
        document.title = '404 Not Found | Unthinkable Screener';
    }
  }, [location]);

  return null;
}

function AppContent() {
  const { isRoleModalOpen, setIsRoleModalOpen } = useAuth();

  return (
    <div className="app-layout" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <PageTitleHandler />
      <PageViewTracker />
      <Navbar />
      <RoleModal isOpen={isRoleModalOpen} onClose={() => setIsRoleModalOpen(false)} />
      <div style={{ flex: 1 }}>
        <Suspense fallback={
          <div style={{ minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <div className="spinner" style={{ width: 32, height: 32 }} />
          </div>
        }>
          <Routes>
            <Route path="/" element={<Screener />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </div>
      
      <footer className="app-footer">
        <div>
          <strong>Unthinkable HR Resume Screener</strong> — Enterprise Candidate Fit & Shortlisting Platform
        </div>
        <div>
          Google Gemini 2.5 Flash · Node.js · Tesseract OCR · React
        </div>
        <div>
          This site uses one session cookie and records visitor IP and browser details.{' '}
          <Link to="/privacy" style={{ textDecoration: 'underline' }}>Privacy note</Link>
        </div>
      </footer>
    </div>
  );
}

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <ScreeningProvider>
          <Router>
            <AppContent />
          </Router>
        </ScreeningProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
