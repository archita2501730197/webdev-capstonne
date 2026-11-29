import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { apiFetch } from '../services/api';
import {
  PlusIcon,
  UsersIcon,
  StarIcon,
  ShieldIcon,
  LogOutIcon,
  SunIcon,
  MoonIcon,
  SearchIcon,
  PinIcon,
  BellOffIcon,
  CheckIcon,
  DoubleCheckIcon,
} from './Icons';
import {
  getAvatarColor,
  getInitials,
  getOtherUser,
  getChatTitle,
  formatTime,
} from '../utils/chatHelpers';

export default function Sidebar({
  onOpenNewChat,
  onOpenNewGroup,
  onOpenStarred,
  onOpenProfile,
  onOpenQuickSwitcher,
  searchInputRef,
  hiddenMobile,
}) {
  const { user, logout, theme, toggleTheme } = useAuth();
  const {
    chats,
    selectedChat,
    selectChat,
    loadChats,
    onlineUsers,
    typingMap,
    loadingChats,
  } = useChat();
  const [filterText, setFilterText] = useState('');
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'unread' | 'groups' | 'archived'
  const navigate = useNavigate();

  const filteredChats = chats.filter((chat) => {
    const matchesText = getChatTitle(chat, user?._id)
      .toLowerCase()
      .includes(filterText.trim().toLowerCase());
    if (!matchesText) return false;

    if (activeTab === 'archived') return Boolean(chat.isArchived);
    if (chat.isArchived) return false;
    if (activeTab === 'unread') return (chat.unreadCount || 0) > 0;
    if (activeTab === 'groups') return Boolean(chat.isGroupChat);
    return true;
  });

  const handleQuickAction = async (e, chatId, action) => {
    e.stopPropagation();
    await apiFetch(`/api/chats/${chatId}/${action}`, { method: 'PATCH' });
    loadChats();
  };

  return (
    <aside className={`sidebar ${hiddenMobile ? 'hidden-mobile' : ''}`}>
      <div className="sidebar-header">
        <div
          className="user-pill clickable"
          onClick={onOpenProfile}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onOpenProfile?.();
          }}
          title="Profile & privacy settings"
        >
          <div
            className="avatar online-ring"
            style={{ background: getAvatarColor(user?.name) }}
          >
            {user?.avatar ? (
              <img
                src={user.avatar}
                alt={user.name}
                style={{ width: '100%', height: '100%', borderRadius: 'inherit', objectFit: 'cover' }}
              />
            ) : (
              getInitials(user?.name)
            )}
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="chat-name">{user?.name}</div>
            <div className="mono-label">@{user?.username}</div>
          </div>
        </div>

        <div className="icon-actions">
          <button
            type="button"
            className="icon-btn"
            onClick={onOpenNewChat}
            title="New chat"
            aria-label="New chat"
          >
            <PlusIcon size={17} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={onOpenNewGroup}
            title="New group"
            aria-label="New group"
          >
            <UsersIcon size={17} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={onOpenStarred}
            title="Starred messages"
            aria-label="Starred messages"
          >
            <StarIcon size={17} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={toggleTheme}
            title="Toggle theme"
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <SunIcon size={17} /> : <MoonIcon size={17} />}
          </button>
          {user?.role === 'admin' && (
            <button
              type="button"
              className="icon-btn accent"
              onClick={() => navigate('/admin')}
              title="Admin panel"
              aria-label="Admin panel"
            >
              <ShieldIcon size={17} />
            </button>
          )}
          <button
            type="button"
            className="icon-btn"
            onClick={logout}
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOutIcon size={17} />
          </button>
        </div>
      </div>

      <div className="sidebar-search">
        <div className="search-input-wrap">
          <SearchIcon size={15} />
          <input
            ref={searchInputRef}
            type="text"
            className="form-input"
            placeholder="Filter threads…"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            aria-label="Filter conversations"
          />
          <button
            type="button"
            className="kbd-hint"
            onClick={onOpenQuickSwitcher}
            title="Quick switcher (Ctrl+K)"
          >
            ⌘K
          </button>
        </div>

        <div className="filter-tabs" role="tablist">
          {['all', 'unread', 'groups', 'archived'].map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={activeTab === tab}
              className={`filter-tab ${activeTab === tab ? 'active' : ''}`}
              onClick={() => setActiveTab(tab)}
            >
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <div className="chat-list">
        {loadingChats && chats.length === 0 ? (
          <p style={{ padding: 20 }} className="mono-label">
            Tuning in…
          </p>
        ) : filteredChats.length === 0 ? (
          <div className="empty-state" style={{ padding: 28 }}>
            <p style={{ fontSize: 13 }}>
              {activeTab === 'all'
                ? 'Quiet desk. Hit + to start a thread.'
                : `Nothing under ${activeTab}.`}
            </p>
          </div>
        ) : (
          filteredChats.map((chat) => {
            const title = getChatTitle(chat, user?._id);
            const other = getOtherUser(chat, user?._id);
            const isOnline =
              !chat.isGroupChat &&
              other &&
              onlineUsers.includes(String(other._id));
            const isActive =
              selectedChat && String(selectedChat._id) === String(chat._id);

            const chatTyping = typingMap[String(chat._id)] || {};
            const typingNames = Object.values(chatTyping);

            const latest = chat.latestMessage;
            const isLatestMine =
              latest &&
              String(latest.sender?._id || latest.sender) === String(user?._id);
            const isLatestSeen =
              isLatestMine &&
              (latest.readBy || []).some(
                (r) => String(r._id || r) !== String(user?._id)
              );

            let preview = 'Fresh page — say something';
            if (typingNames.length > 0) {
              preview = `${typingNames[0]} is scribbling…`;
            } else if (latest) {
              const bodyText = latest.isDeleted
                ? 'This message was deleted'
                : latest.messageType !== 'text' && !latest.content
                ? `[${latest.messageType}]`
                : latest.content;
              const prefix =
                chat.isGroupChat && latest.sender
                  ? `${isLatestMine ? 'You' : latest.sender.name?.split(' ')[0]}: `
                  : '';
              preview = `${prefix}${bodyText}`;
            }

            return (
              <div
                key={chat._id}
                role="button"
                tabIndex={0}
                className={`chat-item ${isActive ? 'active' : ''}`}
                onClick={() => selectChat(chat)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') selectChat(chat);
                }}
              >
                <div
                  className={`avatar ${isOnline ? 'online-ring' : ''}`}
                  style={{
                    background: chat.isGroupChat
                      ? '#0E9F8E'
                      : getAvatarColor(title),
                  }}
                >
                  {getInitials(title)}
                  {isOnline && <span className="online-dot" />}
                </div>

                <div className="chat-item-body">
                  <div className="chat-item-top">
                    <span className="chat-name">
                      {chat.isPinned && <PinIcon size={12} />}
                      {chat.isMuted && <BellOffIcon size={12} />}
                      {title}
                    </span>
                    <span className="chat-time">
                      {formatTime(latest?.createdAt || chat.updatedAt)}
                    </span>
                  </div>
                  <div className="chat-item-bottom">
                    <span
                      className="chat-preview"
                      style={
                        typingNames.length > 0
                          ? { color: 'var(--accent-signal)' }
                          : undefined
                      }
                    >
                      {typingNames.length === 0 && isLatestMine && !latest?.isDeleted && (
                        <span className={`ticks-icon ${isLatestSeen ? 'seen' : ''}`}>
                          {isLatestSeen ? (
                            <DoubleCheckIcon size={13} />
                          ) : (
                            <CheckIcon size={12} />
                          )}
                        </span>
                      )}
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {preview}
                      </span>
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 24, height: 24 }}
                        onClick={(e) => handleQuickAction(e, chat._id, 'pin')}
                        title={chat.isPinned ? 'Unpin' : 'Pin'}
                        aria-label={chat.isPinned ? 'Unpin chat' : 'Pin chat'}
                      >
                        <PinIcon size={12} />
                      </button>
                      {chat.unreadCount > 0 && (
                        <span className="unread-badge">{chat.unreadCount}</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
