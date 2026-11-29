const AVATAR_COLORS = [
  '#C2410C',
  '#0F766E',
  '#B45309',
  '#1D4ED8',
  '#9D174D',
  '#4338CA',
  '#15803D',
];

export const getAvatarColor = (name = '') => {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
};

export const getInitials = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('') || '?';

export const getOtherUser = (chat, currentUserId) => {
  if (!chat || chat.isGroupChat || !Array.isArray(chat.users)) return null;
  return chat.users.find((u) => String(u._id) !== String(currentUserId)) || null;
};

export const getChatTitle = (chat, currentUserId) => {
  if (!chat) return '';
  if (chat.isGroupChat) return chat.chatName || 'Group Thread';
  const other = getOtherUser(chat, currentUserId);
  return other ? other.name : 'Direct Note';
};

export const formatTime = (dateStr) => {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const formatDateLabel = (dateStr) => {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

export const formatLastSeen = (user) => {
  if (!user) return 'Offline';
  if (user.privacy?.showLastSeen === false) return 'Last seen hidden';
  if (!user.lastSeen) return 'Offline';
  const date = new Date(user.lastSeen);
  const today = new Date();
  const time = formatTime(user.lastSeen);
  if (date.toDateString() === today.toDateString()) {
    return `last seen today at ${time}`;
  }
  return `last seen ${date.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
  })} at ${time}`;
};

export const formatDuration = (sec = 0) => {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
};
