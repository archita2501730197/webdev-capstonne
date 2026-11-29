# ChatBuddy

A WhatsApp-style real-time chat web application built on the MERN stack with Socket.IO and WebRTC.

**Live Deployment:** https://webdev-capstonne-3gaj-chi.vercel.app/

## Architecture

```mermaid
flowchart LR
  Client["React + Vite Client"] -->|REST + httpOnly Cookie| API["Express API (MVC)"]
  Client <-->|JWT Handshake + Events| Socket["Socket.IO Server"]
  Client <-->|Peer Audio/Video| WebRTC["WebRTC Media"]
  API --> DB["MongoDB (Mongoose)"]
  Socket --> DB
```

## Stack

- **Backend:** Node.js, Express, Mongoose, MongoDB, dotenv, bcrypt, jsonwebtoken, Socket.IO, multer, helmet, cors, express-rate-limit, cookie-parser, compression, morgan
- **Frontend:** React (Vite), react-router-dom, Fetch API wrapper, Context API + `useReducer`, socket.io-client, custom CSS variables and 2px-stroke SVG icons

## Setup

### Local Development
1. **Backend**
   ```bash
   cd backend
   cp .env.example .env
   npm install
   npm run seed
   npm run dev
   ```
2. **Frontend**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
3. Open `http://localhost:5173`.

### Docker Compose
```bash
docker compose up --build
```

### Tests
```bash
cd backend
npm test
```

## API Reference

| Group | Method & Path | Description |
|---|---|---|
| Auth | `POST /api/auth/register` | Register user (`bcrypt` + `httpOnly` refresh cookie) |
| Auth | `POST /api/auth/login` | Login by email or username |
| Auth | `POST /api/auth/refresh` | Rotate refresh token and issue new access token |
| Auth | `POST /api/auth/logout` | Revoke current refresh token |
| Auth | `POST /api/auth/logout-all` | Revoke all refresh tokens for user |
| Users | `GET /api/users?search=` | Search classmates by name, username, or email |
| Users | `PUT /api/users/profile` | Update name, about text, and privacy settings |
| Users | `PUT /api/users/password` | Change password |
| Users | `POST /api/users/avatar` | Upload profile avatar |
| Users | `POST /api/users/reports` | Report a user or message |
| Chats | `GET /api/chats` | List chats with MongoDB aggregation unread counts |
| Chats | `POST /api/chats` | Access or create 1-on-1 chat |
| Chats | `POST /api/chats/group` | Create group chat |
| Chats | `PUT /api/chats/group/*` | Rename, add/remove members, toggle group admin |
| Chats | `PATCH /api/chats/:chatId/{pin,archive,mute}` | Pin (max 3), archive, or mute chat |
| Messages | `GET /api/messages/:chatId?cursor=&limit=` | Cursor-paginated message history |
| Messages | `POST /api/messages` | Send text, media, voice note, or link-preview message |
| Messages | `POST /api/messages/upload` | Upload image, video, audio, or document |
| Messages | `PATCH /api/messages/:messageId/edit` | Edit message within 15 minutes |
| Messages | `DELETE /api/messages/:messageId?mode=` | Delete for me or for everyone |
| Messages | `PATCH /api/messages/:messageId/{star,react}` | Star or react with emoji |
| Messages | `GET /api/messages/:chatId/search?q=` | Search inside chat using MongoDB text index |
| Admin | `GET /api/admin/stats` | User/message stats and 7-day aggregation |
| Admin | `PATCH /api/admin/users/:id/{role,ban}` | Promote/demote or ban/unban user |
| Admin | `GET /api/admin/reports` | Moderation queue |

## Socket.IO Events

| Event | Direction | Purpose |
|---|---|---|
| `online-users` | Server -> Client | Broadcast active user IDs |
| `join-chat` / `leave-chat` | Client -> Server | Join/leave verified chat room |
| `typing` / `stop-typing` | Bidirectional | Live typing indicator |
| `new-message` / `message-received` | Bidirectional | Real-time message delivery |
| `message-delivered` / `messages-seen` | Server -> Client | Delivery and read receipt ticks |
| `message-updated` | Bidirectional | Real-time edits, reactions, deletions |
| `call-user`, `answer-call`, `ice-candidate`, `reject-call`, `end-call` | Bidirectional | WebRTC voice/video call signaling |

## Deployment Notes
- **Backend (Render / Railway):** Set `MONGO_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `CLIENT_URL`, and `NODE_ENV=production`.
- **Frontend (Vercel):** Set `VITE_API_URL` and `VITE_SOCKET_URL` to your deployed backend URL; build command `npm run build`, output directory `dist`.
