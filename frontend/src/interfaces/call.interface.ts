import type { CallStatus, CallType } from '../types/call.type';
import type { UserInterface } from './user.interface';

export interface CallRequestData {
  from: string;
  caller: UserInterface;
  type: CallType;
  conversationId: string;
  signal: RTCSessionDescriptionInit;
}

export interface CallResponseData {
  response: 'accepted' | 'rejected' | 'busy' | 'offline';
  answer?: RTCSessionDescriptionInit;
}

export interface CallSignalData {
  from: string;
  signal: {
    type?: 'hangup' | 'offer' | 'answer';
    candidate?: RTCIceCandidateInit;
    sdp?: string;
  };
}

export interface CallStoreInterface {
  status: CallStatus;
  callType: CallType;
  caller: UserInterface | null;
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
  timerId: ReturnType<typeof setInterval> | null;

  // Actions
  setIncomingCall: (
    caller: UserInterface,
    type: CallType,
    conversationId: string,
    signal?: RTCSessionDescriptionInit,
  ) => void;
  startCall: (
    recipientId: string,
    type: CallType,
    conversationId: string,
    recipientInfo: UserInterface,
    currentUser: UserInterface,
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
