import { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { apiFetch } from '../services/api';
import MessageBubble from './MessageBubble';
import {
  ArrowLeftIcon,
  PhoneIcon,
  VideoIcon,
  SearchIcon,
  InfoIcon,
  PaperclipIcon,
  SmileIcon,
  MicIcon,
  SendIcon,
  TrashIcon,
  XIcon,
} from './Icons';
import {
  getAvatarColor,
  getInitials,
  getOtherUser,
  getChatTitle,
  formatDateLabel,
  formatLastSeen,
  formatDuration,
} from '../utils/chatHelpers';

const PICKER_EMOJIS = [
  '😀', '😂', '🥹', '😍', '🤩', '😎', '🤔',
  '👍', '👏', '🙌', '🙏', '🔥', '💯', '🎉',
  '❤️', '💙', '💚', '🚀', '💻', '📚', '☕',
];

const PATTERNS = ['pattern-dots', 'pattern-grid', 'pattern-lines', ''];

export default function ChatWindow({
  onToggleInfo,
  onForwardMessage,
  onReportMessage,
  onToast,
  hiddenMobile,
}) {
  const { user } = useAuth();
  const {
    selectedChat,
    setSelectedChat,
    messages,
    hasMore,
    loadingMessages,
    loadingMore,
    loadMoreMessages,
    onlineUsers,
    typingMap,
    sendMessage,
    retryMessage,
    editMessage,
    deleteMessage,
    toggleStarMessage,
    reactToMessage,
    emitTyping,
    emitStopTyping,
    startCall,
  } = useChat();

  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [replyingTo, setReplyingTo] = useState(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const [highlightedId, setHighlightedId] = useState(null);
  const [patternIdx, setPatternIdx] = useState(0);
  const [lightboxMedia, setLightboxMedia] = useState(null);

  // Voice recording state
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const recTimerRef = useRef(null);

  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, selectedChat?._id]);

  useEffect(() => {
    setShowSearch(false);
    setSearchQuery('');
    setSearchResults(null);
    setReplyingTo(null);
    setShowEmojiPicker(false);
  }, [selectedChat?._id]);

  if (!selectedChat) {
    return (
      <section className={`chat-window ${hiddenMobile ? 'hidden-mobile' : ''}`}>
        <div className="empty-state">
          <div className="brand-square" style={{ width: 52, height: 52, fontSize: 20 }}>
            CB
          </div>
          <h2 className="display-heading" style={{ fontSize: 24, color: 'var(--ink-primary)' }}>
            Open a notebook page.
          </h2>
          <p style={{ maxWidth: 360, fontSize: 14, lineHeight: 1.55 }}>
            Pick a classmate or group on the left, or press{' '}
            <span className="mono-label">Ctrl/Cmd + K</span> to jump straight to a thread.
          </p>
        </div>
      </section>
    );
  }

  const title = getChatTitle(selectedChat, user?._id);
  const other = getOtherUser(selectedChat, user?._id);
  const isOtherOnline =
    !selectedChat.isGroupChat && other && onlineUsers.includes(String(other._id));
  const typingNames = Object.values(typingMap[String(selectedChat._id)] || {});

  let statusText = '';
  let statusClass = '';
  if (typingNames.length > 0) {
    statusText =
      typingNames.length === 1
        ? `${typingNames[0]} is typing…`
        : `${typingNames[0]} and ${typingNames.length - 1} other${
            typingNames.length > 2 ? 's' : ''
          } are typing…`;
    statusClass = 'typing';
  } else if (selectedChat.isGroupChat) {
    const onlineGroupCount = (selectedChat.users || []).filter((u) =>
      onlineUsers.includes(String(u._id || u))
    ).length;
    statusText = `${selectedChat.users?.length || 0} members • ${onlineGroupCount} online`;
  } else {
    statusText = isOtherOnline ? 'Online' : formatLastSeen(other);
    if (isOtherOnline) statusClass = 'online';
  }

  const handleInputChange = (e) => {
    setText(e.target.value);
    emitTyping(selectedChat._id);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      emitStopTyping(selectedChat._id);
    }, 1800);
  };

  const handleSendText = async (e) => {
    e.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    try {
      const content = text.trim();
      const replyId = replyingTo?._id || null;
      setText('');
      setReplyingTo(null);
      setShowEmojiPicker(false);
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      await sendMessage({ content, messageType: 'text', replyTo: replyId });
    } finally {
      setSending(false);
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    try {
      const formData = new FormData();
      formData.append('file', file);
      const uploaded = await apiFetch('/api/messages/upload', {
        method: 'POST',
        body: formData,
      });
      await sendMessage({
        messageType: uploaded.messageType,
        mediaUrl: uploaded.mediaUrl,
        mediaName: uploaded.mediaName,
        mediaMime: uploaded.mediaMime,
        content: text.trim(),
        replyTo: replyingTo?._id || null,
      });
      setText('');
      setReplyingTo(null);
    } catch (err) {
      onToast?.(err.message);
    }
  };

  const startVoiceRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.start();
      mediaRecorderRef.current = { recorder, stream };
      setRecSeconds(0);
      setRecording(true);
      recTimerRef.current = setInterval(() => setRecSeconds((s) => s + 1), 1000);
    } catch {
      onToast?.('Microphone permission denied');
    }
  };

  const stopVoiceRecording = (send) => {
    const current = mediaRecorderRef.current;
    if (!current) return;
    clearInterval(recTimerRef.current);
    const duration = recSeconds;

    current.recorder.onstop = async () => {
      current.stream.getTracks().forEach((t) => t.stop());
      setRecording(false);
      if (!send || audioChunksRef.current.length === 0) return;

      const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
      const formData = new FormData();
      formData.append('file', blob, `voice-${Date.now()}.webm`);
      try {
        const uploaded = await apiFetch('/api/messages/upload', {
          method: 'POST',
          body: formData,
        });
        await sendMessage({
          messageType: 'audio',
          mediaUrl: uploaded.mediaUrl,
          mediaName: uploaded.mediaName,
          mediaMime: uploaded.mediaMime,
          mediaDuration: duration,
          replyTo: replyingTo?._id || null,
        });
        setReplyingTo(null);
      } catch (err) {
        onToast?.(err.message);
      }
    };

    current.recorder.stop();
    mediaRecorderRef.current = null;
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    try {
      const data = await apiFetch(
        `/api/messages/${selectedChat._id}/search?q=${encodeURIComponent(
          searchQuery.trim()
        )}`
      );
      setSearchResults(data.messages || []);
    } catch (err) {
      onToast?.(err.message);
    }
  };

  const jumpToMessage = (messageId) => {
    const el = document.getElementById(`msg-${messageId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedId(String(messageId));
      setTimeout(() => setHighlightedId(null), 1800);
    }
  };

  const handleCopy = async (content) => {
    try {
      await navigator.clipboard.writeText(content);
      onToast?.('Copied to clipboard');
    } catch {
      onToast?.('Copy failed');
    }
  };

  const matchedIds = new Set((searchResults || []).map((m) => String(m._id)));

  return (
    <section className={`chat-window ${hiddenMobile ? 'hidden-mobile' : ''}`}>
      <header className="chat-header">
        <div
          className="user-pill clickable"
          onClick={onToggleInfo}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onToggleInfo?.();
          }}
        >
          <button
            type="button"
            className="icon-btn"
            onClick={(e) => {
              e.stopPropagation();
              setSelectedChat(null);
            }}
            aria-label="Back to threads"
          >
            <ArrowLeftIcon size={17} />
          </button>
          <div
            className={`avatar ${isOtherOnline ? 'online-ring' : ''}`}
            style={{
              background: selectedChat.isGroupChat ? '#0E9F8E' : getAvatarColor(title),
            }}
          >
            {getInitials(title)}
            {isOtherOnline && <span className="online-dot" />}
          </div>
          <div>
            <div className="chat-name">{title}</div>
            <div className={`chat-status ${statusClass}`}>{statusText}</div>
          </div>
        </div>

        <div className="icon-actions">
          {!selectedChat.isGroupChat && other && (
            <>
              <button
                type="button"
                className="icon-btn"
                onClick={() => startCall(other, 'audio', selectedChat._id)}
                title="Voice call"
                aria-label="Voice call"
              >
                <PhoneIcon size={17} />
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={() => startCall(other, 'video', selectedChat._id)}
                title="Video call"
                aria-label="Video call"
              >
                <VideoIcon size={17} />
              </button>
            </>
          )}
          <button
            type="button"
            className="icon-btn"
            onClick={() => {
              setShowSearch((s) => !s);
              setSearchResults(null);
            }}
            title="Search inside chat"
            aria-label="Search inside chat"
          >
            <SearchIcon size={17} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setPatternIdx((i) => (i + 1) % PATTERNS.length)}
            title="Switch paper pattern"
            aria-label="Switch paper pattern"
          >
            <span className="mono-label">BG</span>
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={onToggleInfo}
            title="Thread info"
            aria-label="Thread info"
          >
            <InfoIcon size={17} />
          </button>
        </div>
      </header>

      {showSearch && (
        <form className="chat-search-bar" onSubmit={handleSearch}>
          <input
            type="text"
            className="form-input"
            placeholder="Search messages in this thread…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            autoFocus
          />
          <button type="submit" className="btn-secondary">
            Find
          </button>
          {searchResults !== null && (
            <>
              <span className="mono-label">{searchResults.length} found</span>
              {searchResults.length > 0 && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => jumpToMessage(searchResults[0]._id)}
                >
                  Jump
                </button>
              )}
              <button
                type="button"
                className="icon-btn"
                onClick={() => {
                  setSearchQuery('');
                  setSearchResults(null);
                }}
              >
                <XIcon size={15} />
              </button>
            </>
          )}
        </form>
      )}

      <div
        className={`messages-area ${PATTERNS[patternIdx]}`}
        role="log"
        aria-live="polite"
      >
        {hasMore && (
          <button
            type="button"
            className="btn-secondary"
            style={{ alignSelf: 'center', marginBottom: 10 }}
            onClick={loadMoreMessages}
            disabled={loadingMore}
          >
            {loadingMore ? 'Loading earlier…' : 'Load earlier notes'}
          </button>
        )}

        {loadingMessages ? (
          <p className="mono-label" style={{ alignSelf: 'center', marginTop: 24 }}>
            Opening notebook…
          </p>
        ) : messages.length === 0 ? (
          <div className="empty-state">
            <p style={{ fontSize: 13 }}>Blank page. Drop the first note below.</p>
          </div>
        ) : (
          messages.map((msg, idx) => {
            const prevMsg = idx > 0 ? messages[idx - 1] : null;
            const currentSenderId = String(msg.sender?._id || msg.sender);
            const prevSenderId = prevMsg
              ? String(prevMsg.sender?._id || prevMsg.sender)
              : null;

            const currentDateLabel = formatDateLabel(msg.createdAt);
            const prevDateLabel = prevMsg ? formatDateLabel(prevMsg.createdAt) : null;
            const showDateDivider = currentDateLabel !== prevDateLabel;
            const isFirstInGroup = showDateDivider || currentSenderId !== prevSenderId;

            return (
              <div key={msg._id} style={{ display: 'flex', flexDirection: 'column' }}>
                {showDateDivider && (
                  <div className="date-divider">{currentDateLabel}</div>
                )}

                <MessageBubble
                  msg={msg}
                  isMine={currentSenderId === String(user?._id)}
                  isFirstInGroup={isFirstInGroup}
                  isGroupChat={selectedChat.isGroupChat}
                  isHighlighted={
                    matchedIds.has(String(msg._id)) ||
                    highlightedId === String(msg._id)
                  }
                  currentUserId={user?._id}
                  currentUserRole={user?.role}
                  onReply={setReplyingTo}
                  onReact={reactToMessage}
                  onStar={async (id) => {
                    const res = await toggleStarMessage(id);
                    onToast?.(res.starred ? 'Starred' : 'Unstarred');
                  }}
                  onCopy={handleCopy}
                  onEdit={editMessage}
                  onDelete={async (id, mode) => {
                    await deleteMessage(id, mode);
                    onToast?.('Message removed');
                  }}
                  onForward={onForwardMessage}
                  onReport={onReportMessage}
                  onRetry={retryMessage}
                  onJumpToMessage={jumpToMessage}
                  onOpenMedia={setLightboxMedia}
                />
              </div>
            );
          })
        )}

        {typingNames.length > 0 && (
          <div className="typing-scribble-row">
            <span className="scribble-typing" aria-hidden="true">
              <svg width="42" height="14" viewBox="0 0 46 14">
                <path
                  d="M2 8 Q 8 2, 14 8 T 26 8 T 38 8 T 44 6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            </span>
            <span className="mono-label">{typingNames[0]} is writing…</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      <div className="chat-input-wrapper">
        {showEmojiPicker && (
          <div className="emoji-popover">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="mono-label">EMOJIS</span>
              <button
                type="button"
                className="icon-btn"
                style={{ width: 24, height: 24 }}
                onClick={() => setShowEmojiPicker(false)}
                aria-label="Close emoji picker"
              >
                <XIcon size={14} />
              </button>
            </div>
            <div className="emoji-grid">
              {PICKER_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  className="emoji-cell"
                  onClick={() => setText((prev) => `${prev}${emoji}`)}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        )}

        {replyingTo && (
          <div className="reply-banner">
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent-signal)' }}>
                Replying to {replyingTo.sender?.name || 'Classmate'}
              </div>
              <div
                style={{
                  fontSize: 12,
                  color: 'var(--ink-secondary)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {replyingTo.content || `[${replyingTo.messageType}]`}
              </div>
            </div>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setReplyingTo(null)}
              aria-label="Cancel reply"
            >
              <XIcon size={15} />
            </button>
          </div>
        )}

        {recording ? (
          <div className="voice-recording-bar">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span className="signal-dot" />
              <span className="mono-label">{formatDuration(recSeconds)}</span>
              <div className="waveform-bars" aria-hidden="true">
                {[0, 1, 2, 3, 4, 5, 6].map((i) => (
                  <span
                    key={i}
                    className="waveform-bar"
                    style={{ animationDelay: `${i * 0.08}s` }}
                  />
                ))}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn-danger"
                onClick={() => stopVoiceRecording(false)}
              >
                <TrashIcon size={14} /> Cancel
              </button>
              <button
                type="button"
                className="send-btn"
                onClick={() => stopVoiceRecording(true)}
                aria-label="Send voice note"
              >
                <SendIcon size={16} />
              </button>
            </div>
          </div>
        ) : (
          <form className="chat-input-bar" onSubmit={handleSendText}>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setShowEmojiPicker((v) => !v)}
              title="Emoji picker"
              aria-label="Emoji picker"
            >
              <SmileIcon size={19} />
            </button>

            <input
              ref={fileInputRef}
              type="file"
              hidden
              onChange={handleFileChange}
            />
            <button
              type="button"
              className="icon-btn"
              onClick={() => fileInputRef.current?.click()}
              title="Attach image, video, or document"
              aria-label="Attach file"
            >
              <PaperclipIcon size={18} />
            </button>

            <input
              type="text"
              className="form-input"
              placeholder="Write a note…"
              value={text}
              onChange={handleInputChange}
            />

            {text.trim() ? (
              <button
                type="submit"
                className="send-btn"
                disabled={sending}
                aria-label="Send message"
              >
                <SendIcon size={17} />
              </button>
            ) : (
              <button
                type="button"
                className="send-btn"
                onClick={startVoiceRecording}
                title="Record voice note"
                aria-label="Record voice note"
              >
                <MicIcon size={17} />
              </button>
            )}
          </form>
        )}
      </div>
      {lightboxMedia && (
        <div
          className="modal-backdrop"
          style={{ zIndex: 95, background: 'rgba(10, 12, 16, 0.92)' }}
          onClick={() => setLightboxMedia(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Photo viewer"
        >
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 12,
              maxWidth: '92vw',
              maxHeight: '90vh',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                width: '100%',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 16,
                color: '#F3EFE6',
              }}
            >
              <span className="mono-label" style={{ color: '#F3EFE6' }}>
                {lightboxMedia.name}
              </span>
              <div style={{ display: 'flex', gap: 8 }}>
                <a
                  href={lightboxMedia.url}
                  download={lightboxMedia.name}
                  className="btn-secondary"
                  style={{ textDecoration: 'none' }}
                >
                  Download
                </a>
                <button
                  type="button"
                  className="icon-btn"
                  style={{ color: '#F3EFE6' }}
                  onClick={() => setLightboxMedia(null)}
                  aria-label="Close photo"
                >
                  <XIcon size={18} />
                </button>
              </div>
            </div>
            <img
              src={lightboxMedia.url}
              alt={lightboxMedia.name}
              style={{
                maxWidth: '90vw',
                maxHeight: '80vh',
                borderRadius: 10,
                objectFit: 'contain',
              }}
            />
          </div>
        </div>
      )}
    </section>
  );
}
