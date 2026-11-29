import { useState } from 'react';
import { apiFetch } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import {
  XIcon,
  ArchiveIcon,
  BellOffIcon,
  PinIcon,
  FlagIcon,
} from './Icons';
import {
  getAvatarColor,
  getInitials,
  getOtherUser,
  getChatTitle,
  formatLastSeen,
} from '../utils/chatHelpers';

export default function InfoDrawer({ onClose, onReportUser, onToast }) {
  const { user } = useAuth();
  const {
    selectedChat,
    setSelectedChat,
    setChats,
    chats,
    loadChats,
    onlineUsers,
  } = useChat();

  const [groupName, setGroupName] = useState(selectedChat?.chatName || '');
  const [groupDesc, setGroupDesc] = useState(selectedChat?.description || '');
  const [memberSearch, setMemberSearch] = useState('');
  const [searchResults, setSearchResults] = useState([]);

  if (!selectedChat) return null;

  const title = getChatTitle(selectedChat, user?._id);
  const other = getOtherUser(selectedChat, user?._id);
  const isOnline =
    !selectedChat.isGroupChat && other && onlineUsers.includes(String(other._id));

  const isGroupAdmin =
    selectedChat.isGroupChat &&
    (user?.role === 'admin' ||
      String(selectedChat.groupAdmin?._id || selectedChat.groupAdmin) ===
        String(user?._id) ||
      (selectedChat.admins || []).some(
        (a) => String(a._id || a) === String(user?._id)
      ));

  const handleChatToggle = async (action) => {
    await apiFetch(`/api/chats/${selectedChat._id}/${action}`, { method: 'PATCH' });
    await loadChats();
    onToast?.(`Chat ${action} updated`);
  };

  const handleSaveGroup = async (e) => {
    e.preventDefault();
    try {
      const data = await apiFetch('/api/chats/group/rename', {
        method: 'PUT',
        body: JSON.stringify({
          chatId: selectedChat._id,
          chatName: groupName.trim(),
          description: groupDesc.trim(),
        }),
      });
      setSelectedChat(data.chat);
      setChats(chats.map((c) => (c._id === data.chat._id ? { ...c, ...data.chat } : c)));
      onToast?.('Group updated');
    } catch (err) {
      onToast?.(err.message);
    }
  };

  const handleSearchUsers = async (q) => {
    setMemberSearch(q);
    if (!q.trim()) {
      setSearchResults([]);
      return;
    }
    const data = await apiFetch(`/api/users?search=${encodeURIComponent(q)}`);
    setSearchResults(data.users || []);
  };

  const handleAddMember = async (userId) => {
    try {
      const data = await apiFetch('/api/chats/group/add', {
        method: 'PUT',
        body: JSON.stringify({ chatId: selectedChat._id, userId }),
      });
      setSelectedChat(data.chat);
      setMemberSearch('');
      setSearchResults([]);
    } catch (err) {
      onToast?.(err.message);
    }
  };

  const handleRemoveMember = async (userId) => {
    try {
      const data = await apiFetch('/api/chats/group/remove', {
        method: 'PUT',
        body: JSON.stringify({ chatId: selectedChat._id, userId }),
      });
      if (String(userId) === String(user?._id)) {
        setSelectedChat(null);
        loadChats();
        onClose();
      } else {
        setSelectedChat(data.chat);
      }
    } catch (err) {
      onToast?.(err.message);
    }
  };

  const handleToggleAdmin = async (userId) => {
    try {
      const data = await apiFetch('/api/chats/group/admin', {
        method: 'PUT',
        body: JSON.stringify({ chatId: selectedChat._id, userId }),
      });
      setSelectedChat(data.chat);
    } catch (err) {
      onToast?.(err.message);
    }
  };

  return (
    <aside className="info-drawer" aria-label="Conversation details">
      <div className="info-drawer-header">
        <span className="display-heading" style={{ fontSize: 16 }}>
          {selectedChat.isGroupChat ? 'Group Details' : 'Contact Card'}
        </span>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close drawer">
          <XIcon size={17} />
        </button>
      </div>

      <div className="info-drawer-body">
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 8 }}>
          <div
            className={`avatar ${isOnline ? 'online-ring' : ''}`}
            style={{
              width: 72,
              height: 72,
              fontSize: 24,
              background: selectedChat.isGroupChat ? '#0E9F8E' : getAvatarColor(title),
            }}
          >
            {getInitials(title)}
          </div>
          <div>
            <h3 className="display-heading" style={{ fontSize: 18 }}>{title}</h3>
            <p className="mono-label" style={{ marginTop: 3 }}>
              {selectedChat.isGroupChat
                ? `${selectedChat.users?.length || 0} members`
                : isOnline
                ? 'Online'
                : formatLastSeen(other)}
            </p>
          </div>
        </div>

        {!selectedChat.isGroupChat && other && (
          <>
            <div className="list-row" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
              <span className="mono-label">ABOUT</span>
              <span style={{ fontSize: 13 }}>{other.about || 'Listening to late-night radio.'}</span>
            </div>
            <div className="list-row" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
              <span className="mono-label">HANDLE</span>
              <span style={{ fontSize: 13 }}>@{other.username} • {other.email}</span>
            </div>
          </>
        )}

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => handleChatToggle('pin')}
          >
            <PinIcon size={14} /> Pin
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => handleChatToggle('mute')}
          >
            <BellOffIcon size={14} /> Mute
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => handleChatToggle('archive')}
          >
            <ArchiveIcon size={14} /> Archive
          </button>
          {!selectedChat.isGroupChat && other && (
            <button
              type="button"
              className="btn-danger"
              onClick={() => onReportUser?.(other)}
            >
              <FlagIcon size={14} /> Report
            </button>
          )}
        </div>

        {selectedChat.isGroupChat && (
          <>
            <form onSubmit={handleSaveGroup} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <label className="mono-label">GROUP NAME & DESCRIPTION</label>
              <input
                type="text"
                className="form-input"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
              />
              <input
                type="text"
                className="form-input"
                placeholder="Group description…"
                value={groupDesc}
                onChange={(e) => setGroupDesc(e.target.value)}
              />
              <button type="submit" className="btn-secondary">
                Save details
              </button>
            </form>

            <div>
              <div className="mono-label" style={{ marginBottom: 8 }}>
                MEMBERS ({selectedChat.users?.length || 0})
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {(selectedChat.users || []).map((m) => {
                  const isSelf = String(m._id) === String(user?._id);
                  const mIsAdmin =
                    String(selectedChat.groupAdmin?._id || selectedChat.groupAdmin) ===
                      String(m._id) ||
                    (selectedChat.admins || []).some(
                      (a) => String(a._id || a) === String(m._id)
                    );

                  return (
                    <div key={m._id} className="list-row">
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 600 }}>{m.name}</div>
                        {mIsAdmin && <span className="tag">Admin</span>}
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        {isGroupAdmin && !isSelf && (
                          <button
                            type="button"
                            className="btn-secondary"
                            style={{ padding: '4px 8px', fontSize: 11 }}
                            onClick={() => handleToggleAdmin(m._id)}
                          >
                            {mIsAdmin ? 'Demote' : 'Admin'}
                          </button>
                        )}
                        {(isGroupAdmin || isSelf) && (
                          <button
                            type="button"
                            className="btn-danger"
                            onClick={() => handleRemoveMember(m._id)}
                          >
                            {isSelf ? 'Leave' : 'Remove'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {isGroupAdmin && (
              <div>
                <div className="mono-label" style={{ marginBottom: 6 }}>
                  ADD MEMBER
                </div>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Search by username or email…"
                  value={memberSearch}
                  onChange={(e) => handleSearchUsers(e.target.value)}
                />
                {searchResults
                  .filter(
                    (u) =>
                      !(selectedChat.users || []).some(
                        (m) => String(m._id) === String(u._id)
                      )
                  )
                  .map((u) => (
                    <div key={u._id} className="list-row" style={{ marginTop: 6 }}>
                      <span style={{ fontSize: 13 }}>{u.name}</span>
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => handleAddMember(u._id)}
                      >
                        Add
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
