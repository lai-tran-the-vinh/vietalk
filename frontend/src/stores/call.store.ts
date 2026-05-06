import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import type { IUser } from '../database/index.database';
import { getSocket } from '../socket';

export type CallStatus = 'idle' | 'calling' | 'incoming' | 'connected';
export type CallType = 'voice' | 'video';

interface CallState {
  status: CallStatus;
  callType: CallType;
  caller: IUser | null;
  recipientId: string | null;
  conversationId: string | null;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  isMicMuted: boolean;
  isCamOff: boolean;
  callDuration: number;
  isConnecting: boolean;
  mediaError: string | null;

  // WebRTC & Signaling internals (Stored in state but not for UI)
  pc: RTCPeerConnection | null;
  pendingOffer: RTCSessionDescriptionInit | null;
  iceCandidatesQueue: RTCIceCandidateInit[];
  timerId: any | null;

  // Actions
  setIncomingCall: (caller: IUser, type: CallType, conversationId: string, signal?: any) => void;
  startCall: (
    recipientId: string,
    type: CallType,
    conversationId: string,
    recipientInfo: IUser,
    currentUser: IUser,
  ) => Promise<void>;
  acceptCall: () => Promise<void>;
  rejectCall: () => void;
  endCall: () => void;
  toggleMic: () => void;
  toggleCam: () => void;
  resetCall: () => void;

  // Internal Helpers
  setupMedia: (type: CallType) => Promise<MediaStream | null>;
  createPeerConnection: (targetId: string, stream: MediaStream) => RTCPeerConnection;
  processQueuedCandidates: () => void;
  sendCallLog: (result: 'success' | 'missed' | 'rejected', duration?: number) => void;
  initSocketListeners: () => () => void;
}

