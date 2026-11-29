import { useState, useEffect } from 'react';
import { apiFetch } from '../services/api';
import { useChat } from '../context/ChatContext';
import { useAuth } from '../context/AuthContext';
import { formatTime, getChatTitle } from '../utils/chatHelpers';

export default function StarredModal({ onClose }) {
  const { user } = useAuth();
  const { toggleStarMessage, selectChat } = useChat();
  const [starred, setStarred] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadStarred = async () => {
      try {
        const data = await apiFetch('/api/messages/starred/all');
        setStarred(data.messages || []);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    loadStarred();
  }, []);

  const handleUnstar = async (messageId) => {
    await toggleStarMessage(messageId);
    setStarred((prev) => prev.filter((m) => m._id !== messageId));
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>★ Starred Messages</h3>
          <button type="button" className="icon-btn" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="modal-body">
          {error && <div className="error-banner">{error}</div>}
          {loading ? (
            <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
              Loading starred messages...
            </p>
          ) : starred.length === 0 ? (
            <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
              No starred messages yet. Click ☆ on any message to save it here.
            </p>
          ) : (
            starred.map((msg) => (
              <div
                key={msg._id}
                className="list-row"
                style={{ flexDirection: 'column', alignItems: 'stretch' }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: 12,
                    color: 'var(--text-secondary)',
                  }}
                >
                  <span>
                    <strong style={{ color: 'var(--accent-hover)' }}>
                      {msg.sender?.name}
                    </strong>{' '}
                    in {getChatTitle(msg.chat, user?._id)}
                  </span>
                  <span>{formatTime(msg.createdAt)}</span>
                </div>
                <div style={{ fontSize: 14 }}>{msg.content}</div>
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={async () => {
                      await selectChat(msg.chat);
                      onClose();
                    }}
                  >
                    Open Chat
                  </button>
                  <button
                    type="button"
                    className="btn-danger"
                    onClick={() => handleUnstar(msg._id)}
                  >
                    Unstar
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
