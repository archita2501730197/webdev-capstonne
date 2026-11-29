# ChatBuddy — Phase 0: Architecture & Design Token Specification

## 1. Folder Trees

### Backend (`backend/`)
```
backend/
├── config/
│   ├── db.js                # MongoDB connection with retry & graceful shutdown
│   └── cloudinary.js        # Optional Cloudinary config (falls back to local /uploads)
├── models/
│   ├── User.js              # User schema, bcrypt hook, privacy settings, hashed refreshTokens[]
│   ├── Chat.js              # 1-on-1 & group chats, admins[], pinnedBy[], archivedBy[], mutedBy[]
│   ├── Message.js           # Text/media/audio/linkPreview, replyTo, reactions, deletedFor[], starredBy[]
│   └── Report.js            # User/message moderation reports for Admin queue
├── middleware/
│   ├── authMiddleware.js    # JWT access verification (protect) + RBAC (authorizeRoles)
│   ├── errorMiddleware.js   # Custom AppError, notFound, centralized errorHandler (400..500)
│   ├── rateLimiter.js       # Auth & message rate limiters (429)
│   ├── sanitize.js          # NoSQL injection ($/.) & XSS input sanitizer + CSRF origin check
│   └── uploadMiddleware.js  # Multer MIME whitelist + file size caps
├── controllers/
│   ├── authController.js    # Register, login, rotating httpOnly refresh, logout, logout-all, me
│   ├── userController.js    # Search by username/email, profile update, password change, privacy
│   ├── chatController.js    # 1-on-1, groups, multi-admin, pin/archive/mute, aggregation chat list
│   ├── messageController.js # Cursor pagination, send, edit (15m), delete-for-me/all, forward, star, react, text search, SSRF-safe link preview
│   └── adminController.js   # Stats + messages/day aggregation, user search/ban/promote/delete, reports
├── routes/
│   ├── authRoutes.js
│   ├── userRoutes.js
│   ├── chatRoutes.js
│   ├── messageRoutes.js
│   └── adminRoutes.js
├── sockets/
│   └── socketHandler.js     # JWT handshake, chat membership checks, presence, multi-device, typing, delivered/seen ticks, reactions, WebRTC signaling
├── utils/
│   ├── generateTokens.js    # Access (15m) & Refresh (7d) JWT + sha256 token hash helper
│   ├── linkPreview.js       # SSRF-protected metadata fetcher (blocks private/loopback IPs)
│   └── logger.js            # Structured JSON/dev logger
├── tests/
│   └── api.test.js          # Jest + Supertest suite (auth, refresh rotation, RBAC, messages)
├── Dockerfile
├── seed.js
└── server.js
```

### Frontend (`frontend/`)
```
frontend/
├── src/
│   ├── styles/
│   │   ├── tokens.css       # "Pocket notebook meets late-night radio" CSS variables (light + dark)
│   │   └── global.css       # Typography, layout, asymmetrical bubbles, clip-path tails, 60fps animations
│   ├── components/
│   │   ├── Icons.jsx        # Custom 2px-stroke SVG icon set (rounded joins, no emoji icons)
│   │   ├── ProtectedRoute.jsx
│   │   ├── Sidebar.jsx      # Chat list, All/Unread/Groups/Archived tabs, swipe/context actions, Ctrl+K
│   │   ├── ChatWindow.jsx   # Conversation, cursor scroll, date/unread dividers, scribble typing, voice recorder, emoji picker
│   │   ├── MessageBubble.jsx# Asymmetrical ink/paper bubbles, clip-path tails, quote-reply, reactions, audio waveform, link preview
│   │   ├── InfoDrawer.jsx   # 3rd-pane slide-in contact/group info, seen-by list, group admin controls
│   │   ├── CallOverlay.jsx  # WebRTC voice/video call modal with mute, camera toggle, ring, timer
│   │   ├── QuickSwitcher.jsx# Ctrl/Cmd+K keyboard-first switcher
│   │   ├── Modals.jsx       # NewChatModal, GroupModal, StarredModal, ProfileSettingsModal, ReportModal
│   │   └── AuthPreview.jsx  # Live animated chat preview for asymmetric Login/Register screens
│   ├── context/
│   │   ├── AuthContext.jsx  # useReducer auth state, silent refresh, theme toggle
│   │   └── ChatContext.jsx  # useReducer chat/message/presence/offline-queue/WebRTC state
│   ├── pages/
│   │   ├── LoginPage.jsx
│   │   ├── RegisterPage.jsx
│   │   ├── ChatPage.jsx
│   │   └── AdminPage.jsx
│   └── services/
│       └── api.js           # Fetch API wrapper (credentials: 'include', silent 401 refresh)
└── Dockerfile
```

## 2. Data Models & Indexes
- **User:** `name`, `username` (unique index), `email` (unique index), `password` (bcrypt), `role` (`user`|`admin`), `isBanned`, `avatar`, `about`, `isOnline`, `lastSeen`, `privacy` (`showLastSeen`, `showReadReceipts`, `groupAddPermission`), `refreshTokens` (array of `{ tokenHash, expiresAt }`, `select: false`).
- **Chat:** `chatName`, `description`, `icon`, `isGroupChat`, `users[]`, `admins[]`, `groupAdmin`, `latestMessage`, `pinnedBy[]`, `archivedBy[]`, `mutedBy[]`. Index: `{ users: 1, updatedAt: -1 }`.
- **Message:** `sender`, `chat`, `messageType` (`text`|`image`|`video`|`document`|`audio`), `content`, `mediaUrl`, `mediaName`, `mediaMime`, `mediaDuration`, `linkPreview` (`url`, `title`, `description`, `image`), `replyTo`, `forwardedFrom`, `isEdited`, `editedAt`, `isDeleted`, `deletedFor[]`, `deliveredTo[]`, `readBy[]`, `starredBy[]`, `reactions[]`. Indexes: `{ chat: 1, createdAt: -1 }` (compound), `{ content: 'text' }` (text).
- **Report:** `reporter`, `reportedUser`, `reportedMessage`, `reason`, `status` (`open`|`resolved`|`dismissed`).

## 3. Design Token Sheet ("Pocket notebook meets late-night radio")
| Token | Light Mode (Warm Paper) | Dark Mode (Deep Ink) |
|---|---|---|
| `--bg-canvas` | `#F4EFE6` | `#14161A` |
| `--bg-surface` | `#FAF7F2` | `#1B1E24` |
| `--bg-elevated` | `#FFFFFF` | `#232730` |
| `--ink-primary` | `#18181B` | `#F3EFE6` |
| `--ink-secondary` | `#5E5A52` | `#9CA3AF` |
| `--border-hairline` | `#E3DDD1` | `#2C313C` |
| `--accent-signal` | `#FF5A1F` | `#FF5A1F` |
| `--seen-teal` | `#0E9F8E` | `#2DD4BF` |
| `--font-display` | `'Bricolage Grotesque', serif` | `'Bricolage Grotesque', serif` |
| `--font-sans` | `'DM Sans', sans-serif` | `'DM Sans', sans-serif` |
| `--font-mono` | `'JetBrains Mono', monospace` | `'JetBrains Mono', monospace` |