export const useCallStore = create<CallState>()(
  subscribeWithSelector((set, get) => ({
    status: 'idle',
    callType: 'voice',
    caller: null,
    recipientId: null,
    conversationId: null,
    localStream: null,
    remoteStream: null,
    isMicMuted: false,
    isCamOff: false,
    callDuration: 0,
    isConnecting: false,
    mediaError: null,
    pc: null,
    pendingOffer: null,
    iceCandidatesQueue: [],
    timerId: null,

    setIncomingCall: (caller, type, conversationId, signal) =>
      set({
        status: 'incoming',
        caller,
        callType: type,
        conversationId,
        pendingOffer: signal || null,
      }),

    setupMedia: async (type) => {
      try {
        set({ mediaError: null });
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: type === 'video',
        });
        set({ localStream: stream });
        return stream;
      } catch (err: any) {
        console.error('[CallStore] setupMedia error:', err);
        let errorMsg = 'Không thể truy cập Camera/Micro.';
        if (err.name === 'NotReadableError' || err.name === 'TrackStartError')
          errorMsg = 'Camera/Micro đang bị ứng dụng khác sử dụng.';
        else if (err.name === 'NotAllowedError')
          errorMsg = 'Bạn đã chặn quyền truy cập Camera/Micro.';
        set({ mediaError: errorMsg, isConnecting: false });
        return null;
      }
    },

    createPeerConnection: (targetId, stream) => {
      const peer = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
      });
      stream.getTracks().forEach((track) => peer.addTrack(track, stream));

      peer.ontrack = (event) => {
        if (event.streams && event.streams[0]) {
          set({ remoteStream: event.streams[0], status: 'connected', isConnecting: false });
        }
      };

      peer.onicecandidate = (event) => {
        if (event.candidate)
          getSocket()?.emit('call:signal', { to: targetId, signal: event.candidate });
      };

      peer.oniceconnectionstatechange = () => {
        if (peer.iceConnectionState === 'connected' || peer.iceConnectionState === 'completed')
          set({ isConnecting: false });
      };

      set({ pc: peer });
      return peer;
    },

    processQueuedCandidates: () => {
      const { pc, iceCandidatesQueue } = get();
      if (pc && pc.remoteDescription) {
        iceCandidatesQueue.forEach((candidate) =>
          pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(console.error),
        );
        set({ iceCandidatesQueue: [] });
      }
    },

    startCall: async (recipientId, type, conversationId, recipientInfo, currentUser) => {
      set({
        status: 'calling',
        recipientId,
        callType: type,
        conversationId,
        caller: recipientInfo,
      });
      const stream = await get().setupMedia(type);
      if (!stream) {
        get().resetCall();
        return;
      }

      const peer = get().createPeerConnection(recipientId, stream);
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      getSocket()?.emit('call:request', {
        to: recipientId,
        caller: currentUser,
        type,
        conversationId,
        signal: offer,
      });
    },

    acceptCall: async () => {
      const { caller, callType, pendingOffer } = get();
      if (!caller) return;
      set({ isConnecting: true });

      const stream = await get().setupMedia(callType);
      if (!stream) return;

      const peer = get().createPeerConnection(caller._id, stream);
      if (pendingOffer) {
        await peer.setRemoteDescription(new RTCSessionDescription(pendingOffer));
        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);
        getSocket()?.emit('call:response', { to: caller._id, response: 'accepted', answer });
        get().processQueuedCandidates();
      }
    },

    rejectCall: () => {
      const { caller } = get();
      if (caller) getSocket()?.emit('call:response', { to: caller._id, response: 'rejected' });
      setTimeout(() => get().resetCall(), 300);
    },

    endCall: () => {
      const { caller, recipientId, status, callDuration } = get();
      const targetId = caller?._id || recipientId;
      if (targetId) getSocket()?.emit('call:signal', { to: targetId, signal: { type: 'hangup' } });

      if (status === 'connected' && !!recipientId) {
        get().sendCallLog('success', callDuration);
      } else if (status === 'calling') {
        get().sendCallLog('missed');
      }
      setTimeout(() => get().resetCall(), 300);
    },

    sendCallLog: (result, duration) => {
      const { caller, recipientId, conversationId, callType } = get();
      const targetId = caller?._id || recipientId;
      if (!targetId || !conversationId) return;

      let content = '';
      if (result === 'success') {
        const minutes = Math.floor((duration || 0) / 60);
        const seconds = (duration || 0) % 60;
        content = `Cuộc gọi ${callType === 'video' ? 'video' : 'thoại'} (${minutes}:${seconds.toString().padStart(2, '0')})`;
      } else if (result === 'missed') {
        content = `Cuộc gọi ${callType === 'video' ? 'video' : 'thoại'} nhỡ`;
      } else {
        content = `Cuộc gọi ${callType === 'video' ? 'video' : 'thoại'} bị từ chối`;
      }

      getSocket()?.emit('send_message', {
        conversationId,
        receiverId: targetId,
        content,
        type: 'call',
      });
    },

    toggleMic: () =>
      set((state) => {
        if (state.localStream) {
          const audioTrack = state.localStream.getAudioTracks()[0];
          if (audioTrack) audioTrack.enabled = !audioTrack.enabled;
        }
        return { isMicMuted: !state.isMicMuted };
      }),

    toggleCam: () =>
      set((state) => {
        if (state.localStream) {
          const videoTrack = state.localStream.getVideoTracks()[0];
          if (videoTrack) videoTrack.enabled = !videoTrack.enabled;
        }
        return { isCamOff: !state.isCamOff };
      }),

    resetCall: () => {
      const { localStream, remoteStream, pc, timerId } = get();
      localStream?.getTracks().forEach((t) => t.stop());
      remoteStream?.getTracks().forEach((t) => t.stop());
      pc?.close();
      if (timerId) clearInterval(timerId);

      set({
        status: 'idle',
        callType: 'voice',
        caller: null,
        recipientId: null,
        conversationId: null,
        localStream: null,
        remoteStream: null,
        isMicMuted: false,
        isCamOff: false,
        callDuration: 0,
        isConnecting: false,
        mediaError: null,
        pc: null,
        pendingOffer: null,
        iceCandidatesQueue: [],
        timerId: null,
      });
    },

    initSocketListeners: () => {
      const socket = getSocket();
      if (!socket) return () => {};

      const onCallRequest = (data: any) => {
        if (get().status !== 'idle') {
          socket.emit('call:response', { to: data.from, response: 'busy' });
          return;
        }
        get().setIncomingCall(data.caller, data.type, data.conversationId, data.signal);
      };

      const onCallResponse = async (data: any) => {
        if (data.response === 'accepted') {
          set({ isConnecting: true });
          if (get().pc && data.answer) {
            try {
              await get().pc!.setRemoteDescription(new RTCSessionDescription(data.answer));
              get().processQueuedCandidates();
            } catch (e) {
              console.error(e);
            }
          }
        } else {
          if (data.response === 'rejected' && !!get().recipientId) get().sendCallLog('rejected');
          setTimeout(() => get().resetCall(), 300);
        }
      };

      const onCallSignal = async (data: any) => {
        if (data.signal?.type === 'hangup') {
          if (get().status === 'connected' && !!get().recipientId)
            get().sendCallLog('success', get().callDuration);
          setTimeout(() => get().resetCall(), 300);
          return;
        }
        if (data.signal.candidate) {
          if (get().pc?.remoteDescription)
            get().pc!.addIceCandidate(new RTCIceCandidate(data.signal)).catch(console.error);
          else set((state) => ({ iceCandidatesQueue: [...state.iceCandidatesQueue, data.signal] }));
        } else if (data.signal.sdp) {
          if (get().pc) {
            try {
              await get().pc!.setRemoteDescription(new RTCSessionDescription(data.signal));
              if (data.signal.type === 'offer') {
                const answer = await get().pc!.createAnswer();
                await get().pc!.setLocalDescription(answer);
                socket.emit('call:signal', { to: data.from, signal: answer });
              }
              get().processQueuedCandidates();
            } catch (e) {
              console.error(e);
            }
          }
        }
      };

      socket.on('call:request', onCallRequest);
      socket.on('call:response', onCallResponse);
      socket.on('call:signal', onCallSignal);

      return () => {
        socket.off('call:request', onCallRequest);
        socket.off('call:response', onCallResponse);
        socket.off('call:signal', onCallSignal);
      };
    },
  })),
);

// Quản lý Timer tách biệt để dễ handle
useCallStore.subscribe(
  (state) => state.status,
  (status) => {
    if (status === 'connected') {
      const id = setInterval(() => {
        useCallStore.setState((s) => ({ callDuration: s.callDuration + 1 }));
      }, 1000);
      useCallStore.setState({ timerId: id });
    } else {
      const { timerId } = useCallStore.getState();
      if (timerId) {
        clearInterval(timerId);
        useCallStore.setState({ timerId: null });
      }
    }
  },
);
