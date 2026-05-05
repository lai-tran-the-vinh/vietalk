import { create } from 'zustand';
import type { IUser } from '../database/index.database';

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
  
  // Actions
  setIncomingCall: (caller: IUser, type: CallType, conversationId: string) => void;
  startCall: (recipientId: string, type: CallType, conversationId: string, recipientInfo: IUser) => void;
  setConnected: (remoteStream: MediaStream) => void;
  setLocalStream: (stream: MediaStream | null) => void;
  toggleMic: () => void;
  toggleCam: () => void;
  resetCall: () => void;
}

export const useCallStore = create<CallState>((set) => ({
  status: 'idle',
  callType: 'voice',
  caller: null,
  recipientId: null,
  conversationId: null,
  localStream: null,
  remoteStream: null,
  isMicMuted: false,
  isCamOff: false,

  setIncomingCall: (caller, type, conversationId) => set({ 
    status: 'incoming', 
    caller, 
    callType: type,
    conversationId
  }),

  startCall: (recipientId, type, conversationId, recipientInfo) => set({ 
    status: 'calling', 
    recipientId, 
    callType: type,
    conversationId,
    caller: recipientInfo // Lưu thông tin người mình đang gọi để hiển thị tên/avatar
  }),

  setConnected: (remoteStream) => set({ 
    status: 'connected', 
    remoteStream 
  }),

  setLocalStream: (localStream) => set({ localStream }),

  toggleMic: () => set((state) => {
    if (state.localStream) {
      const audioTrack = state.localStream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
      }
    }
    return { isMicMuted: !state.isMicMuted };
  }),

  toggleCam: () => set((state) => {
    if (state.localStream) {
      const videoTrack = state.localStream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
      }
    }
    return { isCamOff: !state.isCamOff };
  }),

  resetCall: () => set((state) => {
    // Cleanup streams
    state.localStream?.getTracks().forEach(track => track.stop());
    state.remoteStream?.getTracks().forEach(track => track.stop());
    
    return {
      status: 'idle',
      callType: 'voice',
      caller: null,
      recipientId: null,
      conversationId: null,
      localStream: null,
      remoteStream: null,
      isMicMuted: false,
      isCamOff: false,
    };
  }),
}));
