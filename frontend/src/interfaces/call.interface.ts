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
  response: 'accepted' | 'rejected' | 'busy' | 'offline' | 'ringing' | 'cancelled';
  from?: string;
  answer?: RTCSessionDescriptionInit;
}

export interface CallSignalData {
  from: string;
  signal: {
    type?: 'hangup' | 'offer' | 'answer';
    candidate?: RTCIceCandidateInit | string;
    sdpMid?: string | null;
    sdpMLineIndex?: number | null;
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
  facingMode: 'user' | 'environment';
  callDuration: number;
  isConnecting: boolean;
  connectionQuality: 'good' | 'reconnecting';
  isInitiator: boolean;
  mediaError: string | null;
  ringProgress: number; // 0 → 100 trong 20s, dùng để vẽ vòng tròn countdown
  isRinging: boolean; // false = Đang kết nối..., true = Đang đổ chuông...
  isCallFailed: boolean; // true khi gọi không được, để hiện nút "Gọi lại" & "Kết thúc"
  currentUser: UserInterface | null;

  // WebRTC & Signaling internals (Stored in state but not for UI)
  pc: RTCPeerConnection | null;
  pendingOffer: RTCSessionDescriptionInit | null;
  iceCandidatesQueue: RTCIceCandidateInit[];
  timerId: ReturnType<typeof setInterval> | null;
  ringTimerId: ReturnType<typeof setTimeout> | null;
  ringProgressId: ReturnType<typeof setInterval> | null;
  reconnectTimerId: ReturnType<typeof setTimeout> | null;
  iceRestartTimerId: ReturnType<typeof setTimeout> | null;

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
  redial: () => Promise<void>;
  toggleMic: () => void;
  toggleCam: () => void;
  switchCamera: () => Promise<void>;
  resetCall: () => void;

  // Audio helpers (quản lý trong store)
  startConnectingTone: () => void;
  stopConnectingTone: () => void;
  startDialingTone: () => void;
  stopDialingTone: () => void;
  startRingtone: () => void;
  stopRingtone: () => void;
  speakMessage: (text: string) => void;

  // Internal Helpers
  setupMedia: (type: CallType) => Promise<MediaStream | null>;
  createPeerConnection: (targetId: string, stream: MediaStream) => RTCPeerConnection;
  processQueuedCandidates: () => void;
  clearReconnectTimers: () => void;
  attemptIceRestart: () => Promise<void>;
  sendCallLog: (result: 'success' | 'missed' | 'rejected', duration?: number) => void;
  initSocketListeners: () => () => void;
}
