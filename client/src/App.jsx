import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Navbar from './components/Navbar';
import RoleModal from './components/RoleModal';
import Screener from './pages/Screener';
import VersionCompare from './pages/VersionCompare';
import HistoryPage from './pages/HistoryPage';

function AppContent() {
  const { isRoleModalOpen, setIsRoleModalOpen } = useAuth();

  return (
    <div className="app-layout" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Navbar />
      <RoleModal isOpen={isRoleModalOpen} onClose={() => setIsRoleModalOpen(false)} />
      <div style={{ flex: 1 }}>
        <Routes>
          <Route path="/" element={<Screener />} />
          <Route path="/compare" element={<VersionCompare />} />
          <Route path="/history" element={<HistoryPage />} />
        </Routes>
      </div>
      
      <footer style={{
        borderTop: '1px solid var(--border)',
        padding: '32px 40px',
        background: '#fff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        fontSize: 13,
        color: 'var(--gray-500)',
        flexWrap: 'wrap',
        gap: 16
      }}>
        <div>
          <strong>Unthinkable Smart Resume Screener</strong> — AI-Native Technical Recruitment & Candidate Fit Platform
        </div>
        <div>
          Engineered with Google Gemini 3.6 Flash, Node.js, OCR, & React
        </div>
      </footer>
    </div>
  );
}

function App() {
  return (
    <AuthProvider>
      <Router>
        <AppContent />
      </Router>
    </AuthProvider>
  );
}

export default App;
