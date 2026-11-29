import { getAvatarColor, getInitials, formatLastSeen } from '../utils/chatHelpers';

export default function ContactInfoModal({ contact, isOnline, onClose, onOpenStarred }) {
  if (!contact) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Contact Info</h3>
          <button type="button" className="icon-btn" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="modal-body" style={{ alignItems: 'center', textAlign: 'center' }}>
          <div
            className="avatar"
            style={{
              width: 84,
              height: 84,
              fontSize: 28,
              background: getAvatarColor(contact.name),
            }}
          >
            {getInitials(contact.name)}
            {isOnline && <span className="online-dot" style={{ width: 16, height: 16 }} />}
          </div>
          <div>
            <h2 style={{ fontSize: 20, marginBottom: 4 }}>{contact.name}</h2>
            <p style={{ fontSize: 13, color: isOnline ? 'var(--accent-hover)' : 'var(--text-secondary)' }}>
              {isOnline ? '● Online' : formatLastSeen(contact.lastSeen)}
            </p>
          </div>

          <div
            className="list-row"
            style={{ width: '100%', flexDirection: 'column', alignItems: 'flex-start', textAlign: 'left' }}
          >
            <span style={{ fontSize: 11, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              About
            </span>
            <span style={{ fontSize: 14 }}>
              {contact.bio || 'Hey there! I am using ChatBuddy.'}
            </span>
          </div>

          <div
            className="list-row"
            style={{ width: '100%', flexDirection: 'column', alignItems: 'flex-start', textAlign: 'left' }}
          >
            <span style={{ fontSize: 11, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              Email
            </span>
            <span style={{ fontSize: 14 }}>{contact.email}</span>
          </div>

          <button
            type="button"
            className="btn-secondary"
            style={{ width: '100%' }}
            onClick={() => {
              onClose();
              onOpenStarred?.();
            }}
          >
            ★ View Starred Messages
          </button>
        </div>
      </div>
    </div>
  );
}
