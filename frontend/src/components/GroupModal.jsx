import { useState, useEffect } from 'react';
import { apiFetch } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';

export default function GroupModal({ mode, onClose }) {
  const { user } = useAuth();
  const { selectedChat, setSelectedChat, setChats, selectChat } = useChat();

  const [groupName, setGroupName] = useState(
    mode === 'manage' && selectedChat ? selectedChat.chatName : ''
  );
  const [search, setSearch] = useState('');
  const [availableUsers, setAvailableUsers] = useState([]);
  const [selectedUsers, setSelectedUsers] = useState([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const loadUsers = async () => {
      try {
        const data = await apiFetch(
          `/api/users?search=${encodeURIComponent(search)}`
        );
        setAvailableUsers(data.users || []);
      } catch (err) {
        setError(err.message);
      }
    };
    loadUsers();
  }, [search]);

  const toggleUser = (u) => {
    setSelectedUsers((prev) =>
      prev.some((item) => item._id === u._id)
        ? prev.filter((item) => item._id !== u._id)
        : [...prev, u]
    );
  };

  const handleCreateGroup = async (e) => {
    e.preventDefault();
    setError('');
    if (!groupName.trim()) {
      setError('Please enter a group name.');
      return;
    }
    if (selectedUsers.length < 1) {
      setError('Select at least 1 classmate.');
      return;
    }

    setSubmitting(true);
    try {
      const data = await apiFetch('/api/chats/group', {
        method: 'POST',
        body: JSON.stringify({
          name: groupName.trim(),
          users: selectedUsers.map((u) => u._id),
        }),
      });
      setChats((prev) => [{ ...data.chat, unreadCount: 0 }, ...prev]);
      await selectChat(data.chat);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRename = async (e) => {
    e.preventDefault();
    if (!groupName.trim()) return;
    setError('');
    try {
      const data = await apiFetch('/api/chats/group/rename', {
        method: 'PUT',
        body: JSON.stringify({
          chatId: selectedChat._id,
          chatName: groupName.trim(),
        }),
      });
      setSelectedChat(data.chat);
      setChats((prev) =>
        prev.map((c) => (c._id === data.chat._id ? { ...c, ...data.chat } : c))
      );
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAddMember = async (userId) => {
    setError('');
    try {
      const data = await apiFetch('/api/chats/group/add', {
        method: 'PUT',
        body: JSON.stringify({ chatId: selectedChat._id, userId }),
      });
      setSelectedChat(data.chat);
      setChats((prev) =>
        prev.map((c) => (c._id === data.chat._id ? { ...c, ...data.chat } : c))
      );
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRemoveMember = async (userId) => {
    setError('');
    try {
      const data = await apiFetch('/api/chats/group/remove', {
        method: 'PUT',
        body: JSON.stringify({ chatId: selectedChat._id, userId }),
      });
      if (String(userId) === String(user._id)) {
        setSelectedChat(null);
        setChats((prev) => prev.filter((c) => c._id !== selectedChat._id));
        onClose();
      } else {
        setSelectedChat(data.chat);
        setChats((prev) =>
          prev.map((c) => (c._id === data.chat._id ? { ...c, ...data.chat } : c))
        );
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const isGroupAdmin =
    mode === 'manage' &&
    selectedChat &&
    (String(selectedChat.groupAdmin?._id || selectedChat.groupAdmin) ===
      String(user?._id) ||
      user?.role === 'admin');

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{mode === 'create' ? 'Create Group Chat' : 'Manage Group'}</h3>
          <button type="button" className="icon-btn" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="modal-body">
          {error && <div className="error-banner">{error}</div>}

          {mode === 'create' ? (
            <form onSubmit={handleCreateGroup}>
              <div className="form-group">
                <label>Group Name</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. CS Capstone Squad"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                />
              </div>

              {selectedUsers.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                  {selectedUsers.map((u) => (
                    <button
                      type="button"
                      key={u._id}
                      className="tag"
                      onClick={() => toggleUser(u)}
                    >
                      {u.name} ✕
                    </button>
                  ))}
                </div>
              )}

              <div className="form-group">
                <label>Add Classmates</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Search classmates..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 200, overflowY: 'auto', marginBottom: 14 }}>
                {availableUsers.map((u) => {
                  const picked = selectedUsers.some((s) => s._id === u._id);
                  return (
                    <div key={u._id} className="list-row">
                      <span>{u.name}</span>
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => toggleUser(u)}
                      >
                        {picked ? 'Remove' : 'Add'}
                      </button>
                    </div>
                  );
                })}
              </div>

              <button
                type="submit"
                className="btn-primary"
                disabled={submitting}
              >
                {submitting ? 'Creating...' : 'Create Group'}
              </button>
            </form>
          ) : (
            <>
              <form onSubmit={handleRename} style={{ display: 'flex', gap: 8 }}>
                <input
                  type="text"
                  className="form-input"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                />
                <button type="submit" className="btn-secondary">
                  Rename
                </button>
              </form>

              <div>
                <h4 style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8 }}>
                  Members ({selectedChat?.users?.length || 0})
                </h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {(selectedChat?.users || []).map((member) => {
                    const isSelf = String(member._id) === String(user?._id);
                    const isCreator =
                      String(selectedChat.groupAdmin?._id || selectedChat.groupAdmin) ===
                      String(member._id);
                    return (
                      <div key={member._id} className="list-row">
                        <div>
                          <span style={{ fontSize: 14 }}>{member.name}</span>{' '}
                          {isCreator && <span className="tag">Group Admin</span>}
                        </div>
                        {(isGroupAdmin || isSelf) && (
                          <button
                            type="button"
                            className="btn-danger"
                            onClick={() => handleRemoveMember(member._id)}
                          >
                            {isSelf ? 'Leave' : 'Remove'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {isGroupAdmin && (
                <div>
                  <h4 style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8 }}>
                    Add Member
                  </h4>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Search classmates to add..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    style={{ marginBottom: 8 }}
                  />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {availableUsers
                      .filter(
                        (u) =>
                          !(selectedChat?.users || []).some(
                            (m) => String(m._id) === String(u._id)
                          )
                      )
                      .map((u) => (
                        <div key={u._id} className="list-row">
                          <span>{u.name}</span>
                          <button
                            type="button"
                            className="btn-secondary"
                            onClick={() => handleAddMember(u._id)}
                          >
                            + Add
                          </button>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
