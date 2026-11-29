import { useState } from 'react';
import { apiFetch } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { getAvatarColor, getInitials } from '../utils/chatHelpers';

export default function ProfileModal({ onClose, onSaved }) {
  const { user, updateUserLocal } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSave = async (e) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError('Name must be at least 2 characters.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const data = await apiFetch('/api/users/profile', {
        method: 'PUT',
        body: JSON.stringify({ name: name.trim(), bio: bio.trim() }),
      });
      updateUserLocal(data.user);
      onSaved?.('Profile updated');
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>My Profile</h3>
          <button type="button" className="icon-btn" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="modal-body">
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 8 }}>
            <div
              className="avatar"
              style={{
                width: 64,
                height: 64,
                fontSize: 22,
                background: getAvatarColor(name || user?.name),
              }}
            >
              {getInitials(name || user?.name)}
            </div>
            <div>
              <div style={{ fontWeight: 600, fontSize: 16 }}>{user?.email}</div>
              <span className={`tag ${user?.role === 'admin' ? 'admin' : ''}`}>
                {user?.role === 'admin' ? 'Admin' : 'Classmate'}
              </span>
            </div>
          </div>

          {error && <div className="error-banner">{error}</div>}

          <form onSubmit={handleSave}>
            <div className="form-group">
              <label>Your Name</label>
              <input
                type="text"
                className="form-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label>About / Status</label>
              <input
                type="text"
                className="form-input"
                maxLength={140}
                placeholder="Hey there! I am using ChatBuddy."
                value={bio}
                onChange={(e) => setBio(e.target.value)}
              />
            </div>

            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
