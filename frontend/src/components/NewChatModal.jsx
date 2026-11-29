import { useState, useEffect } from 'react';
import { apiFetch } from '../services/api';
import { useChat } from '../context/ChatContext';
import { getAvatarColor, getInitials } from '../utils/chatHelpers';

export default function NewChatModal({ onClose }) {
  const { accessDirectChat, onlineUsers } = useChat();
  const [search, setSearch] = useState('');
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchUsers = async () => {
      setLoading(true);
      setError('');
      try {
        const data = await apiFetch(
          `/api/users?search=${encodeURIComponent(search)}`
        );
        setUsers(data.users || []);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    fetchUsers();
  }, [search]);

  const handleSelect = async (userId) => {
    try {
      await accessDirectChat(userId);
      onClose();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Start 1-on-1 Chat</h3>
          <button type="button" className="icon-btn" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="modal-body">
          <input
            type="text"
            className="form-input"
            placeholder="Search classmates by name or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            autoFocus
          />
          {error && <div className="error-banner">{error}</div>}
          {loading ? (
            <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
              Searching...
            </p>
          ) : users.length === 0 ? (
            <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
              No matching classmates found.
            </p>
          ) : (
            users.map((u) => {
              const isOnline = onlineUsers.includes(String(u._id));
              return (
                <div key={u._id} className="list-row">
                  <div className="user-pill">
                    <div
                      className="avatar avatar-sm"
                      style={{ background: getAvatarColor(u.name) }}
                    >
                      {getInitials(u.name)}
                      {isOnline && <span className="online-dot" />}
                    </div>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 600 }}>
                        {u.name}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        {u.email}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => handleSelect(u._id)}
                  >
                    Message
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
