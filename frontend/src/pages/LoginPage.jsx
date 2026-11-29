import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import AuthPreview from '../components/AuthPreview';
import { SunIcon, MoonIcon } from '../components/Icons';

export default function LoginPage() {
  const { login, theme, toggleTheme } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Enter your email or username and password.');
      return;
    }
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoEmail) => {
    setEmail(demoEmail);
    setPassword('Password123!');
  };

  return (
    <div className="auth-split">
      <section className="auth-form-pane">
        <div className="auth-topbar">
          <div className="brand-mark">
            <span className="brand-square">CB</span>
            <span className="brand-name">ChatBuddy</span>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
          >
            {theme === 'dark' ? <SunIcon size={17} /> : <MoonIcon size={17} />}
          </button>
        </div>

        <div className="auth-form-inner">
          <h1 className="display-heading">Pick up the thread.</h1>
          <p className="auth-lead">
            Sign in to your notebook for direct notes, group threads, and voice calls.
          </p>

          {error && <div className="error-banner" role="alert">{error}</div>}

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label htmlFor="login-email">Email or username</label>
              <input
                id="login-email"
                type="text"
                className="form-input"
                placeholder="archita or archita@chatbuddy.edu"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="login-password">Password</label>
              <input
                id="login-password"
                type="password"
                className="form-input"
                placeholder="Enter password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting ? 'Signing in…' : 'Open ChatBuddy'}
            </button>
          </form>

          <p className="auth-switch">
            First time here? <Link to="/register">Create an account</Link>
          </p>

          <div className="demo-box">
            <div className="mono-label">DEMO ACCOUNTS • Password123!</div>
            <div className="demo-actions">
              <button
                type="button"
                className="demo-chip"
                onClick={() => fillDemo('archita@chatbuddy.edu')}
              >
                Archita
              </button>
              <button
                type="button"
                className="demo-chip"
                onClick={() => fillDemo('rohan@chatbuddy.edu')}
              >
                Rohan
              </button>
              <button
                type="button"
                className="demo-chip"
                onClick={() => fillDemo('admin@chatbuddy.edu')}
              >
                Admin Mentor
              </button>
            </div>
          </div>
        </div>
      </section>

      <aside className="auth-visual-pane">
        <AuthPreview />
      </aside>
    </div>
  );
}
