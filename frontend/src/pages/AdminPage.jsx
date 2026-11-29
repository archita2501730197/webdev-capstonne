import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { ArrowLeftIcon } from '../components/Icons';

export default function AdminPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [reports, setReports] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [statsRes, usersRes, reportsRes] = await Promise.all([
        apiFetch('/api/admin/stats'),
        apiFetch(`/api/admin/users?search=${encodeURIComponent(search)}`),
        apiFetch('/api/admin/reports'),
      ]);
      setStats(statsRes.stats);
      setUsers(usersRes.users || []);
      setReports(reportsRes.reports || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const handleToggleRole = async (targetUser) => {
    const nextRole = targetUser.role === 'admin' ? 'user' : 'admin';
    const data = await apiFetch(`/api/admin/users/${targetUser._id}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role: nextRole }),
    });
    setUsers((prev) => prev.map((u) => (u._id === data.user._id ? data.user : u)));
  };

  const handleToggleBan = async (targetUser) => {
    const data = await apiFetch(`/api/admin/users/${targetUser._id}/ban`, {
      method: 'PATCH',
    });
    setUsers((prev) => prev.map((u) => (u._id === data.user._id ? data.user : u)));
  };

  const handleDeleteUser = async (targetUser) => {
    await apiFetch(`/api/admin/users/${targetUser._id}`, { method: 'DELETE' });
    setUsers((prev) => prev.filter((u) => u._id !== targetUser._id));
  };

  const handleReportStatus = async (reportId, status) => {
    const data = await apiFetch(`/api/admin/reports/${reportId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    setReports((prev) => prev.map((r) => (r._id === reportId ? data.report : r)));
  };

  return (
    <div className="admin-page">
      <div className="admin-header">
        <div>
          <h1 className="display-heading" style={{ fontSize: 26 }}>
            Admin Console
          </h1>
          <p className="mono-label">
            Signed in as @{user?.username} ({user?.role})
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="btn-secondary" onClick={loadAdminData}>
            Refresh
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => navigate('/')}
          >
            <ArrowLeftIcon size={15} /> Back to Chats
          </button>
        </div>
      </div>

      {error && <div className="error-banner">{error}</div>}

      {loading && !stats ? (
        <p className="mono-label">Loading metrics…</p>
      ) : (
        <>
          {stats && (
            <div className="stats-grid">
              <div className="stat-card">
                <div className="mono-label">TOTAL USERS</div>
                <div className="stat-value">{stats.totalUsers}</div>
              </div>
              <div className="stat-card">
                <div className="mono-label">ONLINE NOW</div>
                <div className="stat-value">{stats.onlineUsers}</div>
              </div>
              <div className="stat-card">
                <div className="mono-label">TOTAL MESSAGES</div>
                <div className="stat-value">{stats.totalMessages}</div>
              </div>
              <div className="stat-card">
                <div className="mono-label">OPEN REPORTS</div>
                <div className="stat-value">{stats.openReports}</div>
              </div>
            </div>
          )}

          {stats?.messagesPerDay?.length > 0 && (
            <div className="table-card">
              <h3>Messages Per Day (Last 7 Days)</h3>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Messages</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.messagesPerDay.map((row) => (
                    <tr key={row._id}>
                      <td className="mono-label">{row._id}</td>
                      <td>{row.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="table-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 18px', borderBottom: '1px solid var(--border-hairline)', gap: 12 }}>
              <h3 style={{ padding: 0, border: 'none' }}>Users ({users.length})</h3>
              <input
                type="text"
                className="form-input"
                style={{ maxWidth: 260 }}
                placeholder="Search users…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Handle</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const isSelf = String(u._id) === String(user?._id);
                  return (
                    <tr key={u._id}>
                      <td>{u.name}</td>
                      <td className="mono-label">@{u.username}</td>
                      <td><span className="tag">{u.role}</span></td>
                      <td>{u.isBanned ? 'Banned' : u.isOnline ? 'Online' : 'Offline'}</td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="btn-secondary"
                            disabled={isSelf}
                            onClick={() => handleToggleRole(u)}
                          >
                            {u.role === 'admin' ? 'Demote' : 'Promote'}
                          </button>
                          <button
                            type="button"
                            className="btn-secondary"
                            disabled={isSelf}
                            onClick={() => handleToggleBan(u)}
                          >
                            {u.isBanned ? 'Unban' : 'Ban'}
                          </button>
                          <button
                            type="button"
                            className="btn-danger"
                            disabled={isSelf}
                            onClick={() => handleDeleteUser(u)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="table-card">
            <h3>Moderation Reports ({reports.length})</h3>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Reporter</th>
                  <th>Reason</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {reports.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="mono-label">
                      No reports in queue.
                    </td>
                  </tr>
                ) : (
                  reports.map((r) => (
                    <tr key={r._id}>
                      <td>{r.reporter?.name || 'User'}</td>
                      <td>{r.reason}</td>
                      <td><span className="tag">{r.status}</span></td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="btn-secondary"
                            onClick={() => handleReportStatus(r._id, 'resolved')}
                          >
                            Resolve
                          </button>
                          <button
                            type="button"
                            className="btn-secondary"
                            onClick={() => handleReportStatus(r._id, 'dismissed')}
                          >
                            Dismiss
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
