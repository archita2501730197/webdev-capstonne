import { useState, useEffect } from 'react';
import { apiFetch } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { XIcon } from './Icons';
import { getAvatarColor, getInitials, getChatTitle, formatTime } from '../utils/chatHelpers';

export function NewChatModal({ onClose }) {
  const { accessDirectChat, onlineUsers } = useChat();
  const [search, setSearch] = useState('');
  const [users, setUsers] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch(`/api/users?search=${encodeURIComponent(search)}`)
      .then((d) => setUsers(d.users || []))
      .catch((e) => setError(e.message));
  }, [search]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="display-heading">New Direct Thread</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <XIcon size={16} />
          </button>
        </div>
        <div className="modal-body">
          <input
            type="text"
            className="form-input"
            placeholder="Search by name, @username, or email…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            autoFocus
          />
          {error && <div className="error-banner">{error}</div>}
          {users.map((u) => {
            const isOnline = onlineUsers.includes(String(u._id));
            return (
              <div key={u._id} className="list-row">
                <div className="user-pill">
                  <div
                    className={`avatar avatar-sm ${isOnline ? 'online-ring' : ''}`}
                    style={{ background: getAvatarColor(u.name) }}
                  >
                    {getInitials(u.name)}
                  </div>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{u.name}</div>
                    <div className="mono-label">@{u.username}</div>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={async () => {
                    await accessDirectChat(u._id);
                    onClose();
                  }}
                >
                  Open
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function GroupCreateModal({ onClose }) {
  const { setChats, chats, selectChat } = useChat();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [search, setSearch] = useState('');
  const [users, setUsers] = useState([]);
  const [selected, setSelected] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch(`/api/users?search=${encodeURIComponent(search)}`)
      .then((d) => setUsers(d.users || []))
      .catch((e) => setError(e.message));
  }, [search]);

  const toggle = (u) =>
    setSelected((prev) =>
      prev.some((x) => x._id === u._id)
        ? prev.filter((x) => x._id !== u._id)
        : [...prev, u]
    );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const data = await apiFetch('/api/chats/group', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
          users: selected.map((u) => u._id),
        }),
      });
      setChats([{ ...data.chat, unreadCount: 0 }, ...chats]);
      await selectChat(data.chat);
      onClose();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="display-heading">New Group Thread</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <XIcon size={16} />
          </button>
        </div>
        <div className="modal-body">
          {error && <div className="error-banner">{error}</div>}
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label>Group name</label>
              <input
                type="text"
                className="form-input"
                placeholder="CS Capstone Squad"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label>Description (optional)</label>
              <input
                type="text"
                className="form-input"
                placeholder="Sprint notes & demos"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            {selected.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                {selected.map((u) => (
                  <button
                    key={u._id}
                    type="button"
                    className="tag"
                    onClick={() => toggle(u)}
                  >
                    {u.name} ×
                  </button>
                ))}
              </div>
            )}
            <div className="form-group">
              <label>Members</label>
              <input
                type="text"
                className="form-input"
                placeholder="Search classmates…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 180, overflowY: 'auto', marginBottom: 14 }}>
              {users.map((u) => {
                const picked = selected.some((s) => s._id === u._id);
                return (
                  <div key={u._id} className="list-row">
                    <span style={{ fontSize: 13 }}>{u.name}</span>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => toggle(u)}
                    >
                      {picked ? 'Remove' : 'Add'}
                    </button>
                  </div>
                );
              })}
            </div>
            <button type="submit" className="btn-primary">
              Create Group
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export function StarredModal({ onClose }) {
  const { user } = useAuth();
  const { toggleStarMessage, selectChat } = useChat();
  const [starred, setStarred] = useState([]);

  useEffect(() => {
    apiFetch('/api/messages/starred/all')
      .then((d) => setStarred(d.messages || []))
      .catch(() => {});
  }, []);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="display-heading">Starred Notes</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <XIcon size={16} />
          </button>
        </div>
        <div className="modal-body">
          {starred.length === 0 ? (
            <p className="mono-label">No starred notes yet.</p>
          ) : (
            starred.map((msg) => (
              <div key={msg._id} className="list-row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent-signal)' }}>
                    {msg.sender?.name} in {getChatTitle(msg.chat, user?._id)}
                  </span>
                  <span className="mono-label">{formatTime(msg.createdAt)}</span>
                </div>
                <div style={{ fontSize: 13 }}>{msg.content || `[${msg.messageType}]`}</div>
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={async () => {
                      await selectChat(msg.chat);
                      onClose();
                    }}
                  >
                    Jump
                  </button>
                  <button
                    type="button"
                    className="btn-danger"
                    onClick={async () => {
                      await toggleStarMessage(msg._id);
                      setStarred((p) => p.filter((x) => x._id !== msg._id));
                    }}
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

export function ProfileSettingsModal({ onClose, onToast }) {
  const { user, updateUserLocal, logoutAllDevices } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [about, setAbout] = useState(user?.about || '');
  const [showLastSeen, setShowLastSeen] = useState(user?.privacy?.showLastSeen ?? true);
  const [showReadReceipts, setShowReadReceipts] = useState(user?.privacy?.showReadReceipts ?? true);
  const [groupAddPermission, setGroupAddPermission] = useState(user?.privacy?.groupAddPermission || 'everyone');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const data = await apiFetch('/api/users/profile', {
        method: 'PUT',
        body: JSON.stringify({
          name: name.trim(),
          about: about.trim(),
          privacy: { showLastSeen, showReadReceipts, groupAddPermission },
        }),
      });
      updateUserLocal(data.user);
      onToast?.('Settings saved');
      onClose();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('avatar', file);
    try {
      const data = await apiFetch('/api/users/avatar', {
        method: 'POST',
        body: formData,
      });
      updateUserLocal(data.user);
      onToast?.('Avatar updated');
    } catch (err) {
      setError(err.message);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/api/users/password', {
        method: 'PUT',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      onToast?.('Password updated');
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="display-heading">Profile & Privacy</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <XIcon size={16} />
          </button>
        </div>
        <div className="modal-body">
          {error && <div className="error-banner">{error}</div>}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="avatar" style={{ width: 52, height: 52, background: getAvatarColor(name) }}>
              {user?.avatar ? (
                <img src={user.avatar} alt={name} style={{ width: '100%', height: '100%', borderRadius: 'inherit', objectFit: 'cover' }} />
              ) : (
                getInitials(name)
              )}
            </div>
            <label className="btn-secondary" style={{ cursor: 'pointer' }}>
              Upload avatar
              <input type="file" accept="image/*" hidden onChange={handleAvatarUpload} />
            </label>
          </div>

          <form onSubmit={handleSaveProfile}>
            <div className="form-group">
              <label>Display name</label>
              <input className="form-input" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className="form-group">
              <label>About</label>
              <input className="form-input" value={about} onChange={(e) => setAbout(e.target.value)} maxLength={140} />
            </div>
            <div className="list-row" style={{ marginBottom: 8 }}>
              <span style={{ fontSize: 13 }}>Show last seen</span>
              <input type="checkbox" checked={showLastSeen} onChange={(e) => setShowLastSeen(e.target.checked)} />
            </div>
            <div className="list-row" style={{ marginBottom: 8 }}>
              <span style={{ fontSize: 13 }}>Send read receipts</span>
              <input type="checkbox" checked={showReadReceipts} onChange={(e) => setShowReadReceipts(e.target.checked)} />
            </div>
            <div className="form-group">
              <label>Who can add me to groups</label>
              <select className="form-input" value={groupAddPermission} onChange={(e) => setGroupAddPermission(e.target.value)}>
                <option value="everyone">Everyone</option>
                <option value="nobody">Nobody</option>
              </select>
            </div>
            <button type="submit" className="btn-primary">Save Profile & Privacy</button>
          </form>

          <form onSubmit={handlePasswordChange} style={{ borderTop: '1px solid var(--border-hairline)', paddingTop: 12 }}>
            <div className="mono-label" style={{ marginBottom: 8 }}>CHANGE PASSWORD</div>
            <div className="form-group">
              <input type="password" className="form-input" placeholder="Current password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
            </div>
            <div className="form-group">
              <input type="password" className="form-input" placeholder="New password (min 6 chars)" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
            </div>
            <button type="submit" className="btn-secondary">Update Password</button>
          </form>

          <button type="button" className="btn-danger" onClick={logoutAllDevices} style={{ justifyContent: 'center' }}>
            Log out from all devices
          </button>
        </div>
      </div>
    </div>
  );
}

export function ForwardModal({ message, onClose, onToast }) {
  const { user } = useAuth();
  const { chats } = useChat();

  const handleForward = async (targetChatId) => {
    try {
      await apiFetch(`/api/messages/${message._id}/forward`, {
        method: 'POST',
        body: JSON.stringify({ targetChatId }),
      });
      onToast?.('Message forwarded');
      onClose();
    } catch (err) {
      onToast?.(err.message);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="display-heading">Forward To</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <XIcon size={16} />
          </button>
        </div>
        <div className="modal-body">
          {chats.map((c) => (
            <div key={c._id} className="list-row">
              <span style={{ fontSize: 13, fontWeight: 600 }}>{getChatTitle(c, user?._id)}</span>
              <button type="button" className="btn-secondary" onClick={() => handleForward(c._id)}>
                Send
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ReportModal({ target, onClose, onToast }) {
  const [reason, setReason] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!reason.trim()) return;
    await apiFetch('/api/users/reports', {
      method: 'POST',
      body: JSON.stringify({
        reportedUser: target.type === 'user' ? target.id : null,
        reportedMessage: target.type === 'message' ? target.id : null,
        reason: reason.trim(),
      }),
    });
    onToast?.('Report submitted to admin');
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="display-heading">Submit Report</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <XIcon size={16} />
          </button>
        </div>
        <form className="modal-body" onSubmit={handleSubmit}>
          <textarea
            className="form-input"
            rows={3}
            placeholder="Describe the issue…"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
          />
          <button type="submit" className="btn-primary">Send Report</button>
        </form>
      </div>
    </div>
  );
}
