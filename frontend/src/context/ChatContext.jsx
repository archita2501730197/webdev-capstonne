import {
  createContext,
  useContext,
  useReducer,
  useEffect,
  useCallback,
  useRef,
} from 'react';
import { io } from 'socket.io-client';
import { apiFetch, getAccessToken } from '../services/api';
import { useAuth } from './AuthContext';

const ChatContext = createContext(null);

const initialState = {
  chats: [],
  selectedChat: null,
  messages: [],
  nextCursor: null,
  hasMore: false,
  loadingChats: false,
  loadingMessages: false,
  loadingMore: false,
  onlineUsers: [],
  typingMap: {}, // { [chatId]: { [userId]: userName } }
  callState: null, // { status: 'calling'|'incoming'|'connected', callType: 'audio'|'video', peer, chatId, offer, muted, cameraOff }
};

function chatReducer(state, action) {
  switch (action.type) {
    case 'SET_CHATS':
      return { ...state, chats: action.payload, loadingChats: false };
    case 'SET_LOADING_CHATS':
      return { ...state, loadingChats: action.payload };
    case 'SET_SELECTED_CHAT':
      return { ...state, selectedChat: action.payload };
    case 'SET_MESSAGES':
      return {
        ...state,
        messages: action.payload.messages,
        nextCursor: action.payload.nextCursor,
        hasMore: action.payload.hasMore,
        loadingMessages: false,
      };
    case 'PREPEND_MESSAGES':
      return {
        ...state,
        messages: [...action.payload.messages, ...state.messages],
        nextCursor: action.payload.nextCursor,
        hasMore: action.payload.hasMore,
        loadingMore: false,
      };
    case 'SET_LOADING_MESSAGES':
      return { ...state, loadingMessages: action.payload };
    case 'SET_LOADING_MORE':
      return { ...state, loadingMore: action.payload };
    case 'ADD_MESSAGE':
      return {
        ...state,
        messages: state.messages.some((m) => m._id === action.payload._id)
          ? state.messages
          : [...state.messages, action.payload],
      };
    case 'REPLACE_MESSAGE':
      return {
        ...state,
        messages: state.messages.map((m) =>
          m._id === action.payload.tempId || m._id === action.payload.message._id
            ? action.payload.message
            : m
        ),
      };
    case 'REMOVE_MESSAGE':
      return {
        ...state,
        messages: state.messages.filter((m) => m._id !== action.payload),
      };
    case 'SET_ONLINE_USERS':
      return { ...state, onlineUsers: action.payload };
    case 'SET_TYPING': {
      const { chatId, userId, userName } = action.payload;
      return {
        ...state,
        typingMap: {
          ...state.typingMap,
          [chatId]: { ...(state.typingMap[chatId] || {}), [userId]: userName },
        },
      };
    }
    case 'CLEAR_TYPING': {
      const { chatId, userId } = action.payload;
      const chatTyping = { ...(state.typingMap[chatId] || {}) };
      delete chatTyping[userId];
      return {
        ...state,
        typingMap: { ...state.typingMap, [chatId]: chatTyping },
      };
    }
    case 'SET_CALL_STATE':
      return { ...state, callState: action.payload };
    case 'PATCH_CALL_STATE':
      return state.callState
        ? { ...state, callState: { ...state.callState, ...action.payload } }
        : state;
    case 'RESET':
      return initialState;
    default:
      return state;
  }
}

