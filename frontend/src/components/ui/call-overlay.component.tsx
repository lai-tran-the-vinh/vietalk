import { useEffect, useRef, useState, useCallback } from 'react';
import { useCallStore } from '../../stores/call.store';
import { getSocket } from '../../socket';
import { PhoneOff, Video, VideoOff, Mic, MicOff, Check, X, Loader2, RefreshCw } from 'lucide-react';
import Avatar from 'react-avatar';
import useAuthenticationStore from '../../stores/authentication.store';

const CallOverlay = () => {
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
    resetCall
  } = useCallStore();

  const currentUser = useAuthenticationStore((state) => state.user);
  const pc = useRef<RTCPeerConnection | null>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);
  const pendingOfferRef = useRef<RTCSessionDescriptionInit | null>(null);
  const iceCandidatesQueue = useRef<RTCIceCandidateInit[]>([]);
  const [isConnecting, setIsConnecting] = useState(false);
  const [callDuration, setCallDuration] = useState(0);
  const timerRef = useRef<any>(null);

  const dialingSound = useRef<HTMLAudioElement | null>(null);
  const ringtoneSound = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    dialingSound.current = new Audio('/sounds/dialing.mp3');
    dialingSound.current.loop = true;
    ringtoneSound.current = new Audio('/sounds/ringtone.mp3');
    ringtoneSound.current.loop = true;
    return () => {
      dialingSound.current?.pause();
      ringtoneSound.current?.pause();
    };
  }, []);

  const sendCallLog = useCallback((result: 'success' | 'missed' | 'rejected', duration?: number) => {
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
      type: 'call'
    });
  }, [caller?._id, recipientId, conversationId, callType]);

  const cleanupCall = useCallback(() => {
    resetCall();
    setIsConnecting(false);
    if (pc.current) {
      pc.current.close();
      pc.current = null;
    }
    pendingOfferRef.current = null;
    iceCandidatesQueue.current = [];
  }, [resetCall]);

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
    
    setTimeout(() => {
      cleanupCall();
    }, 300);
  }, [status, caller?._id, recipientId, cleanupCall, callDuration, sendCallLog]);

  const processQueuedCandidates = useCallback(() => {
    if (pc.current && pc.current.remoteDescription) {
      iceCandidatesQueue.current.forEach((candidate) => {
        pc.current?.addIceCandidate(new RTCIceCandidate(candidate)).catch(e => console.error(e));
      });
      iceCandidatesQueue.current = [];
    }
  }, []);

  const createPeerConnection = useCallback((targetId: string, stream: MediaStream) => {
    const peer = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
    });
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
  }, [status, setIncomingCall, cleanupCall, sendCallLog, callDuration, processQueuedCandidates, recipientId, currentUser, conversationId]);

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

  return (
    <div className="fixed! inset-0! z-9999! flex! flex-col! items-center! justify-between! bg-gray-900! overflow-hidden! animate-in! fade-in! duration-500!">
      {/* Background mờ (Ảnh avatar phóng lớn) */}
      <div className="absolute! inset-0! z-0!">
        {caller?.avatarUrl ? (
          <img src={caller.avatarUrl} className="w-full! h-full! object-cover! blur-3xl! opacity-40! scale-125!" alt="bg" />
        ) : (
          <div className="w-full! h-full! bg-linear-to-b! from-primary/30! to-gray-900!" />
        )}
        <div className="absolute! inset-0! bg-black/40!" />
      </div>

      {/* Nội dung Video (Nếu có) */}
      {status === 'connected' && callType === 'video' && (
        <div className="absolute! inset-0! z-10! bg-black!">
          <video 
            ref={isSwapped ? localVideoRef : remoteVideoRef} 
            autoPlay 
            playsInline 
            muted={isSwapped}
            className={`w-full! h-full! object-cover! ${isSwapped ? 'mirror!' : ''}`} 
          />
          <div 
            onClick={() => setIsSwapped(!isSwapped)}
            className="absolute! top-20! right-20! w-100! h-150! md:w-160! md:h-240! bg-black! rounded-2xl! overflow-hidden! border-2! border-white/20! shadow-2xl! cursor-pointer! hover:scale-105! transition-transform! z-30!"
          >
            <video 
              ref={isSwapped ? remoteVideoRef : localVideoRef} 
              autoPlay 
              playsInline 
              muted={!isSwapped}
              className={`w-full! h-full! object-cover! ${!isSwapped ? 'mirror!' : ''}`} 
            />
          </div>
        </div>
      )}

      {/* Thông tin người gọi / Thông báo lỗi */}
      <div className="relative! z-20! pt-80! md:pt-120! flex! flex-col! items-center! w-full! px-20!">
        <div className="relative! mb-40!">
          {/* Hiệu ứng Pulse khi đang chờ */}
          {(status === 'calling' || status === 'incoming' || isConnecting) && status !== 'connected' && (
            <div className="absolute! inset-0! rounded-full! animate-ping! bg-primary/40! scale-150!" />
          )}
          <Avatar 
            src={caller?.avatarUrl} 
            name={caller?.displayName} 
            size={status === 'connected' && callType === 'video' ? "80" : "160"} 
            round={true} 
            className="shadow-2xl! border-4! border-white/20! relative! z-10!" 
          />
        </div>

        <div className="text-center! space-y-2!">
          <h2 className="text-3xl! md:text-4xl! font-bold! text-white! drop-shadow-lg!">{caller?.displayName || 'Người dùng'}</h2>
          <div className="flex! items-center! justify-center! gap-2!">
            {(status === 'calling' || isConnecting) && status !== 'connected' && <Loader2 className="w-5! h-5! animate-spin! text-primary!" />}
            <p className={`${mediaError ? 'text-red-400!' : 'text-white/80!'} font-medium! text-lg! drop-shadow-md!`}>
              {mediaError || (
                <>
                  {status === 'incoming' && !isConnecting && 'Cuộc gọi đến...'}
                  {status === 'calling' && 'Đang đổ chuông...'}
                  {isConnecting && status !== 'connected' && 'Đang kết nối...'}
                  {status === 'connected' && `${Math.floor(callDuration / 60)}:${(callDuration % 60).toString().padStart(2, '0')}`}
                </>
              )}
            </p>
          </div>
        </div>
      </div>

      <audio ref={remoteAudioRef} autoPlay playsInline />

      {/* Bảng điều khiển (Control Bar) */}
      <div className="relative! z-30! pb-60! md:pb-100! w-full! flex! flex-col! items-center! gap-40!">
        <div className="flex! items-center! justify-center! gap-30! md:gap-40!">
          {status === 'incoming' && !isConnecting ? (
            <>
              <div className="flex! flex-col! items-center! gap-3!">
                <button onClick={rejectCall} className="w-72! h-72! rounded-full! bg-red-500! flex! items-center! justify-center! text-white! hover:bg-red-600! transition-all! active:scale-90! cursor-pointer! shadow-xl!">
                  <X size={36} strokeWidth={2.5} />
                </button>
                <span className="text-white! text-sm! font-medium!">Từ chối</span>
              </div>
              <div className="flex! flex-col! items-center! gap-3!">
                <button onClick={acceptCall} className="w-72! h-72! rounded-full! bg-primary! flex! items-center! justify-center! text-white! hover:bg-primary/90! transition-all! active:scale-90! cursor-pointer! shadow-xl!">
                  <Check size={36} strokeWidth={2.5} />
                </button>
                <span className="text-white! text-sm! font-medium!">Chấp nhận</span>
              </div>
            </>
          ) : (
            <div className="bg-white/10! backdrop-blur-xl! p-20! md:p-24! rounded-[40px]! border! border-white/20! flex! items-center! gap-24! md:gap-32! shadow-2xl!">
              <button onClick={toggleMic} className={`w-56! h-56! rounded-full! flex! items-center! justify-center! transition-all! cursor-pointer! ${isMicMuted ? 'bg-red-500! text-white!' : 'bg-white/15! text-white! hover:bg-white/25!'}`}>
                {isMicMuted ? <MicOff size={24} /> : <Mic size={24} />}
              </button>
              
              {callType === 'video' && (
                <>
                  <button onClick={toggleCam} className={`w-56! h-56! rounded-full! flex! items-center! justify-center! transition-all! cursor-pointer! ${isCamOff ? 'bg-red-500! text-white!' : 'bg-white/15! text-white! hover:bg-white/25!'}`}>
                    {isCamOff ? <VideoOff size={24} /> : <Video size={24} />}
                  </button>
                  {status === 'connected' && (
                    <button onClick={() => setIsSwapped(!isSwapped)} className="w-56! h-56! rounded-full! bg-white/15! text-white! flex! items-center! justify-center! hover:bg-white/25! transition-all! cursor-pointer!">
                      <RefreshCw size={24} />
                    </button>
                  )}
                </>
              )}

              <button onClick={endCall} className="w-64! h-64! rounded-full! bg-red-500! flex! items-center! justify-center! text-white! hover:bg-red-600! transition-all! active:scale-90! cursor-pointer! shadow-xl!">
                <PhoneOff size={32} strokeWidth={2.5} />
              </button>
            </div>
          )}
        </div>
      </div>

      <style dangerouslySetInnerHTML={{ __html: `
        .mirror { transform: scaleX(-1); }
        @keyframes pulse-custom {
          0% { transform: scale(1); opacity: 0.5; }
          100% { transform: scale(2); opacity: 0; }
        }
      ` }} />
    </div>
  );
};

export default CallOverlay;
