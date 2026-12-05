# Relay — Full-Stack Real-Time Chat & Calling Platform (MERN)

Relay is a full-stack real-time messaging, group collaboration, media sharing, and WebRTC audio/video calling application built with the MERN stack (MongoDB/Mongoose, Express.js, React.js + Vite, Node.js, Socket.IO).

## Architecture Overview

- **Backend (`backend/` + `server.ts`)**:
  - `backend/config/`: Environment loader, dual-mode database connector (MongoDB Atlas via Mongoose when `MONGODB_URI` is set, with automatic persistent `node:sqlite` fallback in local preview), Cloudinary SDK config.
  - `backend/models/`: Mongoose schemas & indexes for `User`, `Chat`, `Message`, `Call`, `Notification`, and `Report`.
  - `backend/controllers/` & `backend/routes/`: REST APIs for Auth, Users, Chats/Groups, Messages, Calls, Notifications, and Media uploads.
  - `backend/sockets/`: Authenticated Socket.IO server (`socketHandler.ts`) managing real-time delivery, read receipts, typing indicators, presence, and WebRTC signaling.
  - `backend/validators/` & `backend/middleware/`: Zod request validation, JWT Bearer authentication, CSRF header verification, Helmet security headers, and rate limiters.
- **Frontend (`src/`)**:
  - `src/store/`: Zustand stores (`useAuthStore.ts`, `useChatStore.ts`) with in-memory JWT Bearer tokens and HttpOnly refresh cookie rotation.
  - `src/context/RealtimeContext.tsx`: Socket.IO event listeners and WebRTC `RTCPeerConnection` mesh manager (STUN + optional TURN).
  - `src/components/`: Modular UI for `Sidebar`, `ChatWindow`, `MessageBubble`, `MessageComposer` (with voice recorder & upload progress), `RightInfoPanel`, `CallOverlay`, and modals.

## Quick Start

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Configure environment variables**:
   Copy `.env.example` to `.env` and fill in your credentials (`MONGODB_URI`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `CLOUDINARY_*`, `SMTP_*`, `GOOGLE_CLIENT_ID`, `VITE_TURN_*`).
   > Note: When `MONGODB_URI`, `CLOUDINARY_*`, or `SMTP_*` are left empty during local development, Relay automatically uses persistent local SQLite (`data/relay.sqlite`), safe local `/uploads`, and in-app email preview links so every feature works immediately.
3. **Run in development**:
   ```bash
   npm run dev
   ```
   Server runs on `http://localhost:3000`.
4. **Build and run in production**:
   ```bash
   npm run build
   npm start
   ```

## Testing Real-Time Features Locally

1. Open `http://localhost:3000` in your main browser and register Account A.
2. Open an incognito/private browser window at `http://localhost:3000` and register Account B.
3. Switch to the **People** tab in either window, click the other user, and test instant messaging, typing indicators, read receipts, emoji reactions, file/voice sharing, group creation, and WebRTC audio/video calling.

## Key API Endpoints

- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/google`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `GET /api/auth/me`
- `POST /api/auth/verify-email`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`
- `GET /api/users/search`, `GET /api/users/contacts`, `POST /api/users/contacts/:userId`, `PATCH /api/users/profile`, `PATCH /api/users/settings`, `POST /api/users/block/:userId`, `POST /api/users/report`
- `GET /api/chats`, `POST /api/chats/direct`, `POST /api/chats/group`, `PATCH /api/chats/:chatId/group`, `POST /api/chats/:chatId/members`, `DELETE /api/chats/:chatId/members/:userId`, `PATCH /api/chats/:chatId/role`, `POST /api/chats/:chatId/archive`, `POST /api/chats/:chatId/mute`, `POST /api/chats/:chatId/clear`, `DELETE /api/chats/:chatId`
- `GET /api/messages/chat/:chatId`, `GET /api/messages/chat/:chatId/extras`, `GET /api/messages/starred`, `GET /api/messages/search`, `POST /api/messages`, `PATCH /api/messages/:messageId`, `DELETE /api/messages/:messageId`, `POST /api/messages/:messageId/react`, `POST /api/messages/:messageId/pin`, `POST /api/messages/:messageId/star`, `POST /api/messages/:messageId/forward`, `POST /api/messages/chat/:chatId/read`
- `GET /api/calls`, `GET /api/calls/ice-config`
- `GET /api/notifications`, `POST /api/notifications/read-all`, `POST /api/notifications/:id/read`
- `POST /api/media/upload`

## Deployment Guide

- **Database**: Create a cluster on [MongoDB Atlas](https://www.mongodb.com/atlas) and set `MONGODB_URI`.
- **Media Storage**: Configure `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`.
- **Backend / Full-Stack Host (Render / Railway)**: Deploy with `npm install && npm run build` and start command `npm start` on port `3000` (or platform `PORT`), setting `NODE_ENV=production` and `APP_URL`.
- **Frontend-only CDN (Vercel, optional)**: Set `VITE_*` variables and proxy `/api` & `/socket.io` to your Render/Railway backend URL.
