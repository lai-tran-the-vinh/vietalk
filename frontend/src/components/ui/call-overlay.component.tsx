import { useEffect, useRef, useState } from 'react';
import { useCallStore } from '../../stores/call.store';
import { Video, VideoOff, Mic, MicOff, Check, X, RefreshCw, Phone } from 'lucide-react';
import Avatar from 'react-avatar';

const CallOverlay = () => {
  const {
    status,
    callType,
    caller,
    localStream,
    remoteStream,
    isMicMuted,
    isCamOff,
    callDuration,
    isConnecting,
    mediaError,
    acceptCall,
    rejectCall,
    endCall,
    toggleMic,
    toggleCam,
  } = useCallStore();

  const [isSwapped, setIsSwapped] = useState(false);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);
  const dialingSound = useRef<HTMLAudioElement | null>(null);
  const ringtoneSound = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    dialingSound.current = new Audio('/sounds/dialing.mp3');
    dialingSound.current.loop = true;
    ringtoneSound.current = new Audio('/sounds/ringtone.mp3');
    ringtoneSound.current.loop = true;
  }, []);

  useEffect(() => {
    if (status === 'calling') dialingSound.current?.play().catch(() => {});
    else if (status === 'incoming' && !isConnecting) ringtoneSound.current?.play().catch(() => {});
    else {
      dialingSound.current?.pause();
      ringtoneSound.current?.pause();
    }
  }, [status, isConnecting]);

  useEffect(() => {
    if (status === 'connected') {
      if (callType === 'video') {
        const bigVideo = isSwapped ? localVideoRef : remoteVideoRef;
        const smallVideo = isSwapped ? remoteVideoRef : localVideoRef;
        if (bigVideo.current) bigVideo.current.srcObject = isSwapped ? localStream : remoteStream;
        if (smallVideo.current)
          smallVideo.current.srcObject = isSwapped ? remoteStream : localStream;
      } else {
        if (remoteAudioRef.current) remoteAudioRef.current.srcObject = remoteStream;
      }
    }
  }, [status, callType, isSwapped, localStream, remoteStream]);

  if (status === 'idle') return null;

  const isFullScreenVideo = status === 'connected' && callType === 'video';

  return (
    <div className="fixed! inset-0! z-9999! flex! flex-col! items-center! justify-between! bg-primary! overflow-hidden! animate-in! fade-in! duration-500!">
      {/* Background "Zalo Signature" - Sạch sẽ & Sang trọng */}
      <div className="absolute! inset-0! z-0! overflow-hidden!">
        {/* Lớp Gradient mịn màng chuẩn Zalo */}
        <div className="absolute! inset-0! bg-linear-to-b! from-white/10! via-transparent! to-black/20!" />

        {/* Hiệu ứng Blobs mờ tạo độ sâu không gian */}
        <div className="absolute! -top-[10%]! -right-[10%]! w-[70%]! h-[50%]! bg-white/15! rounded-full! blur-[120px]!" />
        <div className="absolute! bottom-[10%]! -left-[10%]! w-[60%]! h-[50%]! bg-black/10! rounded-full! blur-[100px]!" />

        {caller?.avatarUrl && (
          <div className="absolute! inset-0! opacity-10! blur-3xl! scale-150!">
            <img
              src={caller.avatarUrl}
              className="w-full! h-full! object-cover!"
              alt="bg-zalo-clean"
            />
          </div>
        )}
      </div>

      {/* Nội dung Video */}
      {isFullScreenVideo && (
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
            className="absolute! top-20! right-20! w-100! h-140! md:w-160! md:h-240! bg-gray-950! rounded-2xl! overflow-hidden! border! border-white/20! cursor-pointer! hover:scale-105! transition-transform! z-30!"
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

      {/* Thông tin người dùng (Avatar & Sóng Rung Chuẩn Zalo) */}
      <div className="relative! z-20! pt-100! md:pt-140! flex! flex-col! items-center! w-full! px-20!">
        <div className="relative! mb-32!">
          {/* Hiệu ứng Sóng rung đa tầng tỏa ra từ sau Avatar */}
          {(status === 'calling' || status === 'incoming' || status === 'connected') && (
            <>
              <div className="absolute! inset-0! rounded-full! bg-white/20! animate-ping-slow!" />
              <div className="absolute! inset-0! rounded-full! bg-white/15! animate-ping-slower!" />
            </>
          )}
          <Avatar
            src={caller?.avatarUrl}
            name={caller?.displayName}
            size={isFullScreenVideo ? '80' : '130'}
            round={true}
            className="relative! z-10!"
          />
        </div>

        <div className="text-center! space-y-2!">
          <span className="text-3xl! md:text-3xl! text-white!">
            {caller?.displayName || 'Người dùng'}
          </span>
          <div className="flex! items-center! justify-center! h-30!">
            <p
              className={`${mediaError ? 'text-red-200!' : 'text-white!'} text-base! md:text-lg! font-inter!`}
            >
              {mediaError || (
                <>
                  {status === 'incoming' && !isConnecting && 'Đang gọi đến...'}
                  {status === 'calling' && 'Đang đổ chuông...'}
                  {isConnecting && status !== 'connected' && 'Đang kết nối...'}
                  {status === 'connected' &&
                    `${Math.floor(callDuration / 60)}:${(callDuration % 60).toString().padStart(2, '0')}`}
                </>
              )}
            </p>
          </div>
        </div>
      </div>

      <audio ref={remoteAudioRef} autoPlay playsInline />

      {/* Điều khiển (Sạch sẽ & Phẳng) */}
      <div className="relative! z-30! pb-80! md:pb-120! w-full! flex! flex-col! items-center!">
        <div className="flex! items-center! justify-center! gap-32! md:gap-40!">
          {status === 'incoming' && !isConnecting ? (
            <>
              <div className="flex! flex-col! items-center! gap-4!">
                <button
                  onClick={rejectCall}
                  className="w-64! h-64! rounded-full! bg-red-500! flex! items-center! justify-center! text-white! hover:bg-red-600! transition-all! active:scale-90! cursor-pointer! border! border-white/10!"
                >
                  <X size={28} strokeWidth={2.5} />
                </button>
                <span className="text-white/70! text-sm! font-normal!">Từ chối</span>
              </div>
              <div className="flex! flex-col! items-center! gap-4!">
                <button
                  onClick={acceptCall}
                  className="w-64! h-64! rounded-full! bg-white! flex! items-center! justify-center! text-primary! hover:bg-white/90! transition-all! active:scale-90! cursor-pointer!"
                >
                  <Check size={28} strokeWidth={2.5} />
                </button>
                <span className="text-white/70! text-sm! font-normal!">Chấp nhận</span>
              </div>
            </>
          ) : (
            <div
              className={`p-16! rounded-full! flex! items-center! gap-20! md:gap-24! border! border-white/20! ${isFullScreenVideo ? 'bg-black/30! backdrop-blur-xl!' : 'bg-white/10! backdrop-blur-lg!'}`}
            >
              <button
                onClick={toggleMic}
                className={`w-60! h-60! rounded-full! flex! items-center! justify-center! transition-all! cursor-pointer! border! ${isMicMuted ? 'bg-red-500! border-red-500! text-white!' : 'bg-white/10! border-white/30! text-white! hover:bg-white/20!'}`}
              >
                {isMicMuted ? <MicOff size={24} /> : <Mic size={24} />}
              </button>

              {callType === 'video' && (
                <>
                  <button
                    onClick={toggleCam}
                    className={`w-60! h-60! rounded-full! flex! items-center! justify-center! transition-all! cursor-pointer! border! ${isCamOff ? 'bg-red-500! border-red-500! text-white!' : 'bg-white/10! border-white/30! text-white! hover:bg-white/20!'}`}
                  >
                    {isCamOff ? <VideoOff size={24} /> : <Video size={24} />}
                  </button>
                  {status === 'connected' && (
                    <button
                      onClick={() => setIsSwapped(!isSwapped)}
                      className="w-60! h-60! rounded-full! flex! items-center! justify-center! transition-all! cursor-pointer! border! bg-white/10! border-white/30! text-white! hover:bg-white/20!"
                    >
                      <RefreshCw size={24} />
                    </button>
                  )}
                </>
              )}

              <button
                onClick={endCall}
                className="w-60! h-60! rounded-full! bg-red-500! flex! items-center! justify-center! text-white! hover:bg-red-600! transition-all! active:scale-90! cursor-pointer! border! border-white/10!"
              >
                <Phone size={28} fill="#fff" strokeWidth={0} />
              </button>
            </div>
          )}
        </div>
      </div>

      <style
        dangerouslySetInnerHTML={{
          __html: `
        .mirror { transform: scaleX(-1); }
        @keyframes ping-slow {
          0% { transform: scale(1); opacity: 0.8; }
          100% { transform: scale(2); opacity: 0; }
        }
        @keyframes ping-slower {
          0% { transform: scale(1); opacity: 0.6; }
          100% { transform: scale(2.8); opacity: 0; }
        }
        .animate-ping-slow {
          animation: ping-slow 3s cubic-bezier(0, 0, 0.2, 1) infinite;
        }
        .animate-ping-slower {
          animation: ping-slower 4s cubic-bezier(0, 0, 0.2, 1) infinite;
        }
      `,
        }}
      />
    </div>
  );
};

export default CallOverlay;
