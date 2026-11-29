import { useState } from 'react';
import {
  ReplyIcon,
  StarIcon,
  CopyIcon,
  TrashIcon,
  EditIcon,
  ForwardIcon,
  FlagIcon,
  CheckIcon,
  DoubleCheckIcon,
  ClockIcon,
} from './Icons';
import { formatTime, formatDuration } from '../utils/chatHelpers';

const QUICK_EMOJIS = ['👍', '❤️', '😂', '😮', '🙏'];

export default function MessageBubble({
  msg,
  isMine,
  isFirstInGroup,
  isGroupChat,
  isHighlighted,
  currentUserId,
  currentUserRole,
  onReply,
  onReact,
  onStar,
  onCopy,
  onEdit,
  onDelete,
  onForward,
  onReport,
  onRetry,
  onJumpToMessage,
  onOpenMedia,
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(msg.content);

  const isStarred = (msg.starredBy || []).some(
    (id) => String(id) === String(currentUserId)
  );
  const isSeen =
    isMine &&
    (msg.readBy || []).some((r) => String(r._id || r) !== String(currentUserId));
  const isDelivered =
    isMine &&
    (msg.deliveredTo || []).some((id) => String(id) !== String(currentUserId));

  const canEdit =
    isMine &&
    !msg.isDeleted &&
    msg.messageType === 'text' &&
    Date.now() - new Date(msg.createdAt).getTime() <= 15 * 60 * 1000;

  const groupedReactions = [];
  const rMap = new Map();
  (msg.reactions || []).forEach((r) => {
    const uid = String(r.user?._id || r.user);
    if (!rMap.has(r.emoji)) {
      const entry = { emoji: r.emoji, count: 0, includesMe: false };
      rMap.set(r.emoji, entry);
      groupedReactions.push(entry);
    }
    const entry = rMap.get(r.emoji);
    entry.count += 1;
    if (uid === String(currentUserId)) entry.includesMe = true;
  });

  const submitEdit = async (e) => {
    e.preventDefault();
    if (!draft.trim() || draft.trim() === msg.content) {
      setEditing(false);
      return;
    }
    await onEdit(msg._id, draft.trim());
    setEditing(false);
  };

  return (
    <div
      id={`msg-${msg._id}`}
      className={`message-row ${isMine ? 'mine' : 'theirs'} ${
        isFirstInGroup ? 'first-in-group' : ''
      } ${isHighlighted ? 'highlighted' : ''}`}
    >
      {!msg.isDeleted && !msg._optimistic && (
        <div className="message-actions">
          {QUICK_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              className="msg-act-btn"
              onClick={() => onReact(msg._id, emoji)}
              aria-label={`React with ${emoji}`}
            >
              {emoji}
            </button>
          ))}
          <button
            type="button"
            className="msg-act-btn"
            onClick={() => onReply(msg)}
            title="Reply"
            aria-label="Reply"
          >
            <ReplyIcon size={14} />
          </button>
          <button
            type="button"
            className="msg-act-btn"
            onClick={() => onForward(msg)}
            title="Forward"
            aria-label="Forward"
          >
            <ForwardIcon size={14} />
          </button>
          <button
            type="button"
            className="msg-act-btn"
            onClick={() => onStar(msg._id)}
            title={isStarred ? 'Unstar' : 'Star'}
            aria-label={isStarred ? 'Unstar' : 'Star'}
          >
            <StarIcon size={14} filled={isStarred} />
          </button>
          {canEdit && (
            <button
              type="button"
              className="msg-act-btn"
              onClick={() => {
                setDraft(msg.content);
                setEditing(true);
              }}
              title="Edit"
              aria-label="Edit"
            >
              <EditIcon size={14} />
            </button>
          )}
          {msg.content && (
            <button
              type="button"
              className="msg-act-btn"
              onClick={() => onCopy(msg.content)}
              title="Copy"
              aria-label="Copy"
            >
              <CopyIcon size={14} />
            </button>
          )}
          {!isMine && (
            <button
              type="button"
              className="msg-act-btn"
              onClick={() => onReport(msg)}
              title="Report"
              aria-label="Report"
            >
              <FlagIcon size={14} />
            </button>
          )}
          <button
            type="button"
            className="msg-act-btn"
            onClick={() =>
              onDelete(
                msg._id,
                isMine || currentUserRole === 'admin' ? 'everyone' : 'me'
              )
            }
            title={
              isMine || currentUserRole === 'admin'
                ? 'Delete for everyone'
                : 'Delete for me'
            }
            aria-label="Delete"
          >
            <TrashIcon size={14} />
          </button>
        </div>
      )}

      <div className="message-bubble">
        {isGroupChat && !isMine && isFirstInGroup && (
          <div className="message-sender">{msg.sender?.name || 'Classmate'}</div>
        )}

        {msg.forwardedFrom && !msg.isDeleted && (
          <div className="mono-label" style={{ marginBottom: 4, fontSize: 10 }}>
            Forwarded
          </div>
        )}

        {msg.replyTo && !msg.isDeleted && (
          <div
            className="reply-quote"
            onClick={() => onJumpToMessage(msg.replyTo._id)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onJumpToMessage(msg.replyTo._id);
            }}
          >
            <div className="reply-quote-sender">
              {msg.replyTo.sender?.name || 'Classmate'}
            </div>
            <div className="reply-quote-text">
              {msg.replyTo.isDeleted
                ? 'This message was deleted'
                : msg.replyTo.content || `[${msg.replyTo.messageType}]`}
            </div>
          </div>
        )}

        {msg.isDeleted ? (
          <div className="message-content deleted">This message was deleted</div>
        ) : editing ? (
          <form onSubmit={submitEdit} style={{ display: 'flex', gap: 6 }}>
            <input
              type="text"
              className="form-input"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              autoFocus
            />
            <button type="submit" className="btn-secondary">
              Save
            </button>
          </form>
        ) : (
          <>
            {msg.messageType === 'image' && msg.mediaUrl && (
              <img
                src={msg.mediaUrl}
                alt={msg.mediaName || 'Attachment'}
                onClick={() =>
                  onOpenMedia?.({
                    url: msg.mediaUrl,
                    name: msg.mediaName || 'photo',
                    type: 'image',
                  })
                }
                style={{
                  maxWidth: 260,
                  borderRadius: 8,
                  marginBottom: msg.content ? 6 : 0,
                  display: 'block',
                  cursor: 'zoom-in',
                }}
              />
            )}

            {msg.messageType === 'video' && msg.mediaUrl && (
              <video
                src={msg.mediaUrl}
                controls
                style={{ maxWidth: 260, borderRadius: 8, display: 'block' }}
              />
            )}

            {msg.messageType === 'audio' && msg.mediaUrl && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <audio src={msg.mediaUrl} controls style={{ height: 34, maxWidth: 230 }} />
                {msg.mediaDuration > 0 && (
                  <span className="mono-label">
                    {formatDuration(msg.mediaDuration)}
                  </span>
                )}
              </div>
            )}

            {msg.messageType === 'document' && msg.mediaUrl && (
              <a
                href={msg.mediaUrl}
                target="_blank"
                rel="noreferrer"
                style={{
                  display: 'inline-block',
                  padding: '6px 10px',
                  borderRadius: 6,
                  border: '1px solid var(--border-hairline)',
                  color: 'inherit',
                  fontSize: 13,
                  marginBottom: 4,
                }}
              >
                {msg.mediaName || 'Download document'}
              </a>
            )}

            {msg.content && <div className="message-content">{msg.content}</div>}

            {msg.linkPreview?.url && (
              <a
                href={msg.linkPreview.url}
                target="_blank"
                rel="noreferrer"
                className="link-preview-card"
              >
                <span className="link-preview-title">{msg.linkPreview.title}</span>
                {msg.linkPreview.description && (
                  <span className="link-preview-desc">
                    {msg.linkPreview.description}
                  </span>
                )}
              </a>
            )}
          </>
        )}

        <div className="message-meta">
          {msg.isEdited && !msg.isDeleted && <span>edited</span>}
          {!msg.isDeleted && isStarred && (
            <span style={{ color: 'var(--warning)' }}>
              <StarIcon size={11} filled />
            </span>
          )}
          <span>{formatTime(msg.createdAt)}</span>
          {isMine && !msg.isDeleted && (
            <span
              className={`ticks-icon ${isSeen ? 'seen' : ''}`}
              title={
                msg._failed
                  ? 'Failed'
                  : msg._optimistic
                  ? 'Sending'
                  : isSeen
                  ? 'Seen'
                  : isDelivered
                  ? 'Delivered'
                  : 'Sent'
              }
            >
              {msg._failed ? (
                <button
                  type="button"
                  onClick={() => onRetry(msg)}
                  style={{ color: 'var(--danger)', fontSize: 11 }}
                >
                  Retry
                </button>
              ) : msg._optimistic ? (
                <ClockIcon size={12} />
              ) : isSeen || isDelivered ? (
                <DoubleCheckIcon size={14} />
              ) : (
                <CheckIcon size={13} />
              )}
            </span>
          )}
        </div>
      </div>

      {groupedReactions.length > 0 && (
        <div className="reactions-bar">
          {groupedReactions.map((r) => (
            <button
              key={r.emoji}
              type="button"
              className={`reaction-pill ${r.includesMe ? 'mine' : ''}`}
              onClick={() => onReact(msg._id, r.emoji)}
            >
              <span>{r.emoji}</span>
              {r.count > 1 && <span>{r.count}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
