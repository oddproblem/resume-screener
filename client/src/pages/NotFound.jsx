import { Link } from 'react-router-dom';
import { ArrowLeft, FileQuestion } from 'lucide-react';

export default function NotFound() {
  return (
    <div style={{
      minHeight: '70vh',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '40px 20px',
      textAlign: 'center'
    }}>
      <div style={{
        width: 64,
        height: 64,
        borderRadius: 18,
        background: 'var(--gray-100)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 20,
        color: 'var(--gray-700)'
      }}>
        <FileQuestion size={32} />
      </div>
      <h1 style={{ fontSize: 32, letterSpacing: '-0.04em', marginBottom: 12 }}>404 - Page Not Found</h1>
      <p style={{ color: 'var(--gray-500)', fontSize: 16, maxWidth: 440, marginBottom: 28, lineHeight: 1.5 }}>
        The page you requested does not exist or has been moved.
      </p>
      <Link to="/" className="btn btn-primary" style={{ gap: 8 }}>
        <ArrowLeft size={16} /> Return to Screener Workspace
      </Link>
    </div>
  );
}
