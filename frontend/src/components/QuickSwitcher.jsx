import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { getChatTitle } from '../utils/chatHelpers';
import { XIcon } from './Icons';

export default function QuickSwitcher({ onClose }) {
  const { user } = useAuth();
  const { chats, selectChat } = useChat();
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);

  const matches = chats.filter((c) =>
    getChatTitle(c, user?._id).toLowerCase().includes(query.trim().toLowerCase())
  );

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  const handleKeyDown = async (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => Math.min(i + 1, Math.max(matches.length - 1, 0)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && matches[activeIdx]) {
      e.preventDefault();
      await selectChat(matches[activeIdx]);
      onClose();
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span className="mono-label">QUICK SWITCHER • ↑↓ ENTER</span>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <XIcon size={16} />
          </button>
        </div>
        <div className="modal-body">
          <input
            type="text"
            className="form-input"
            placeholder="Jump to thread…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            autoFocus
          />
          {matches.length === 0 ? (
            <p className="mono-label">No matching threads.</p>
          ) : (
            matches.map((chat, i) => (
              <div
                key={chat._id}
                role="button"
                tabIndex={0}
                className="list-row"
                style={{
                  cursor: 'pointer',
                  borderColor: i === activeIdx ? 'var(--accent-signal)' : undefined,
                }}
                onClick={async () => {
                  await selectChat(chat);
                  onClose();
                }}
              >
                <span style={{ fontWeight: 600, fontSize: 14 }}>
                  {getChatTitle(chat, user?._id)}
                </span>
                <span className="mono-label">
                  {chat.isGroupChat ? 'Group' : 'Direct'}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
