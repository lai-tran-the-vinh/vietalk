import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import { getSocket } from '../socket';
import useMessageStore from './message.store';
import useAuthenticationStore from './authentication.store';
import useNotificationStore from './notification.store';
import type {
  CallRequestData,
  CallResponseData,
  CallSignalData,
  CallStoreInterface,
} from '../interfaces/call.interface';

// ─── Web Audio API: quản lý toàn bộ âm thanh cuộc gọi trong store ───────────
let _audioCtx: AudioContext | null = null;
let _connectingIntervalId: ReturnType<typeof setInterval> | null = null;
let _dialingIntervalId: ReturnType<typeof setInterval> | null = null;
let _ringtoneIntervalId: ReturnType<typeof setInterval> | null = null;
let _unavailableAudio: HTMLAudioElement | null = null;

const getOrCreateAudioCtx = () => {
  if (typeof window === 'undefined') return null;
  if (!_audioCtx || _audioCtx.state === 'closed') {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      _audioCtx = new AudioContextClass();
    }
  }
  if (_audioCtx && _audioCtx.state === 'suspended') {
    _audioCtx.resume().catch(() => {});
  }
  return _audioCtx;
};

// 1. Âm khi "Đang kết nối...": tiếng bíp điện tử nhẹ, thanh thoát
const _playOneConnectingTone = () => {
  const ctx = getOrCreateAudioCtx();
  if (!ctx) return;
  const t = ctx.currentTime;

  // Pulse 1: 520Hz
  const osc1 = ctx.createOscillator();
  const gain1 = ctx.createGain();
  osc1.frequency.value = 520;
  osc1.type = 'sine';
  osc1.connect(gain1);
  gain1.connect(ctx.destination);
  gain1.gain.setValueAtTime(0, t);
  gain1.gain.linearRampToValueAtTime(0.18, t + 0.02);
  gain1.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
  osc1.start(t);
  osc1.stop(t + 0.12);

  // Pulse 2: 650Hz
  const osc2 = ctx.createOscillator();
  const gain2 = ctx.createGain();
  osc2.frequency.value = 650;
  osc2.type = 'sine';
  osc2.connect(gain2);
  gain2.connect(ctx.destination);
  gain2.gain.setValueAtTime(0, t + 0.12);
  gain2.gain.linearRampToValueAtTime(0.18, t + 0.14);
  gain2.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
  osc2.start(t + 0.12);
  osc2.stop(t + 0.24);
};

// 2. Âm khi "Đang đổ chuông...": tiếng tút tút chuẩn chuông chờ điện thoại / Zalo
const _playOneDialTone = () => {
  const ctx = getOrCreateAudioCtx();
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.value = 425;
  osc.type = 'sine';
  osc.connect(gain);
  gain.connect(ctx.destination);
  // Tiếng tút 0.8s, êm ái không click, lặp lại
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(0.25, t + 0.04);
  gain.gain.setValueAtTime(0.25, t + 0.76);
  gain.gain.linearRampToValueAtTime(0, t + 0.8);
  osc.start(t);
  osc.stop(t + 0.82);
};

// 3. Chuông khi có cuộc gọi đến
const _playOneRingtone = () => {
  const ctx = getOrCreateAudioCtx();
  if (!ctx) return;
  const t = ctx.currentTime;
  // Tone 1 (C5 - 523Hz)
  const osc1 = ctx.createOscillator();
  const gain1 = ctx.createGain();
  osc1.frequency.value = 523;
  osc1.type = 'sine';
  osc1.connect(gain1);
  gain1.connect(ctx.destination);
  gain1.gain.setValueAtTime(0, t);
  gain1.gain.linearRampToValueAtTime(0.2, t + 0.03);
  gain1.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
  osc1.start(t);
  osc1.stop(t + 0.65);

  // Tone 2 (E5 - 659Hz)
  const osc2 = ctx.createOscillator();
  const gain2 = ctx.createGain();
  osc2.frequency.value = 659;
  osc2.type = 'sine';
  osc2.connect(gain2);
  gain2.connect(ctx.destination);
  gain2.gain.setValueAtTime(0, t + 0.2);
  gain2.gain.linearRampToValueAtTime(0.22, t + 0.23);
  gain2.gain.exponentialRampToValueAtTime(0.001, t + 1.0);
  osc2.start(t + 0.2);
  osc2.stop(t + 1.05);
};

