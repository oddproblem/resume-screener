import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ScreeningProvider } from './context/ScreeningContext';
import Navbar from './components/Navbar';
import RoleModal from './components/RoleModal';

const Screener = lazy(() => import('./pages/Screener'));
const HistoryPage = lazy(() => import('./pages/HistoryPage'));
const NotFound = lazy(() => import('./pages/NotFound'));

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
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </div>
      
      <footer className="app-footer">
        <div>
          <strong>Unthinkable HR Resume Screener</strong> — Enterprise Candidate Fit & Shortlisting Platform
        </div>
        <div>
          Google Gemini 3.6 Flash · Node.js · Tesseract OCR · React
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
