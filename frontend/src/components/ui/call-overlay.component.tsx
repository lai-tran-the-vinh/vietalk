import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useCallStore } from '../../stores/call.store';
import { getSocket } from '../../socket';
import { PhoneOff, Video, VideoOff, Mic, MicOff, Check, X, Loader2, RefreshCw } from 'lucide-react';
import Avatar from 'react-avatar';
import useAuthenticationStore from '../../stores/authentication.store';

const ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
    { urls: 'stun:stun4.l.google.com:19302' },
  ],
};

const CallOverlay: React.FC = () => {
  const {
    status,
    callType,
    caller,
    recipientId,
    conversationId,
    localStream,
    remoteStream,
    isMicMuted,
    isCamOff,
    setIncomingCall,
    setConnected,
    setLocalStream,
    toggleMic,
    toggleCam,
    resetCall,
  } = useCallStore();

  const currentUser = useAuthenticationStore((state: any) => state.user);
  const pc = useRef<RTCPeerConnection | null>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);
  
  const dialingSound = useRef<HTMLAudioElement | null>(null);
  const ringtoneSound = useRef<HTMLAudioElement | null>(null);

  const [callDuration, setCallDuration] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pendingOfferRef = useRef<RTCSessionDescriptionInit | null>(null);
  const iceCandidatesQueue = useRef<RTCIceCandidateInit[]>([]);
  const [isConnecting, setIsConnecting] = useState(false);

  // Initialize sounds
  useEffect(() => {
    dialingSound.current = new Audio('https://assets.mixkit.co/active_storage/sfx/2358/2358-preview.mp3');
    dialingSound.current.loop = true;
    ringtoneSound.current = new Audio('https://assets.mixkit.co/active_storage/sfx/1359/1359-preview.mp3');
    ringtoneSound.current.loop = true;
    return () => {
      dialingSound.current?.pause();
      ringtoneSound.current?.pause();
    };
  }, []);

  const cleanupCall = useCallback(() => {
    console.log('[CallOverlay] Cleaning up call');
    dialingSound.current?.pause();
    ringtoneSound.current?.pause();
    if (pc.current) {
      pc.current.close();
      pc.current = null;
    }
    iceCandidatesQueue.current = [];
    pendingOfferRef.current = null;
    setIsConnecting(false);
    resetCall();
  }, [resetCall]);

  const sendCallLog = useCallback((type: 'success' | 'missed' | 'rejected', duration?: number) => {
    const targetConversationId = conversationId;
    const targetRecipientId = caller?._id || recipientId; // Lấy bất cứ ID nào khả dụng

    if (!targetConversationId || !targetRecipientId) {
      console.warn('[CallOverlay] Missing conversationId or recipientId for log');
      return;
    }

    let content = '';
    const typeStr = callType === 'video' ? 'video' : 'thoại';

    if (type === 'success' && duration !== undefined) {
      const mins = Math.floor(duration / 60);
      const secs = duration % 60;
      content = `Cuộc gọi ${typeStr} (${mins}:${secs.toString().padStart(2, '0')})`;
    } else if (type === 'missed') {
      content = `Cuộc gọi ${typeStr} nhỡ`;
    } else if (type === 'rejected') {
      content = `Cuộc gọi ${typeStr} bị từ chối`;
    }

    console.log('[CallOverlay] Sending call log:', content);
    getSocket()?.emit('send_message', {
      recipientId: targetRecipientId,
      conversationId: targetConversationId,
      content: content,
      type: 'call',
      tempId: `call_${Date.now()}`
    });
  }, [conversationId, caller?._id, recipientId, callType]);

  const endCall = useCallback(() => {
    const targetId = caller?._id || recipientId;
    if (targetId) {
      getSocket()?.emit('call:signal', { to: targetId, signal: { type: 'hangup' } });
    }

    if (status === 'connected' && !!recipientId) {
      sendCallLog('success', callDuration);
    } else if (status === 'calling') {
      sendCallLog('missed');
    }

    // Delay một chút để đảm bảo socket kịp gửi tin nhắn trước khi component bị unmount
    setTimeout(() => {
      cleanupCall();
    }, 300);
  }, [status, caller?._id, recipientId, callDuration, sendCallLog, cleanupCall]);

  const processQueuedCandidates = useCallback(async () => {
    if (!pc.current || !pc.current.remoteDescription) return;
    while (iceCandidatesQueue.current.length > 0) {
      const candidate = iceCandidatesQueue.current.shift();
      if (candidate) {
        try { await pc.current.addIceCandidate(new RTCIceCandidate(candidate)); } catch (e) {}
      }
    }
  }, []);

  const createPeerConnection = useCallback((targetId: string, stream: MediaStream) => {
    if (pc.current) pc.current.close();
    const peer = new RTCPeerConnection(ICE_SERVERS);
    stream.getTracks().forEach((track) => peer.addTrack(track, stream));
    peer.ontrack = (event) => {
      if (event.streams && event.streams[0]) {
        setIsConnecting(false);
        setConnected(event.streams[0]);
      }
    };
    peer.onicecandidate = (event) => {
      if (event.candidate) getSocket()?.emit('call:signal', { to: targetId, signal: event.candidate });
    };
    peer.oniceconnectionstatechange = () => {
        if (peer.iceConnectionState === 'connected' || peer.iceConnectionState === 'completed') setIsConnecting(false);
    };
    pc.current = peer;
    return peer;
  }, [setConnected]);

  const [mediaError, setMediaError] = useState<string | null>(null);

  const setupMedia = async (type: 'voice' | 'video') => {
    try {
      setMediaError(null);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: type === 'video' });
      setLocalStream(stream);
      return stream;
    } catch (err: any) { 
      console.error('[CallOverlay] setupMedia error:', err);
      if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
        setMediaError('Camera hoặc Micro đang bị ứng dụng khác sử dụng.');
      } else if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setMediaError('Bạn đã chặn quyền truy cập Camera/Micro.');
      } else {
        setMediaError('Không thể truy cập Camera/Micro.');
      }
      return null; 
    }
  };

  const acceptCall = async () => {
    if (!caller) return;
    setIsConnecting(true);
    try {
      const stream = await setupMedia(callType);
      if (!stream) { 
        console.error('[CallOverlay] Failed to get media stream during acceptance');
        setIsConnecting(false);
        // Không cleanup ngay để người dùng thấy lỗi
        return; 
      }
      const peer = createPeerConnection(caller._id, stream);
      const initialOffer = pendingOfferRef.current;
      if (initialOffer) {
        await peer.setRemoteDescription(new RTCSessionDescription(initialOffer));
        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);
        getSocket()?.emit('call:response', { to: caller._id, response: 'accepted', answer: answer });
        processQueuedCandidates();
      }
    } catch (err) { 
      console.error('[CallOverlay] acceptCall error:', err);
      cleanupCall(); 
    }
  };

  const rejectCall = () => {
    if (caller) {
      getSocket()?.emit('call:response', { to: caller._id, response: 'rejected' });
    }
    setTimeout(() => {
      cleanupCall();
    }, 300);
  };

  useEffect(() => {
    if (status === 'calling') dialingSound.current?.play().catch(() => {});
    else if (status === 'incoming' && !isConnecting) ringtoneSound.current?.play().catch(() => {});
    else { dialingSound.current?.pause(); ringtoneSound.current?.pause(); }
  }, [status, isConnecting]);

  useEffect(() => {
    if (status === 'calling' && recipientId && !pc.current) {
      const initCall = async () => {
        const stream = await setupMedia(callType);
        if (!stream) { cleanupCall(); return; }
        const peer = createPeerConnection(recipientId, stream);
        const offer = await peer.createOffer();
        await peer.setLocalDescription(offer);
        getSocket()?.emit('call:request', { to: recipientId, caller: currentUser, type: callType, conversationId: conversationId, signal: offer });
      };
      initCall();
    }
  }, [status, recipientId, callType, currentUser, conversationId, createPeerConnection, cleanupCall]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    const handleCallRequest = (data: any) => {
      console.log('[CallOverlay] Received call:request from:', data.from);
      if (status !== 'idle') { 
        console.log('[CallOverlay] Busy, rejecting call');
        socket.emit('call:response', { to: data.from, response: 'busy' }); 
        return; 
      }
      setIncomingCall(data.caller, data.type, data.conversationId);
      if (data.signal) {
        console.log('[CallOverlay] Received initial offer in request');
        pendingOfferRef.current = data.signal;
      }
    };

    const handleCallResponse = async (data: any) => {
      console.log('[CallOverlay] Received call:response:', data.response);
      if (data.response === 'accepted') {
        setIsConnecting(true);
        if (pc.current && data.answer) {
          try {
            console.log('[CallOverlay] Setting remote description (answer)');
            await pc.current.setRemoteDescription(new RTCSessionDescription(data.answer));
            processQueuedCandidates();
          } catch (e) {
            console.error('[CallOverlay] Error setting remote description:', e);
          }
        }
      } else {
        console.log('[CallOverlay] Call not accepted, reason:', data.response);
        if (data.response === 'rejected' && !!recipientId) {
          sendCallLog('rejected');
        }
        setTimeout(() => {
          cleanupCall();
        }, 300);
      }
    };

    const handleCallSignal = async (data: any) => {
      if (data.signal?.type === 'hangup') {
        console.log('[CallOverlay] Received hangup signal');
        if (status === 'connected' && !!recipientId) sendCallLog('success', callDuration);
        setTimeout(() => {
          cleanupCall();
        }, 300);
        return;
      }
      if (data.signal.candidate) {
        if (pc.current && pc.current.remoteDescription) {
          try { 
            await pc.current.addIceCandidate(new RTCIceCandidate(data.signal)); 
          } catch (e) { console.error('[CallOverlay] Error adding candidate:', e); }
        } else { 
          iceCandidatesQueue.current.push(data.signal); 
        }
      } else if (data.signal.sdp) {
         console.log('[CallOverlay] Received SDP signal:', data.signal.type);
         if (pc.current) {
            try {
              await pc.current.setRemoteDescription(new RTCSessionDescription(data.signal));
              if (data.signal.type === 'offer') {
                const answer = await pc.current.createAnswer();
                await pc.current.setLocalDescription(answer);
                console.log('[CallOverlay] Sending answer back to:', data.from);
                socket.emit('call:signal', { to: data.from, signal: answer });
              }
              processQueuedCandidates();
            } catch (e) {
              console.error('[CallOverlay] Error handling SDP signal:', e);
            }
         }
      }
    };
    socket.on('call:request', handleCallRequest);
    socket.on('call:response', handleCallResponse);
    socket.on('call:signal', handleCallSignal);
    return () => {
      socket.off('call:request', handleCallRequest);
      socket.off('call:response', handleCallResponse);
      socket.off('call:signal', handleCallSignal);
    };
  }, [status, setIncomingCall, cleanupCall, sendCallLog, callDuration, processQueuedCandidates]);

  useEffect(() => {
    if (status === 'connected') timerRef.current = setInterval(() => setCallDuration((prev) => prev + 1), 1000);
    else { if (timerRef.current) clearInterval(timerRef.current); if (status === 'idle') setCallDuration(0); }
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [status]);

  const [isSwapped, setIsSwapped] = useState(false);

  useEffect(() => { 
    if (status === 'connected') {
      if (isSwapped) {
        if (remoteVideoRef.current && remoteStream) remoteVideoRef.current.srcObject = remoteStream;
        if (localVideoRef.current && localStream) localVideoRef.current.srcObject = localStream;
      } else {
        if (remoteVideoRef.current && remoteStream) remoteVideoRef.current.srcObject = remoteStream;
        if (localVideoRef.current && localStream) localVideoRef.current.srcObject = localStream;
      }
    }
  }, [localStream, remoteStream, status, isSwapped, callType]);

  if (status === 'idle') return null;

  const isFullScreen = status === 'connected' && callType === 'video';

  return (
    <div className="fixed! inset-0! z-9999! flex! items-center! justify-center! bg-black/80! backdrop-blur-md! animate-in! fade-in! duration-300!">
      <div className={`relative! transition-all! duration-500! ${isFullScreen ? 'w-full! h-full!' : 'w-full! max-w-360! bg-white! rounded-[32px]! shadow-2xl! p-30! flex! flex-col! items-center!'} overflow-hidden!`}>
        
        {/* Nội dung khi đang kết nối Video */}
        {isFullScreen ? (
          <div className="absolute! inset-0! bg-gray-900!">
            {/* Video chính (Lớn) */}
            <video 
              ref={isSwapped ? localVideoRef : remoteVideoRef} 
              autoPlay 
              playsInline 
              muted={isSwapped}
              className={`w-full! h-full! object-cover! ${isSwapped ? 'mirror!' : ''}`} 
            />

            {/* Video phụ (Nhỏ - PiP) */}
            <div 
              onClick={() => setIsSwapped(!isSwapped)}
              className="absolute! top-20! right-20! w-100! h-150! md:w-150! md:h-220! bg-black! rounded-2xl! overflow-hidden! border-2! border-white/30! shadow-2xl! cursor-pointer! hover:scale-105! transition-transform! z-20!"
            >
              <video 
                ref={isSwapped ? remoteVideoRef : localVideoRef} 
                autoPlay 
                playsInline 
                muted={!isSwapped}
                className={`w-full! h-full! object-cover! ${!isSwapped ? 'mirror!' : ''}`} 
              />
            </div>

            {/* Thông tin người gọi (Floating Header) */}
            <div className="absolute! top-40! left-0! right-0! flex! flex-col! items-center! pointer-events-none! z-10!">
              <h2 className="text-white! text-xl! font-bold! drop-shadow-md! mb-1!">{caller?.displayName || 'Người dùng'}</h2>
              <p className="text-white/80! text-sm! font-medium! drop-shadow-md!">
                {Math.floor(callDuration / 60)}:{(callDuration % 60).toString().padStart(2, '0')}
              </p>
            </div>
          </div>
        ) : (
          /* Giao diện Card (Cho Voice Call hoặc lúc đang chờ) */
          <div className="flex! flex-col! items-center! w-full!">
            <div className="flex! flex-col! items-center! gap-4! mb-30! w-full!">
              <div className="relative!">
                <Avatar src={caller?.avatarUrl} name={caller?.displayName} size="100" round={true} className="shadow-lg! border-4! border-white!" />
              </div>
              <div className="text-center!">
                <h2 className="text-2xl! font-bold! text-gray-800! mb-2!">{caller?.displayName || 'Người dùng'}</h2>
                <div className="flex! items-center! justify-center! gap-2!">
                  {(status === 'calling' || isConnecting) && status !== 'connected' && <Loader2 className="w-5! h-5! animate-spin! text-primary!" />}
                  <p className={`${mediaError ? 'text-red-500!' : 'text-primary!'} font-semibold! text-base!`}>
                    {mediaError || (
                      <>
                        {status === 'incoming' && !isConnecting && 'Đang gọi đến...'}
                        {status === 'calling' && 'Đang đổ chuông...'}
                        {isConnecting && status !== 'connected' && 'Đang kết nối...'}
                        {status === 'connected' && `${Math.floor(callDuration / 60)}:${(callDuration % 60).toString().padStart(2, '0')}`}
                      </>
                    )}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        <audio ref={remoteAudioRef} autoPlay playsInline />

        {/* Bảng điều khiển (Control Bar) */}
        <div className={`${isFullScreen ? 'absolute! bottom-40! left-0! right-0! z-30!' : 'w-full! mt-10!'} flex! items-center! justify-center! gap-20!`}>
          {status === 'incoming' && !isConnecting ? (
            <>
              <button onClick={rejectCall} className="w-60! h-60! rounded-full! bg-red-500! flex! items-center! justify-center! text-white! hover:bg-red-600! transition-all! active:scale-90! cursor-pointer! shadow-lg!">
                <X size={30} strokeWidth={2.5} />
              </button>
              <button onClick={acceptCall} className="w-60! h-60! rounded-full! bg-primary! flex! items-center! justify-center! text-white! hover:bg-primary/90! transition-all! active:scale-90! cursor-pointer! shadow-lg!">
                <Check size={30} strokeWidth={2.5} />
              </button>
            </>
          ) : (
            <div className={`flex! items-center! justify-center! gap-16! ${isFullScreen ? 'bg-black/20! backdrop-blur-md! p-16! rounded-full! border! border-white/20!' : ''}`}>
              <button onClick={toggleMic} className={`w-50! h-50! rounded-full! flex! items-center! justify-center! transition-colors! cursor-pointer! ${isMicMuted ? 'bg-red-500! text-white!' : isFullScreen ? 'bg-white/20! text-white! hover:bg-white/30!' : 'bg-gray-100! text-gray-600! hover:bg-gray-200!'}`}>
                {isMicMuted ? <MicOff size={22} /> : <Mic size={22} />}
              </button>
              
              {callType === 'video' && (
                <>
                  <button onClick={toggleCam} className={`w-50! h-50! rounded-full! flex! items-center! justify-center! transition-colors! cursor-pointer! ${isCamOff ? 'bg-red-500! text-white!' : isFullScreen ? 'bg-white/20! text-white! hover:bg-white/30!' : 'bg-gray-100! text-gray-600! hover:bg-gray-200!'}`}>
                    {isCamOff ? <VideoOff size={22} /> : <Video size={22} />}
                  </button>
                  {isFullScreen && (
                    <button onClick={() => setIsSwapped(!isSwapped)} className="w-50! h-50! rounded-full! bg-white/20! text-white! flex! items-center! justify-center! hover:bg-white/30! transition-colors! cursor-pointer!">
                      <RefreshCw size={22} />
                    </button>
                  )}
                </>
              )}

              <button onClick={endCall} className="w-60! h-60! rounded-full! bg-red-500! flex! items-center! justify-center! text-white! hover:bg-red-600! transition-all! active:scale-90! cursor-pointer! shadow-lg!">
                <PhoneOff size={30} strokeWidth={2.5} />
              </button>
            </div>
          )}
        </div>
      </div>
      <style dangerouslySetInnerHTML={{ __html: `.mirror { transform: scaleX(-1); }` }} />
    </div>
  );
};

export default CallOverlay;