// Thời gian vòng quay chờ phản hồi cuộc gọi: 20 giây
const RING_DURATION = 20000;
// Thời gian tối đa chờ WebRTC tự khôi phục khi mạng yếu/rớt giữa cuộc gọi
const CALL_RECONNECT_TIMEOUT_MS = 20_000;
const INITIATOR_ICE_RESTART_DELAY_MS = 1_500;
const CALLEE_ICE_RESTART_DELAY_MS = 5_000;

const getIceServers = (): RTCIceServer[] => {
  const servers: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ];

  const turnUrl = (import.meta.env.VITE_TURN_URL as string | undefined)?.trim();
  if (turnUrl) {
    const urls = turnUrl
      .split(',')
      .map((u) => u.trim())
      .filter(Boolean);
    if (urls.length > 0) {
      const username = (import.meta.env.VITE_TURN_USERNAME as string | undefined)?.trim();
      const credential = (import.meta.env.VITE_TURN_CREDENTIAL as string | undefined)?.trim();
      servers.push({
        urls: urls.length === 1 ? urls[0] : urls,
        ...(username ? { username } : {}),
        ...(credential ? { credential } : {}),
      });
    }
  }

  return servers;
};

export const useCallStore = create<CallStoreInterface>()(
  subscribeWithSelector((set, get) => ({
    status: 'idle',
    callType: 'voice',
    caller: null,
    recipientId: null,
    conversationId: null,
    currentUser: null,
    localStream: null,
    remoteStream: null,
    isMicMuted: false,
    isCamOff: false,
    facingMode: 'user',
    callDuration: 0,
    isConnecting: false,
    connectionQuality: 'good',
    isInitiator: false,
    mediaError: null,
    ringProgress: 0,
    isRinging: false,
    isCallFailed: false,
    pc: null,
    pendingOffer: null,
    iceCandidatesQueue: [],
    timerId: null,
    ringTimerId: null,
    ringProgressId: null,
    reconnectTimerId: null,
    iceRestartTimerId: null,

    // ── Audio helpers ───────────────────────────────────────────────────────────
    startConnectingTone: () => {
      if (_connectingIntervalId) return;
      _playOneConnectingTone();
      _connectingIntervalId = setInterval(_playOneConnectingTone, 1400);
    },

    stopConnectingTone: () => {
      if (_connectingIntervalId) {
        clearInterval(_connectingIntervalId);
        _connectingIntervalId = null;
      }
    },

    startDialingTone: () => {
      if (_dialingIntervalId) return;
      _playOneDialTone();
      _dialingIntervalId = setInterval(_playOneDialTone, 2400);
    },

    stopDialingTone: () => {
      if (_dialingIntervalId) {
        clearInterval(_dialingIntervalId);
        _dialingIntervalId = null;
      }
    },

    startRingtone: () => {
      if (_ringtoneIntervalId) return;
      _playOneRingtone();
      _ringtoneIntervalId = setInterval(_playOneRingtone, 2500);
    },

    stopRingtone: () => {
      if (_ringtoneIntervalId) {
        clearInterval(_ringtoneIntervalId);
        _ringtoneIntervalId = null;
      }
    },

    speakMessage: (text: string) => {
      if (typeof window === 'undefined') return;
      if (_unavailableAudio) {
        _unavailableAudio.pause();
        _unavailableAudio.currentTime = 0;
      }
      try {
        // Ưu tiên phát file âm thanh giọng nữ Việt Nam cực kỳ dịu dàng chuẩn Microsoft HoaiMy
        _unavailableAudio = new Audio('/sounds/call-unavailable.mp3');
        _unavailableAudio.play().catch(() => {
          // Fallback sang SpeechSynthesis nếu trình duyệt chặn phát audio
          if (window.speechSynthesis) {
            window.speechSynthesis.cancel();
            const utter = new SpeechSynthesisUtterance(text);
            utter.lang = 'vi-VN';
            utter.rate = 0.95;
            utter.pitch = 1;
            const voices = window.speechSynthesis.getVoices();
            const viVoice =
              voices.find((v) => v.lang === 'vi-VN') ||
              voices.find((v) => v.lang.startsWith('vi'));
            if (viVoice) utter.voice = viVoice;
            window.speechSynthesis.speak(utter);
          }
        });
      } catch {
        // Fallback
      }
    },

    // ── Core call actions ───────────────────────────────────────────────────────
    setIncomingCall: (caller, type, conversationId, signal) => {
      set({
        status: 'incoming',
        caller,
        callType: type,
        conversationId,
        pendingOffer: signal || null,
      });
      get().startRingtone();
    },

    setupMedia: async (type) => {
      try {
        set({ mediaError: null });
        if (!navigator.mediaDevices?.getUserMedia) {
          const msg = 'Trình duyệt chặn Micro/Camera (cần mở bằng HTTPS hợp lệ và cấp quyền).';
          set({ mediaError: msg, isConnecting: false });
          return null;
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: type === 'video' ? { facingMode: get().facingMode } : false,
        });
        set({ localStream: stream });
        return stream;
      } catch (err) {
        console.error('Setup media error:', err);
        let errorMsg = 'Không thể truy cập Camera/Micro.';
        if (err instanceof Error) {
          if (err.name === 'NotReadableError' || err.name === 'TrackStartError')
            errorMsg = 'Camera/Micro đang bị ứng dụng khác sử dụng.';
          else if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')
            errorMsg = 'Bạn đã chặn quyền truy cập Camera/Micro. Hãy cấp quyền trong cài đặt trình duyệt.';
          else if (err.name === 'NotFoundError')
            errorMsg = 'Không tìm thấy thiết bị Micro/Camera.';
          else if (err.name === 'SecurityError')
            errorMsg = 'Trình duyệt chặn Camera/Micro do chứng chỉ HTTPS không được tin cậy.';
        }
        set({ mediaError: errorMsg, isConnecting: false });
        return null;
      }
    },

    clearReconnectTimers: () => {
      const { reconnectTimerId, iceRestartTimerId } = get();
      if (reconnectTimerId) clearTimeout(reconnectTimerId);
      if (iceRestartTimerId) clearTimeout(iceRestartTimerId);
      if (reconnectTimerId || iceRestartTimerId) {
        set({ reconnectTimerId: null, iceRestartTimerId: null });
      }
    },

    attemptIceRestart: async () => {
      const { pc, caller, recipientId, status, isCallFailed } = get();
      const targetId = caller?._id || recipientId;
      const socket = getSocket();

      if (!pc || !targetId || !socket?.connected || status === 'idle' || isCallFailed) return;
      if (pc.connectionState === 'closed' || pc.signalingState !== 'stable') return;

      try {
        const offer = await pc.createOffer({ iceRestart: true });
        await pc.setLocalDescription(offer);
        socket.emit('call:signal', { to: targetId, signal: offer });
      } catch (err) {
        console.error('[CallStore] ICE restart error:', err);
      }
    },

    createPeerConnection: (targetId, stream) => {
      const peer = new RTCPeerConnection({
        iceServers: getIceServers(),
      });
      stream.getTracks().forEach((track) => peer.addTrack(track, stream));

      peer.ontrack = (event) => {
        if (event.streams && event.streams[0]) {
          set({
            remoteStream: event.streams[0],
            status: 'connected',
            isConnecting: false,
            connectionQuality: 'good',
          });
        } else if (event.track) {
          const fallbackStream = new MediaStream([event.track]);
          set({
            remoteStream: fallbackStream,
            status: 'connected',
            isConnecting: false,
            connectionQuality: 'good',
          });
        }
      };

      peer.onicecandidate = (event) => {
        if (event.candidate)
          getSocket()?.emit('call:signal', { to: targetId, signal: event.candidate });
      };

      const handleConnectionState = () => {
        // Bỏ qua sự kiện từ kết nối cũ đã bị đóng/thay thế
        if (get().pc !== peer) return;

        const iceState = peer.iceConnectionState;
        const connState = peer.connectionState;

        if (
          iceState === 'connected' ||
          iceState === 'completed' ||
          connState === 'connected'
        ) {
          get().clearReconnectTimers();
          set({ isConnecting: false, connectionQuality: 'good' });
          return;
        }

        if (
          iceState === 'disconnected' ||
          iceState === 'failed' ||
          connState === 'disconnected' ||
          connState === 'failed'
        ) {
          const current = get();
          if (current.status === 'idle' || current.isCallFailed) return;

          set({ connectionQuality: 'reconnecting' });

          // Chủ động ICE Restart để tự nối lại khi mạng chập chờn hoặc đổi Wi-Fi <-> 4G
          // Người gọi (initiator) gửi offer trước; người nhận chờ lâu hơn để tránh đụng độ SDP (glare)
          if (!get().iceRestartTimerId) {
            const delayMs = current.isInitiator
              ? iceState === 'failed' || connState === 'failed'
                ? 300
                : INITIATOR_ICE_RESTART_DELAY_MS
              : CALLEE_ICE_RESTART_DELAY_MS;

            const restartTimer = setTimeout(() => {
              set({ iceRestartTimerId: null });
              const latest = get();
              if (latest.pc === peer && latest.connectionQuality === 'reconnecting') {
                void latest.attemptIceRestart();
              }
            }, delayMs);
            set({ iceRestartTimerId: restartTimer });
          }

          // Nếu quá 20 giây vẫn không khôi phục được đường truyền -> kết thúc cuộc gọi gọn gàng
          if (!get().reconnectTimerId) {
            const timeoutId = setTimeout(() => {
              const latest = get();
              if (
                latest.pc !== peer ||
                latest.status === 'idle' ||
                latest.isCallFailed ||
                latest.connectionQuality !== 'reconnecting'
              ) {
                return;
              }

              if (latest.status === 'connected' && !!latest.recipientId) {
                latest.sendCallLog('success', latest.callDuration);
              }

              latest.localStream?.getTracks().forEach((t) => t.stop());
              latest.remoteStream?.getTracks().forEach((t) => t.stop());
              latest.pc?.close();
              if (latest.timerId) clearInterval(latest.timerId);
              latest.clearReconnectTimers();

              set({
                localStream: null,
                remoteStream: null,
                pc: null,
                timerId: null,
                isConnecting: false,
                connectionQuality: 'good',
                isCallFailed: true,
                ringProgress: 100,
                mediaError: 'Cuộc gọi bị gián đoạn do mất kết nối mạng.',
              });
            }, CALL_RECONNECT_TIMEOUT_MS);
            set({ reconnectTimerId: timeoutId });
          }
        }
      };

      peer.oniceconnectionstatechange = handleConnectionState;
      peer.onconnectionstatechange = handleConnectionState;

      set({ pc: peer });
      return peer;
    },

    processQueuedCandidates: () => {
      const { pc, iceCandidatesQueue } = get();
      if (pc && pc.remoteDescription) {
        iceCandidatesQueue.forEach((c) =>
          pc.addIceCandidate(new RTCIceCandidate(c)).catch(console.error),
        );
        set({ iceCandidatesQueue: [] });
      }
    },

    startCall: async (recipientId, type, conversationId, recipientInfo, currentUser) => {
      if (
        (typeof navigator !== 'undefined' && !navigator.onLine) ||
        !getSocket()?.connected
      ) {
        useMessageStore
          .getState()
          .warning('Không có kết nối mạng, không thể thực hiện cuộc gọi.');
        return;
      }

      // Dọn dẹp timer & progress cũ nếu có
      const { ringTimerId, ringProgressId } = get();
      if (ringTimerId) clearTimeout(ringTimerId);
      if (ringProgressId) clearInterval(ringProgressId);
      get().clearReconnectTimers();

      // Ban đầu luôn là "Đang kết nối..." (isRinging = false), progress = 0
      set({
        status: 'calling',
        isRinging: false,
        isCallFailed: false,
        isInitiator: true,
        connectionQuality: 'good',
        recipientId,
        callType: type,
        conversationId,
        caller: recipientInfo,
        currentUser,
        ringProgress: 0,
        mediaError: null,
      });

      const stream = await get().setupMedia(type);
      if (!stream) {
        const err = get().mediaError || 'Không thể truy cập Camera/Micro.';
        useMessageStore.getState().error(err);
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

      // Bắt đầu phát âm thanh "Đang kết nối..."
      get().startConnectingTone();

      // Vòng tròn tiến trình chạy quanh avatar (cập nhật mỗi 100ms)
      const TICK = 100;
      const startTime = Date.now();
      const progressId = setInterval(() => {
        const elapsed = Date.now() - startTime;
        const pct = Math.min((elapsed / RING_DURATION) * 100, 100);
        set({ ringProgress: pct });
        if (pct >= 100) clearInterval(progressId);
      }, TICK);
      set({ ringProgressId: progressId });

      // Khi vòng tròn chạy HẾT 100% (sau 20s): mới bắt đầu vang giọng đọc và hiện nút Gọi lại
      const ringTimer = setTimeout(() => {
        if (get().status === 'calling') {
          const msg = 'Người nhận tạm thời không liên lạc được, vui lòng gọi lại sau.';
          get().stopConnectingTone();
          get().stopDialingTone();
          // Thông báo cho máy người nhận tắt màn hình đổ chuông
          const targetId = get().recipientId;
          if (targetId) {
            getSocket()?.emit('call:response', { to: targetId, response: 'cancelled' });
          }
          set({
            mediaError: msg,
            isCallFailed: true,
            ringProgress: 100, // Đảm bảo vòng tròn đã quay trọn 100%
          });
          get().speakMessage(msg);
          get().sendCallLog('missed');
          // Không tự ý resetCall() — giữ nguyên màn hình và hiện nút Gọi lại cạnh Kết thúc
        }
      }, RING_DURATION);
      set({ ringTimerId: ringTimer });
    },

    // Gọi lại khi cuộc gọi trước thất bại
    redial: async () => {
      const { recipientId, callType, conversationId, caller, currentUser } = get();
      const targetId = recipientId || caller?._id;
      const me = currentUser || useAuthenticationStore.getState().user;
      if (!targetId || !conversationId || !caller || !me) return;

      // Dọn dẹp kết nối cũ & audio
      get().localStream?.getTracks().forEach((t) => t.stop());
      get().remoteStream?.getTracks().forEach((t) => t.stop());
      get().pc?.close();
      if (get().timerId) clearInterval(get().timerId!);
      if (get().ringTimerId) clearTimeout(get().ringTimerId!);
      if (get().ringProgressId) clearInterval(get().ringProgressId!);
      get().clearReconnectTimers();

      get().stopConnectingTone();
      get().stopDialingTone();
      get().stopRingtone();
      if (_unavailableAudio) {
        _unavailableAudio.pause();
        _unavailableAudio.currentTime = 0;
        _unavailableAudio = null;
      }
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }

      set({
        localStream: null,
        remoteStream: null,
        pc: null,
        pendingOffer: null,
        iceCandidatesQueue: [],
        mediaError: null,
        isCallFailed: false,
        ringProgress: 0,
        isRinging: false,
        callDuration: 0,
      });

      await get().startCall(targetId, callType, conversationId, caller, me);
    },

    acceptCall: async () => {
      const { caller, callType, pendingOffer } = get();
      if (!caller) return;
      get().stopRingtone();
      get().clearReconnectTimers();
      set({ isConnecting: true, isInitiator: false, connectionQuality: 'good' });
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
      get().stopRingtone();
      if (caller) getSocket()?.emit('call:response', { to: caller._id, response: 'rejected' });
      setTimeout(() => get().resetCall(), 300);
    },

    endCall: () => {
      const { caller, recipientId, status, callDuration, isCallFailed } = get();
      const targetId = caller?._id || recipientId;
      if (targetId) getSocket()?.emit('call:signal', { to: targetId, signal: { type: 'hangup' } });
      if (status === 'connected' && !!recipientId) get().sendCallLog('success', callDuration);
      else if (status === 'calling' && !isCallFailed) get().sendCallLog('missed');
      get().resetCall();
    },

    sendCallLog: (result, duration) => {
      const { caller, recipientId, conversationId, callType } = get();
      const targetId = caller?._id || recipientId;
      if (!targetId || !conversationId) return;
      let content = '';
      if (result === 'success') {
        const m = Math.floor((duration || 0) / 60);
        const s = (duration || 0) % 60;
        content = `Cuộc gọi ${callType === 'video' ? 'video' : 'thoại'} (${m}:${s.toString().padStart(2, '0')})`;
      } else if (result === 'missed') {
        content = `Cuộc gọi ${callType === 'video' ? 'video' : 'thoại'} nhỡ`;
      } else {
        content = `Cuộc gọi ${callType === 'video' ? 'video' : 'thoại'} bị từ chối`;
      }
      getSocket()?.emit('send_message', {
        conversationId,
        recipientId: targetId,
        content,
        type: 'call',
      });
    },

    toggleMic: () =>
      set((state) => {
        if (state.localStream) {
          const t = state.localStream.getAudioTracks()[0];
          if (t) t.enabled = !t.enabled;
        }
        return { isMicMuted: !state.isMicMuted };
      }),

    toggleCam: () =>
      set((state) => {
        if (state.localStream) {
          const t = state.localStream.getVideoTracks()[0];
          if (t) t.enabled = !t.enabled;
        }
        return { isCamOff: !state.isCamOff };
      }),

    switchCamera: async () => {
      const { localStream, pc, callType, facingMode, isCamOff } = get();
      if (callType !== 'video' || !localStream || isCamOff) return;
      if (!navigator.mediaDevices?.getUserMedia) return;

      const nextFacing: 'user' | 'environment' =
        facingMode === 'user' ? 'environment' : 'user';

      // Dừng track camera cũ trước khi mở camera mới (bắt buộc trên nhiều máy Android/iOS)
      localStream.getVideoTracks().forEach((track) => track.stop());

      try {
        const newVideoStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: nextFacing } },
          audio: false,
        });
        const newVideoTrack = newVideoStream.getVideoTracks()[0];
        if (!newVideoTrack) return;

        // Thay thế video track trực tiếp trong RTCPeerConnection mà không cần gọi lại
        if (pc) {
          const videoSender = pc.getSenders().find((s) => s.track?.kind === 'video');
          if (videoSender) {
            await videoSender.replaceTrack(newVideoTrack);
          }
        }

        const updatedStream = new MediaStream([
          ...localStream.getAudioTracks(),
          newVideoTrack,
        ]);
        set({ localStream: updatedStream, facingMode: nextFacing });
      } catch (err) {
        console.error('[CallStore] switchCamera error:', err);
        useMessageStore.getState().error('Không thể chuyển đổi camera trên thiết bị này.');
        // Thử mở lại camera cũ để không bị đen hình
        try {
          const fallbackStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode },
            audio: false,
          });
          const fallbackTrack = fallbackStream.getVideoTracks()[0];
          if (fallbackTrack) {
            if (pc) {
              const videoSender = pc.getSenders().find((s) => s.track?.kind === 'video');
              if (videoSender) await videoSender.replaceTrack(fallbackTrack);
            }
            const restored = new MediaStream([
              ...localStream.getAudioTracks(),
              fallbackTrack,
            ]);
            set({ localStream: restored });
          }
        } catch {
          // Bỏ qua nếu không mở lại được
        }
      }
    },

    resetCall: () => {
      const { localStream, remoteStream, pc, timerId, ringTimerId, ringProgressId } = get();
      localStream?.getTracks().forEach((t) => t.stop());
      remoteStream?.getTracks().forEach((t) => t.stop());
      pc?.close();
      if (timerId) clearInterval(timerId);
      if (ringTimerId) clearTimeout(ringTimerId);
      if (ringProgressId) clearInterval(ringProgressId);
      get().clearReconnectTimers();

      get().stopConnectingTone();
      get().stopDialingTone();
      get().stopRingtone();
      if (_unavailableAudio) {
        _unavailableAudio.pause();
        _unavailableAudio.currentTime = 0;
        _unavailableAudio = null;
      }
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }

      set({
        status: 'idle',
        callType: 'voice',
        caller: null,
        recipientId: null,
        conversationId: null,
        currentUser: null,
        localStream: null,
        remoteStream: null,
        isMicMuted: false,
        isCamOff: false,
        facingMode: 'user',
        callDuration: 0,
        isConnecting: false,
        connectionQuality: 'good',
        isInitiator: false,
        mediaError: null,
        ringProgress: 0,
        isRinging: false,
        isCallFailed: false,
        pc: null,
        pendingOffer: null,
        iceCandidatesQueue: [],
        timerId: null,
        ringTimerId: null,
        ringProgressId: null,
        reconnectTimerId: null,
        iceRestartTimerId: null,
      });
    },

    initSocketListeners: () => {
      const socket = getSocket();
      if (!socket) return () => {};

      // Khi người nhận nhận được cuộc gọi:
      const onCallRequest = (data: CallRequestData) => {
        if (get().status !== 'idle') {
          socket.emit('call:response', { to: data.from, response: 'busy' });
          return;
        }
        // Phản hồi ngay cho người gọi biết máy mình đã nhận và bắt đầu đổ chuông!
        socket.emit('call:response', { to: data.from, response: 'ringing' });
        get().setIncomingCall(data.caller, data.type, data.conversationId, data.signal);
        useNotificationStore.getState().notifyIncomingCall({
          callerName: data.caller?.displayName || data.caller?.username || 'Ai đó',
          callerAvatar: data.caller?.avatarUrl,
          callType: data.type,
          conversationId: data.conversationId,
        });
      };

      // Khi người gọi nhận được phản hồi từ server / người nhận:
      const onCallResponse = async (data: CallResponseData) => {
        // 0. Phản hồi "cancelled": Người gọi đã hết thời gian chờ / hủy cuộc gọi
        if (data.response === 'cancelled') {
          if (get().status === 'incoming') {
            get().resetCall();
          }
          return;
        }

        // Bỏ qua các phản hồi muộn nếu cuộc gọi đã hết hạn hoặc không còn ở trạng thái gọi đi
        if (get().status !== 'calling' || get().isCallFailed) {
          return;
        }

        // 1. Phản hồi "ringing": Người nhận đang đổ chuông!
        if (data.response === 'ringing') {
          set({ isRinging: true });
          get().stopConnectingTone();
          get().startDialingTone(); // Chuyển sang âm tút tút chuông chờ
          return;
        }

        // 2. Phản hồi "offline": Người nhận không online
        // Tiếp tục giữ ở trạng thái "Đang kết nối..." cho đến khi vòng tròn quay đủ 100% rồi mới báo
        if (data.response === 'offline') {
          return;
        }

        // 3. Phản hồi accepted, rejected, busy
        const { ringTimerId, ringProgressId } = get();
        if (ringTimerId) {
          clearTimeout(ringTimerId);
          set({ ringTimerId: null });
        }
        if (ringProgressId) {
          clearInterval(ringProgressId);
          set({ ringProgressId: null });
        }
        get().stopConnectingTone();
        get().stopDialingTone();
        get().stopRingtone();

        if (data.response === 'accepted') {
          set({ isConnecting: true, ringProgress: 0, isCallFailed: false });
          if (get().pc && data.answer) {
            try {
              await get().pc!.setRemoteDescription(new RTCSessionDescription(data.answer));
              get().processQueuedCandidates();
            } catch (e) {
              console.error('[CallStore] onCallResponse error:', e);
            }
          }
        } else if (data.response === 'rejected') {
          const msg = 'Người nhận đã từ chối cuộc gọi.';
          if (get().recipientId) get().sendCallLog('rejected');
          set({ mediaError: msg, isCallFailed: true, ringProgress: 100 });
        } else if (data.response === 'busy') {
          const msg = 'Người nhận đang có cuộc gọi khác.';
          set({ mediaError: msg, isCallFailed: true, ringProgress: 100 });
        }
      };

      const onCallSignal = async (data: CallSignalData) => {
        if (data.signal?.type === 'hangup') {
          if (get().status === 'connected' && !!get().recipientId)
            get().sendCallLog('success', get().callDuration);
          get().resetCall();
          return;
        }
        if (data.signal.candidate) {
          const candidateInit: RTCIceCandidateInit =
            typeof data.signal.candidate === 'string'
              ? (data.signal as RTCIceCandidateInit)
              : data.signal.candidate;

          if (get().pc?.remoteDescription)
            get()
              .pc!.addIceCandidate(new RTCIceCandidate(candidateInit))
              .catch(console.error);
          else
            set((state) => ({
              iceCandidatesQueue: [...state.iceCandidatesQueue, candidateInit],
            }));
        } else if (data.signal.sdp) {
          const peer = get().pc;
          if (peer) {
            try {
              if (data.signal.type === 'answer') {
                // Bỏ qua answer lạc nhịp nếu peer không ở trạng thái chờ answer
                if (peer.signalingState !== 'have-local-offer') return;
                await peer.setRemoteDescription(
                  new RTCSessionDescription(data.signal as RTCSessionDescriptionInit),
                );
              } else if (data.signal.type === 'offer') {
                // Xử lý glare (cả 2 bên cùng gửi ICE restart offer): callee nhường offer của initiator
                if (peer.signalingState === 'have-local-offer') {
                  if (get().isInitiator) return;
                  await peer.setLocalDescription({ type: 'rollback' });
                }
                await peer.setRemoteDescription(
                  new RTCSessionDescription(data.signal as RTCSessionDescriptionInit),
                );
                const answer = await peer.createAnswer();
                await peer.setLocalDescription(answer);
                socket.emit('call:signal', { to: data.from, signal: answer });
              }
              get().processQueuedCandidates();
            } catch (e) {
              console.error('[CallStore] onCallSignal error:', e);
            }
          }
        }
      };

      // Khi Socket kết nối lại trong lúc cuộc gọi đang bị rớt mạng -> kích ICE Restart ngay
      const onSocketConnect = () => {
        const current = get();
        if (
          current.pc &&
          current.connectionQuality === 'reconnecting' &&
          !current.isCallFailed &&
          current.status !== 'idle'
        ) {
          if (current.isInitiator) {
            void current.attemptIceRestart();
          } else if (!current.iceRestartTimerId) {
            const fallbackTimer = setTimeout(() => {
              set({ iceRestartTimerId: null });
              const latest = get();
              if (latest.connectionQuality === 'reconnecting' && !latest.isCallFailed) {
                void latest.attemptIceRestart();
              }
            }, 3000);
            set({ iceRestartTimerId: fallbackTimer });
          }
        }
      };

      socket.on('call:request', onCallRequest);
      socket.on('call:response', onCallResponse);
      socket.on('call:signal', onCallSignal);
      socket.on('connect', onSocketConnect);
      return () => {
        socket.off('call:request', onCallRequest);
        socket.off('call:response', onCallResponse);
        socket.off('call:signal', onCallSignal);
        socket.off('connect', onSocketConnect);
      };
    },
  })),
);

// Quản lý Timer đếm giây khi connected (tạm dừng đếm khi đang mất mạng/kết nối lại)
useCallStore.subscribe(
  (state) => state.status,
  (status) => {
    if (status === 'connected') {
      const existing = useCallStore.getState().timerId;
      if (existing) clearInterval(existing);
      const id = setInterval(
        () =>
          useCallStore.setState((s) =>
            s.connectionQuality === 'reconnecting' || s.isCallFailed
              ? s
              : { callDuration: s.callDuration + 1 },
          ),
        1000,
      );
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
