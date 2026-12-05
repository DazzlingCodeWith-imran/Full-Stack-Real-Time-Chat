import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { api, extractApiError } from '../services/api';
import { getSocket } from '../services/socket';
import { useAuthStore } from '../store/useAuthStore';
import { useChatStore } from '../store/useChatStore';
import type { Chat, Message, NotificationItem, User } from '../types/chat';
import {
  getMessageSenderId,
  playNotificationChime,
  triggerDesktopNotification,
} from '../utils/formatters';

interface RemotePeerMedia {
  userId: string;
  stream: MediaStream;
  audioEnabled: boolean;
  videoEnabled: boolean;
}

interface RealtimeContextValue {
  startCall: (params: {
    targetUsers: User[];
    chatId: string | null;
    callType: 'audio' | 'video';
  }) => Promise<void>;
  acceptCall: () => Promise<void>;
  rejectCall: () => void;
  endCall: () => void;
  toggleMute: () => void;
  toggleCamera: () => void;
  switchCamera: () => Promise<void>;
  localStream: MediaStream | null;
  remotePeers: RemotePeerMedia[];
  isMicMuted: boolean;
  isCamOff: boolean;
  callDurationSec: number;
}

const RealtimeContext = createContext<RealtimeContextValue | null>(null);

export const RealtimeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  const peerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const localStreamRef = useRef<MediaStream | null>(null);
  const iceQueueRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const videoDevicesRef = useRef<MediaDeviceInfo[]>([]);
  const activeCamIndexRef = useRef<number>(0);

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remotePeers, setRemotePeers] = useState<RemotePeerMedia[]>([]);
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isCamOff, setIsCamOff] = useState(false);
  const [callDurationSec, setCallDurationSec] = useState(0);

  const cleanupCallMedia = useCallback(() => {
    peerConnectionsRef.current.forEach((pc) => {
      try {
        pc.close();
      } catch {
        // Ignore
      }
    });
    peerConnectionsRef.current.clear();
    iceQueueRef.current.clear();

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }
    setLocalStream(null);
    setRemotePeers([]);
    setIsMicMuted(false);
    setIsCamOff(false);
    setCallDurationSec(0);
  }, []);

  const getIceServers = useCallback(async (): Promise<RTCIceServer[]> => {
    try {
      const res = await api.get<{ iceServers: RTCIceServer[] }>('/calls/ice-config');
      return res.data.iceServers;
    } catch {
      return [{ urls: 'stun:stun.l.google.com:19302' }];
    }
  }, []);

  const acquireMedia = useCallback(async (callType: 'audio' | 'video'): Promise<MediaStream> => {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: callType === 'video' ? { facingMode: 'user' } : false,
    });
    localStreamRef.current = stream;
    setLocalStream(stream);
    setIsMicMuted(false);
    setIsCamOff(callType !== 'video');

    if (callType === 'video') {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        videoDevicesRef.current = devices.filter((d) => d.kind === 'videoinput');
        activeCamIndexRef.current = 0;
      } catch {
        // Ignore
      }
    }
    return stream;
  }, []);

  const createPeerConnection = useCallback(
    async (targetUserId: string, callId: string): Promise<RTCPeerConnection> => {
      const existing = peerConnectionsRef.current.get(targetUserId);
      if (existing) return existing;

      const iceServers = await getIceServers();
      const pc = new RTCPeerConnection({ iceServers });
      peerConnectionsRef.current.set(targetUserId, pc);

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current!);
        });
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          getSocket()?.emit('call:ice-candidate', {
            callId,
            targetUserId,
            candidate: event.candidate,
          });
        }
      };

      pc.ontrack = (event) => {
        const remoteStream = event.streams[0] || new MediaStream([event.track]);
        setRemotePeers((prev) => {
          const exists = prev.find((p) => p.userId === targetUserId);
          if (exists) {
            return prev.map((p) =>
              p.userId === targetUserId ? { ...p, stream: remoteStream } : p
            );
          }
          return [
            ...prev,
            { userId: targetUserId, stream: remoteStream, audioEnabled: true, videoEnabled: true },
          ];
        });
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          useChatStore.getState().updateActiveCall({
            status: 'connected',
            startedAt: useChatStore.getState().activeCall?.startedAt || Date.now(),
          });
        }
      };

      return pc;
    },
    [getIceServers]
  );

  // Duration timer
  const activeCall = useChatStore((s) => s.activeCall);
  useEffect(() => {
    if (!activeCall || activeCall.status !== 'connected' || !activeCall.startedAt) {
      setCallDurationSec(0);
      return;
    }
    const tick = () => {
      setCallDurationSec(Math.max(0, Math.floor((Date.now() - activeCall.startedAt!) / 1000)));
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [activeCall?.callId, activeCall?.status, activeCall?.startedAt]);

  // Socket event bindings
  useEffect(() => {
    if (!isAuthenticated || !user) return;

    const store = useChatStore.getState();
    store.fetchChats();
    store.fetchNotifications();
    store.fetchCalls();
    store.fetchContacts();

    const socket = getSocket();
    if (!socket) return;

    const onMessageNew = (msg: Message) => {
      const state = useChatStore.getState();
      const me = useAuthStore.getState().user;
      const isActive = state.activeChatId === msg.chat;
      const senderId = getMessageSenderId(msg);

      state.upsertMessage(msg);
      if (isActive && senderId !== me?.id) {
        state.markChatRead(msg.chat);
      } else if (senderId !== me?.id) {
        socket.emit('message:delivered', { chatId: msg.chat });
      }

      if (senderId !== me?.id && msg.messageType !== 'system') {
        const chat = state.chats.find((c) => c.id === msg.chat);
        const isMuted = chat?.isMuted;
        if (!isMuted && me?.settings?.notifications?.soundEnabled !== false) {
          playNotificationChime('message');
        }
        if (!isMuted && me?.settings?.notifications?.desktopEnabled !== false) {
          const senderName = typeof msg.sender === 'string' ? 'New message' : msg.sender.name;
          const body =
            me?.settings?.notifications?.messagePreview !== false
              ? msg.content || `Sent ${msg.messageType}`
              : 'New message received';
          triggerDesktopNotification(senderName, body);
        }
      }
    };

    const onMessageUpdated = (msg: Message) => {
      useChatStore.getState().updateMessageInState(msg);
    };

    const onChatCreated = (chat: Chat) => {
      useChatStore.getState().upsertChat(chat);
      socket.emit('chat:join', { chatId: chat.id });
    };

    const onChatUpdated = (chat: Chat) => {
      useChatStore.getState().upsertChat(chat);
    };

    const onChatRemoved = ({ chatId }: { chatId: string }) => {
      useChatStore.getState().removeChatFromState(chatId);
    };

    const onPresenceUpdate = (data: { userId: string; isOnline: boolean; lastSeen: string }) => {
      useChatStore.getState().updateUserPresence(data.userId, data.isOnline, data.lastSeen);
    };

    const onUserUpdated = (patch: {
      userId: string;
      name: string;
      username: string;
      avatar: string;
      bio: string;
      statusText: string;
    }) => {
      useChatStore.getState().updateUserProfileInChats(patch);
    };

    const onMessageDelivered = (data: { chatId: string; userId: string; messageIds: string[] }) => {
      useChatStore.getState().markDeliveredInState(data.chatId, data.userId, data.messageIds);
    };

    const onMessageRead = (data: { chatId: string; userId: string; messageIds: string[] }) => {
      useChatStore.getState().markReadInState(data.chatId, data.userId, data.messageIds);
    };

    const onTypingStart = (data: { chatId: string; userId: string; userName: string }) => {
      if (data.userId !== user.id) {
        useChatStore.getState().addTypingUser(data.chatId, data.userId, data.userName);
      }
    };

    const onTypingStop = (data: { chatId: string; userId: string }) => {
      useChatStore.getState().removeTypingUser(data.chatId, data.userId);
    };

    const onNotificationNew = (notif: NotificationItem) => {
      useChatStore.getState().addNotification(notif);
    };

    // WebRTC Signaling listeners
    const onCallIncoming = (data: {
      callId: string;
      caller: User;
      chatId: string | null;
      callType: 'audio' | 'video';
    }) => {
      const currentCall = useChatStore.getState().activeCall;
      if (currentCall) {
        socket.emit('call:reject', { callId: data.callId, reason: 'busy' });
        return;
      }
      playNotificationChime('ring');
      useChatStore.getState().setActiveCall({
        callId: data.callId,
        chatId: data.chatId,
        callType: data.callType,
        status: 'incoming',
        caller: data.caller,
        peerUsers: [data.caller],
        isCaller: false,
        startedAt: null,
      });
    };

    const onCallAccepted = async (data: { callId: string; userId: string }) => {
      const current = useChatStore.getState().activeCall;
      if (!current || current.callId !== data.callId) return;

      useChatStore.getState().updateActiveCall({
        status: 'connected',
        startedAt: current.startedAt || Date.now(),
      });

      const pc = await createPeerConnection(data.userId, data.callId);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socket.emit('call:offer', {
        callId: data.callId,
        targetUserId: data.userId,
        sdp: offer,
      });
    };

    const onCallRejected = (data: { callId: string; reason?: string }) => {
      const current = useChatStore.getState().activeCall;
      if (!current || current.callId !== data.callId) return;
      toast(data.reason === 'busy' ? 'User is on another call' : 'Call declined');
      cleanupCallMedia();
      useChatStore.getState().setActiveCall(null);
      useChatStore.getState().fetchCalls();
    };

    const onCallEnded = (data: { callId: string }) => {
      const current = useChatStore.getState().activeCall;
      if (!current || current.callId !== data.callId) return;
      cleanupCallMedia();
      useChatStore.getState().setActiveCall(null);
      useChatStore.getState().fetchCalls();
    };

    const onCallOffer = async (data: {
      callId: string;
      fromUserId: string;
      sdp: RTCSessionDescriptionInit;
    }) => {
      const pc = await createPeerConnection(data.fromUserId, data.callId);
      await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));

      const queued = iceQueueRef.current.get(data.fromUserId) || [];
      for (const c of queued) {
        await pc.addIceCandidate(new RTCIceCandidate(c));
      }
      iceQueueRef.current.delete(data.fromUserId);

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit('call:answer', {
        callId: data.callId,
        targetUserId: data.fromUserId,
        sdp: answer,
      });
    };

    const onCallAnswer = async (data: {
      callId: string;
      fromUserId: string;
      sdp: RTCSessionDescriptionInit;
    }) => {
      const pc = peerConnectionsRef.current.get(data.fromUserId);
      if (!pc) return;
      await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
      const queued = iceQueueRef.current.get(data.fromUserId) || [];
      for (const c of queued) {
        await pc.addIceCandidate(new RTCIceCandidate(c));
      }
      iceQueueRef.current.delete(data.fromUserId);
    };

    const onIceCandidate = async (data: {
      fromUserId: string;
      candidate: RTCIceCandidateInit;
    }) => {
      const pc = peerConnectionsRef.current.get(data.fromUserId);
      if (pc && pc.remoteDescription) {
        await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
      } else {
        const list = iceQueueRef.current.get(data.fromUserId) || [];
        list.push(data.candidate);
        iceQueueRef.current.set(data.fromUserId, list);
      }
    };

    const onMediaState = (data: {
      fromUserId: string;
      audioEnabled: boolean;
      videoEnabled: boolean;
    }) => {
      setRemotePeers((prev) =>
        prev.map((p) =>
          p.userId === data.fromUserId
            ? { ...p, audioEnabled: data.audioEnabled, videoEnabled: data.videoEnabled }
            : p
        )
      );
    };

    socket.on('message:new', onMessageNew);
    socket.on('message:updated', onMessageUpdated);
    socket.on('chat:created', onChatCreated);
    socket.on('chat:updated', onChatUpdated);
    socket.on('chat:removed', onChatRemoved);
    socket.on('presence:update', onPresenceUpdate);
    socket.on('user:updated', onUserUpdated);
    socket.on('message:delivered', onMessageDelivered);
    socket.on('message:read', onMessageRead);
    socket.on('typing:start', onTypingStart);
    socket.on('typing:stop', onTypingStop);
    socket.on('notification:new', onNotificationNew);

    socket.on('call:incoming', onCallIncoming);
    socket.on('call:accepted', onCallAccepted);
    socket.on('call:rejected', onCallRejected);
    socket.on('call:ended', onCallEnded);
    socket.on('call:offer', onCallOffer);
    socket.on('call:answer', onCallAnswer);
    socket.on('call:ice-candidate', onIceCandidate);
    socket.on('call:media-state', onMediaState);

    return () => {
      socket.off('message:new', onMessageNew);
      socket.off('message:updated', onMessageUpdated);
      socket.off('chat:created', onChatCreated);
      socket.off('chat:updated', onChatUpdated);
      socket.off('chat:removed', onChatRemoved);
      socket.off('presence:update', onPresenceUpdate);
      socket.off('user:updated', onUserUpdated);
      socket.off('message:delivered', onMessageDelivered);
      socket.off('message:read', onMessageRead);
      socket.off('typing:start', onTypingStart);
      socket.off('typing:stop', onTypingStop);
      socket.off('notification:new', onNotificationNew);

      socket.off('call:incoming', onCallIncoming);
      socket.off('call:accepted', onCallAccepted);
      socket.off('call:rejected', onCallRejected);
      socket.off('call:ended', onCallEnded);
      socket.off('call:offer', onCallOffer);
      socket.off('call:answer', onCallAnswer);
      socket.off('call:ice-candidate', onIceCandidate);
      socket.off('call:media-state', onMediaState);
    };
  }, [isAuthenticated, user?.id, createPeerConnection, cleanupCallMedia]);

  const startCall = useCallback(
    async ({
      targetUsers,
      chatId,
      callType,
    }: {
      targetUsers: User[];
      chatId: string | null;
      callType: 'audio' | 'video';
    }) => {
      if (!user) return;
      const socket = getSocket();
      if (!socket?.connected) {
        toast.error('Real-time connection unavailable');
        return;
      }

      try {
        await acquireMedia(callType);
      } catch (err) {
        toast.error(extractApiError(err, 'Microphone/camera permission denied'));
        return;
      }

      socket.emit(
        'call:initiate',
        {
          targetUserIds: targetUsers.map((u) => u.id),
          chatId,
          callType,
        },
        (res: { callId?: string; error?: string }) => {
          if (res?.error || !res?.callId) {
            toast.error(res?.error || 'Could not start call');
            cleanupCallMedia();
            return;
          }
          useChatStore.getState().setActiveCall({
            callId: res.callId,
            chatId,
            callType,
            status: 'calling',
            caller: user,
            peerUsers: targetUsers,
            isCaller: true,
            startedAt: null,
          });
        }
      );
    },
    [user, acquireMedia, cleanupCallMedia]
  );

  const acceptCall = useCallback(async () => {
    const current = useChatStore.getState().activeCall;
    if (!current) return;
    try {
      await acquireMedia(current.callType);
    } catch (err) {
      toast.error(extractApiError(err, 'Microphone/camera permission denied'));
      getSocket()?.emit('call:reject', { callId: current.callId, reason: 'device_error' });
      useChatStore.getState().setActiveCall(null);
      return;
    }

    useChatStore.getState().updateActiveCall({
      status: 'connected',
      startedAt: Date.now(),
    });
    getSocket()?.emit('call:accept', { callId: current.callId });
  }, [acquireMedia]);

  const rejectCall = useCallback(() => {
    const current = useChatStore.getState().activeCall;
    if (!current) return;
    getSocket()?.emit('call:reject', { callId: current.callId, reason: 'declined' });
    cleanupCallMedia();
    useChatStore.getState().setActiveCall(null);
  }, [cleanupCallMedia]);

  const endCall = useCallback(() => {
    const current = useChatStore.getState().activeCall;
    if (!current) return;
    const missed = current.status === 'calling' && current.isCaller;
    getSocket()?.emit('call:end', { callId: current.callId, missed });
    cleanupCallMedia();
    useChatStore.getState().setActiveCall(null);
    useChatStore.getState().fetchCalls();
  }, [cleanupCallMedia]);

  const toggleMute = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const nextMuted = !isMicMuted;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setIsMicMuted(nextMuted);

    const current = useChatStore.getState().activeCall;
    if (current) {
      getSocket()?.emit('call:media-state', {
        callId: current.callId,
        targetUserIds: current.peerUsers.map((u) => u.id),
        audioEnabled: !nextMuted,
        videoEnabled: !isCamOff,
      });
    }
  }, [isMicMuted, isCamOff]);

  const toggleCamera = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const nextOff = !isCamOff;
    stream.getVideoTracks().forEach((t) => {
      t.enabled = !nextOff;
    });
    setIsCamOff(nextOff);

    const current = useChatStore.getState().activeCall;
    if (current) {
      getSocket()?.emit('call:media-state', {
        callId: current.callId,
        targetUserIds: current.peerUsers.map((u) => u.id),
        audioEnabled: !isMicMuted,
        videoEnabled: !nextOff,
      });
    }
  }, [isCamOff, isMicMuted]);

  const switchCamera = useCallback(async () => {
    const stream = localStreamRef.current;
    if (!stream || videoDevicesRef.current.length < 2) {
      toast('No secondary camera detected');
      return;
    }
    const nextIdx = (activeCamIndexRef.current + 1) % videoDevicesRef.current.length;
    activeCamIndexRef.current = nextIdx;
    const device = videoDevicesRef.current[nextIdx];

    try {
      const nextStream = await navigator.mediaDevices.getUserMedia({
        video: { deviceId: { exact: device.deviceId } },
      });
      const newTrack = nextStream.getVideoTracks()[0];
      const oldTrack = stream.getVideoTracks()[0];
      if (oldTrack) {
        stream.removeTrack(oldTrack);
        oldTrack.stop();
      }
      stream.addTrack(newTrack);
      setLocalStream(new MediaStream(stream.getTracks()));

      peerConnectionsRef.current.forEach((pc) => {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) sender.replaceTrack(newTrack);
      });
    } catch {
      toast.error('Failed to switch camera');
    }
  }, []);

  return (
    <RealtimeContext.Provider
      value={{
        startCall,
        acceptCall,
        rejectCall,
        endCall,
        toggleMute,
        toggleCamera,
        switchCamera,
        localStream,
        remotePeers,
        isMicMuted,
        isCamOff,
        callDurationSec,
      }}
    >
      {children}
    </RealtimeContext.Provider>
  );
};

export function useRealtime(): RealtimeContextValue {
  const ctx = useContext(RealtimeContext);
  if (!ctx) throw new Error('useRealtime must be used within RealtimeProvider');
  return ctx;
}