export const ChatProvider = ({ children }) => {
  const { user } = useAuth();
  const [state, dispatch] = useReducer(chatReducer, initialState);

  const socketRef = useRef(null);
  const selectedChatRef = useRef(null);
  const chatsRef = useRef([]);
  const offlineQueueRef = useRef([]);
  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const pendingIceRef = useRef([]);

  useEffect(() => {
    selectedChatRef.current = state.selectedChat;
  }, [state.selectedChat]);

  useEffect(() => {
    chatsRef.current = state.chats;
    const totalUnread = state.chats.reduce((sum, c) => sum + (c.unreadCount || 0), 0);
    document.title = totalUnread > 0 ? `(${totalUnread}) ChatBuddy` : 'ChatBuddy';
  }, [state.chats]);

  const loadChats = useCallback(async () => {
    if (!user) return;
    dispatch({ type: 'SET_LOADING_CHATS', payload: true });
    try {
      const data = await apiFetch('/api/chats');
      dispatch({ type: 'SET_CHATS', payload: data.chats || [] });
    } catch {
      dispatch({ type: 'SET_LOADING_CHATS', payload: false });
    }
  }, [user]);

  const cleanupCallMedia = useCallback(() => {
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    remoteStreamRef.current = null;
    pendingIceRef.current = [];
    dispatch({ type: 'SET_CALL_STATE', payload: null });
  }, []);

  const createPeerConnection = useCallback((peerId) => {
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    });
    const remote = new MediaStream();
    remoteStreamRef.current = remote;

    pc.ontrack = (event) => {
      event.streams[0]?.getTracks().forEach((track) => remote.addTrack(track));
    };

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        if (socketRef.current?.connected) {
          socketRef.current.emit('ice-candidate', {
            toUserId: peerId,
            candidate: event.candidate,
          });
        } else {
          apiFetch('/api/calls/signal', {
            method: 'POST',
            body: JSON.stringify({
              toUserId: peerId,
              signalType: 'ice',
              payload: event.candidate,
            }),
          }).catch(() => {});
        }
      }
    };

    pcRef.current = pc;
    return pc;
  }, []);

  useEffect(() => {
    if (!user) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      dispatch({ type: 'RESET' });
      return;
    }

    loadChats();

    const token = getAccessToken();
    const socketUrl = import.meta.env.VITE_SOCKET_URL || '';
    const socket = io(socketUrl, { auth: { token } });
    socketRef.current = socket;

    socket.on('connect', async () => {
      // Flush queued offline messages
      const queued = [...offlineQueueRef.current];
      offlineQueueRef.current = [];
      for (const item of queued) {
        try {
          const data = await apiFetch('/api/messages', {
            method: 'POST',
            body: JSON.stringify(item.payload),
          });
          dispatch({
            type: 'REPLACE_MESSAGE',
            payload: { tempId: item.tempId, message: data.message },
          });
          socket.emit('new-message', data.message);
        } catch {
          // leave failed state on message for manual retry
        }
      }
    });

    socket.on('online-users', (ids) => {
      dispatch({ type: 'SET_ONLINE_USERS', payload: ids || [] });
    });

    socket.on('typing', ({ chatId, userId, userName }) => {
      if (String(userId) === String(user._id)) return;
      dispatch({ type: 'SET_TYPING', payload: { chatId, userId, userName } });
    });

    socket.on('stop-typing', ({ chatId, userId }) => {
      dispatch({ type: 'CLEAR_TYPING', payload: { chatId, userId } });
    });

    socket.on('message-received', async (incoming) => {
      const incomingChatId = String(incoming.chat._id || incoming.chat);
      const active = selectedChatRef.current;
      const isOpen = active && String(active._id) === incomingChatId;

      if (isOpen) {
        dispatch({ type: 'ADD_MESSAGE', payload: incoming });
        try {
          await apiFetch(`/api/messages/${incomingChatId}/read`, { method: 'PATCH' });
          socket.emit('messages-read', { chatId: incomingChatId });
        } catch {
          // ignore
        }
      } else if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
        new Notification(incoming.sender?.name || 'New message', {
          body: incoming.content || 'Sent an attachment',
        });
      }

      const prevChats = chatsRef.current;
      const exists = prevChats.some((c) => String(c._id) === incomingChatId);
      if (!exists) {
        loadChats();
      } else {
        const updated = prevChats.map((c) =>
          String(c._id) === incomingChatId
            ? {
                ...c,
                latestMessage: incoming,
                unreadCount: isOpen ? 0 : (c.unreadCount || 0) + 1,
                updatedAt: incoming.createdAt,
              }
            : c
        );
        dispatch({ type: 'SET_CHATS', payload: updated });
      }
    });

    socket.on('message-delivered', ({ chatId, messageId, deliveredTo }) => {
      if (selectedChatRef.current && String(selectedChatRef.current._id) === chatId) {
        dispatch({
          type: 'REPLACE_MESSAGE',
          payload: {
            tempId: messageId,
            message: {
              ...(state.messages.find((m) => m._id === messageId) || {}),
              _id: messageId,
              deliveredTo,
            },
          },
        });
      }
    });

    socket.on('message-updated', ({ chatId, message }) => {
      if (selectedChatRef.current && String(selectedChatRef.current._id) === String(chatId)) {
        dispatch({
          type: 'REPLACE_MESSAGE',
          payload: { tempId: message._id, message },
        });
      }
    });

    socket.on('messages-seen', ({ chatId, readerId }) => {
      if (selectedChatRef.current && String(selectedChatRef.current._id) === String(chatId)) {
        const updated = (state.messages || []).map((msg) => {
          const readBy = msg.readBy || [];
          if (readBy.some((r) => String(r._id || r) === String(readerId))) return msg;
          return { ...msg, readBy: [...readBy, readerId] };
        });
        dispatch({
          type: 'SET_MESSAGES',
          payload: {
            messages: updated,
            nextCursor: state.nextCursor,
            hasMore: state.hasMore,
          },
        });
      }
    });

    // WebRTC signaling listeners
    socket.on('incoming-call', ({ fromUser, offer, callType, chatId }) => {
      dispatch({
        type: 'SET_CALL_STATE',
        payload: {
          status: 'incoming',
          callType,
          peer: fromUser,
          chatId,
          offer,
          muted: false,
          cameraOff: callType !== 'video',
        },
      });
    });

    socket.on('call-answered', async ({ answer }) => {
      if (pcRef.current) {
        await pcRef.current.setRemoteDescription(new RTCSessionDescription(answer));
        for (const c of pendingIceRef.current) {
          await pcRef.current.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
        }
        pendingIceRef.current = [];
        dispatch({
          type: 'PATCH_CALL_STATE',
          payload: { status: 'connected', connectedAt: Date.now() },
        });
      }
    });

    socket.on('ice-candidate', async ({ candidate }) => {
      if (!candidate) return;
      if (pcRef.current && pcRef.current.remoteDescription) {
        try {
          await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate));
        } catch {
          // ignore stale candidate
        }
      } else {
        pendingIceRef.current.push(candidate);
      }
    });

    socket.on('call-rejected', cleanupCallMedia);
    socket.on('call-ended', cleanupCallMedia);

    // Fallback HTTP call signaling poll for serverless deployments (e.g. Vercel)
    const callPollTimer = setInterval(async () => {
      if (socketRef.current?.connected) return;
      try {
        const data = await apiFetch('/api/calls/poll');
        for (const sig of data.signals || []) {
          if (sig.signalType === 'offer') {
            dispatch({
              type: 'SET_CALL_STATE',
              payload: {
                status: 'incoming',
                callType: sig.callType,
                peer: sig.fromUser,
                chatId: sig.chatId,
                offer: sig.payload,
                muted: false,
                cameraOff: sig.callType !== 'video',
              },
            });
          } else if (sig.signalType === 'answer' && pcRef.current) {
            await pcRef.current.setRemoteDescription(
              new RTCSessionDescription(sig.payload)
            );
            for (const c of pendingIceRef.current) {
              await pcRef.current.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
            }
            pendingIceRef.current = [];
            dispatch({
              type: 'PATCH_CALL_STATE',
              payload: { status: 'connected', connectedAt: Date.now() },
            });
          } else if (sig.signalType === 'ice' && sig.payload) {
            if (pcRef.current && pcRef.current.remoteDescription) {
              await pcRef.current
                .addIceCandidate(new RTCIceCandidate(sig.payload))
                .catch(() => {});
            } else {
              pendingIceRef.current.push(sig.payload);
            }
          } else if (sig.signalType === 'reject' || sig.signalType === 'end') {
            cleanupCallMedia();
          }
        }
      } catch {
        // ignore transient poll errors
      }
    }, 1500);

    return () => {
      clearInterval(callPollTimer);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [user, loadChats, cleanupCallMedia]);

  const selectChat = useCallback(async (chat) => {
    if (!chat) {
      dispatch({ type: 'SET_SELECTED_CHAT', payload: null });
      dispatch({
        type: 'SET_MESSAGES',
        payload: { messages: [], nextCursor: null, hasMore: false },
      });
      return;
    }

    dispatch({ type: 'SET_SELECTED_CHAT', payload: chat });
    dispatch({ type: 'SET_LOADING_MESSAGES', payload: true });

    if (socketRef.current) {
      socketRef.current.emit('join-chat', chat._id);
    }

    try {
      const data = await apiFetch(`/api/messages/${chat._id}?limit=40`);
      dispatch({
        type: 'SET_MESSAGES',
        payload: {
          messages: data.messages || [],
          nextCursor: data.nextCursor,
          hasMore: data.hasMore,
        },
      });

      await apiFetch(`/api/messages/${chat._id}/read`, { method: 'PATCH' });
      socketRef.current?.emit('messages-read', { chatId: chat._id });

      dispatch({
        type: 'SET_CHATS',
        payload: chatsRef.current.map((c) =>
          String(c._id) === String(chat._id) ? { ...c, unreadCount: 0 } : c
        ),
      });
    } catch {
      dispatch({ type: 'SET_LOADING_MESSAGES', payload: false });
    }
  }, []);

  const loadMoreMessages = useCallback(async () => {
    if (!state.selectedChat || !state.hasMore || !state.nextCursor || state.loadingMore) {
      return;
    }
    dispatch({ type: 'SET_LOADING_MORE', payload: true });
    try {
      const data = await apiFetch(
        `/api/messages/${state.selectedChat._id}?cursor=${state.nextCursor}&limit=40`
      );
      dispatch({
        type: 'PREPEND_MESSAGES',
        payload: {
          messages: data.messages || [],
          nextCursor: data.nextCursor,
          hasMore: data.hasMore,
        },
      });
    } catch {
      dispatch({ type: 'SET_LOADING_MORE', payload: false });
    }
  }, [state.selectedChat, state.hasMore, state.nextCursor, state.loadingMore]);

  const sendMessage = useCallback(
    async (payload) => {
      if (!state.selectedChat) return null;
      const body =
        typeof payload === 'string'
          ? { chatId: state.selectedChat._id, content: payload, messageType: 'text' }
          : { chatId: state.selectedChat._id, ...payload };

      const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const optimistic = {
        _id: tempId,
        sender: user,
        chat: state.selectedChat,
        ...body,
        readBy: [user._id],
        deliveredTo: [],
        reactions: [],
        starredBy: [],
        createdAt: new Date().toISOString(),
        _optimistic: true,
        _failed: false,
      };

      dispatch({ type: 'ADD_MESSAGE', payload: optimistic });

      if (!navigator.onLine) {
        offlineQueueRef.current.push({ tempId, payload: body });
        return optimistic;
      }

      try {
        const data = await apiFetch('/api/messages', {
          method: 'POST',
          body: JSON.stringify(body),
        });
        dispatch({
          type: 'REPLACE_MESSAGE',
          payload: { tempId, message: data.message },
        });
        dispatch({
          type: 'SET_CHATS',
          payload: chatsRef.current.map((c) =>
            String(c._id) === String(state.selectedChat._id)
              ? { ...c, latestMessage: data.message, unreadCount: 0 }
              : c
          ),
        });
        socketRef.current?.emit('stop-typing', { chatId: state.selectedChat._id });
        socketRef.current?.emit('new-message', data.message);
        return data.message;
      } catch {
        dispatch({
          type: 'REPLACE_MESSAGE',
          payload: { tempId, message: { ...optimistic, _failed: true } },
        });
        return null;
      }
    },
    [state.selectedChat, user]
  );

  const retryMessage = useCallback(
    async (failedMsg) => {
      dispatch({ type: 'REMOVE_MESSAGE', payload: failedMsg._id });
      return sendMessage({
        content: failedMsg.content,
        messageType: failedMsg.messageType,
        mediaUrl: failedMsg.mediaUrl,
        mediaName: failedMsg.mediaName,
        mediaMime: failedMsg.mediaMime,
        mediaDuration: failedMsg.mediaDuration,
        replyTo: failedMsg.replyTo?._id || failedMsg.replyTo,
      });
    },
    [sendMessage]
  );

  const editMessage = useCallback(async (messageId, content) => {
    const data = await apiFetch(`/api/messages/${messageId}/edit`, {
      method: 'PATCH',
      body: JSON.stringify({ content }),
    });
    dispatch({
      type: 'REPLACE_MESSAGE',
      payload: { tempId: messageId, message: data.message },
    });
    if (selectedChatRef.current) {
      socketRef.current?.emit('message-updated', {
        chatId: selectedChatRef.current._id,
        message: data.message,
      });
    }
    return data.message;
  }, []);

  const deleteMessage = useCallback(async (messageId, mode = 'everyone') => {
    const data = await apiFetch(`/api/messages/${messageId}?mode=${mode}`, {
      method: 'DELETE',
    });
    if (mode === 'me') {
      dispatch({ type: 'REMOVE_MESSAGE', payload: messageId });
    } else {
      dispatch({
        type: 'REPLACE_MESSAGE',
        payload: { tempId: messageId, message: data.message },
      });
      if (selectedChatRef.current) {
        socketRef.current?.emit('message-updated', {
          chatId: selectedChatRef.current._id,
          message: data.message,
        });
      }
    }
    return data;
  }, []);

  const toggleStarMessage = useCallback(async (messageId) => {
    const data = await apiFetch(`/api/messages/${messageId}/star`, {
      method: 'PATCH',
    });
    dispatch({
      type: 'REPLACE_MESSAGE',
      payload: { tempId: messageId, message: data.message },
    });
    return data;
  }, []);

  const reactToMessage = useCallback(async (messageId, emoji) => {
    const data = await apiFetch(`/api/messages/${messageId}/react`, {
      method: 'PATCH',
      body: JSON.stringify({ emoji }),
    });
    dispatch({
      type: 'REPLACE_MESSAGE',
      payload: { tempId: messageId, message: data.message },
    });
    if (selectedChatRef.current) {
      socketRef.current?.emit('message-updated', {
        chatId: selectedChatRef.current._id,
        message: data.message,
      });
    }
    return data.message;
  }, []);

  const emitTyping = useCallback((chatId) => {
    if (chatId) socketRef.current?.emit('typing', { chatId });
  }, []);

  const emitStopTyping = useCallback((chatId) => {
    if (chatId) socketRef.current?.emit('stop-typing', { chatId });
  }, []);

  const accessDirectChat = useCallback(
    async (userId) => {
      const data = await apiFetch('/api/chats', {
        method: 'POST',
        body: JSON.stringify({ userId }),
      });
      const chat = data.chat;
      if (!chatsRef.current.some((c) => String(c._id) === String(chat._id))) {
        dispatch({
          type: 'SET_CHATS',
          payload: [{ ...chat, unreadCount: 0 }, ...chatsRef.current],
        });
      }
      await selectChat(chat);
      return chat;
    },
    [selectChat]
  );

  // WebRTC Voice & Video Call Controls
  const startCall = useCallback(
    async (peer, callType = 'audio', chatId) => {
      if (!peer) return;
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: callType === 'video',
      });
      localStreamRef.current = stream;

      const pc = createPeerConnection(peer._id);
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      dispatch({
        type: 'SET_CALL_STATE',
        payload: {
          status: 'calling',
          callType,
          peer,
          chatId,
          muted: false,
          cameraOff: callType !== 'video',
        },
      });

      if (socketRef.current?.connected) {
        socketRef.current.emit('call-user', {
          toUserId: peer._id,
          offer,
          callType,
          chatId,
        });
      } else {
        await apiFetch('/api/calls/signal', {
          method: 'POST',
          body: JSON.stringify({
            toUserId: peer._id,
            chatId,
            callType,
            signalType: 'offer',
            payload: offer,
          }),
        });
      }
    },
    [createPeerConnection]
  );

  const acceptCall = useCallback(async () => {
    const call = state.callState;
    if (!call) return;

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: call.callType === 'video',
    });
    localStreamRef.current = stream;

    const pc = createPeerConnection(call.peer._id);
    stream.getTracks().forEach((track) => pc.addTrack(track, stream));

    await pc.setRemoteDescription(new RTCSessionDescription(call.offer));
    for (const c of pendingIceRef.current) {
      await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
    }
    pendingIceRef.current = [];
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);

    if (socketRef.current?.connected) {
      socketRef.current.emit('answer-call', {
        toUserId: call.peer._id,
        answer,
      });
    } else {
      await apiFetch('/api/calls/signal', {
        method: 'POST',
        body: JSON.stringify({
          toUserId: call.peer._id,
          chatId: call.chatId,
          callType: call.callType,
          signalType: 'answer',
          payload: answer,
        }),
      });
    }

    dispatch({
      type: 'PATCH_CALL_STATE',
      payload: { status: 'connected', connectedAt: Date.now() },
    });
  }, [state.callState, createPeerConnection]);

  const rejectCall = useCallback(() => {
    const peerId = state.callState?.peer?._id;
    if (peerId) {
      if (socketRef.current?.connected) {
        socketRef.current.emit('reject-call', { toUserId: peerId });
      } else {
        apiFetch('/api/calls/signal', {
          method: 'POST',
          body: JSON.stringify({ toUserId: peerId, signalType: 'reject' }),
        }).catch(() => {});
      }
    }
    cleanupCallMedia();
  }, [state.callState, cleanupCallMedia]);

  const endCall = useCallback(() => {
    const peerId = state.callState?.peer?._id;
    if (peerId) {
      if (socketRef.current?.connected) {
        socketRef.current.emit('end-call', { toUserId: peerId });
      } else {
        apiFetch('/api/calls/signal', {
          method: 'POST',
          body: JSON.stringify({ toUserId: peerId, signalType: 'end' }),
        }).catch(() => {});
      }
    }
    cleanupCallMedia();
  }, [state.callState, cleanupCallMedia]);

  const toggleMute = useCallback(() => {
    if (!localStreamRef.current || !state.callState) return;
    const nextMuted = !state.callState.muted;
    localStreamRef.current
      .getAudioTracks()
      .forEach((t) => (t.enabled = !nextMuted));
    dispatch({ type: 'PATCH_CALL_STATE', payload: { muted: nextMuted } });
  }, [state.callState]);

  const toggleCamera = useCallback(() => {
    if (!localStreamRef.current || !state.callState) return;
    const nextOff = !state.callState.cameraOff;
    localStreamRef.current
      .getVideoTracks()
      .forEach((t) => (t.enabled = !nextOff));
    dispatch({ type: 'PATCH_CALL_STATE', payload: { cameraOff: nextOff } });
  }, [state.callState]);

  return (
    <ChatContext.Provider
      value={{
        ...state,
        localStreamRef,
        remoteStreamRef,
        setChats: (chats) => dispatch({ type: 'SET_CHATS', payload: chats }),
        setSelectedChat: (chat) =>
          dispatch({ type: 'SET_SELECTED_CHAT', payload: chat }),
        loadChats,
        selectChat,
        loadMoreMessages,
        sendMessage,
        retryMessage,
        editMessage,
        deleteMessage,
        toggleStarMessage,
        reactToMessage,
        emitTyping,
        emitStopTyping,
        accessDirectChat,
        startCall,
        acceptCall,
        rejectCall,
        endCall,
        toggleMute,
        toggleCamera,
      }}
    >
      {children}
    </ChatContext.Provider>
  );
};

export const useChat = () => useContext(ChatContext);
