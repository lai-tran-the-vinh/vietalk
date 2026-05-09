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
    <div className="fixed! font-sf! inset-0! z-9999! flex! flex-col! items-center! justify-between! bg-gray-200! overflow-hidden! animate-in! fade-in! duration-500!">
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

      {/* Thời gian cuộc gọi (Giữa phía trên khi đã kết nối) */}
      {status === 'connected' && (
        <div className="absolute! top-40! left-1/2! -translate-x-1/2! z-40! bg-black/20! backdrop-blur-md! px-16! py-6! rounded-full! border! border-white/10!">
          <p className="text-white! text-sm! font-medium! tabular-nums!">
            {Math.floor(callDuration / 60)}:{(callDuration % 60).toString().padStart(2, '0')}
          </p>
        </div>
      )}

      {/* Thông tin người dùng (Avatar & Trạng thái - Chỉ hiện khi chưa kết nối) */}
      {status !== 'connected' && (
        <div className="relative! z-20! pt-100! md:pt-140! flex! flex-col! items-center! w-full! px-20!">
          <div className="relative! mb-32!">
            <Avatar
              src={caller?.avatarUrl}
              name={caller?.displayName}
              size="100"
              round={true}
              className="relative! z-10!"
            />
          </div>

          <div className="text-center! space-y-2!">
            <span className="text-2xl! md:text-3xl! text-slate-900!">
              {caller?.displayName || 'Người dùng'}
            </span>
            <div className="flex! items-center! justify-center! h-30!">
              <p
                className={`${mediaError ? 'text-red-500!' : 'text-slate-500!'} text-base! md:text-lg!`}
              >
                {mediaError || (
                  <>
                    {status === 'incoming' && !isConnecting && 'Đang gọi đến...'}
                    {status === 'calling' && 'Đang đổ chuông...'}
                    {isConnecting && 'Đang kết nối...'}
                  </>
                )}
              </p>
            </div>
          </div>
        </div>
      )}

      <audio ref={remoteAudioRef} autoPlay playsInline />

      {/* Điều khiển */}
      <div
        className={`absolute! bottom-0! left-0! right-0! z-30! ${status === 'connected' ? 'pb-40! md:pb-60!' : 'pb-80! md:pb-120!'} flex! flex-col! items-center!`}
      >
        <div className="flex! items-center! justify-center! gap-32! md:gap-40!">
          {status === 'incoming' && !isConnecting ? (
            <>
              <div className="flex! flex-col! items-center! gap-4!">
                <button
                  onClick={rejectCall}
                  className="w-64! h-64! rounded-full! bg-red-500! flex! items-center! justify-center! text-white! hover:bg-red-600! transition-all! active:scale-90! cursor-pointer! shadow-md!"
                >
                  <X size={28} strokeWidth={2.5} />
                </button>
                <span className="text-slate-600! text-sm! font-medium!">Từ chối</span>
              </div>
              <div className="flex! flex-col! items-center! gap-4!">
                <button
                  onClick={acceptCall}
                  className="w-64! h-64! rounded-full! bg-primary! flex! items-center! justify-center! text-white! hover:bg-primary/90! transition-all! active:scale-90! cursor-pointer! shadow-md!"
                >
                  <Check size={28} strokeWidth={2.5} />
                </button>
                <span className="text-slate-600! text-sm! font-medium!">Chấp nhận</span>
              </div>
            </>
          ) : (
            <div
              className={`p-16! rounded-3xl! flex! items-center! gap-20! md:gap-24! ${isFullScreenVideo ? 'bg-black/30! backdrop-blur-xl!' : 'bg-white! border! border-gray-300!'}`}
            >
              <button
                onClick={toggleMic}
                className={`w-60! h-60! rounded-xl! flex! items-center! justify-center! transition-all! cursor-pointer! ${isMicMuted ? 'bg-red-500! text-white!' : isFullScreenVideo ? 'bg-white/10! border! border-white/30! text-white! hover:bg-white/20!' : 'bg-slate-100! text-slate-700! hover:bg-slate-200!'}`}
              >
                {isMicMuted ? <MicOff size={24} /> : <Mic size={24} />}
              </button>

              {callType === 'video' && (
                <>
                  <button
                    onClick={toggleCam}
                    className={`w-60! h-60! rounded-xl! flex! items-center! justify-center! transition-all! cursor-pointer! ${isCamOff ? 'bg-red-500! text-white!' : isFullScreenVideo ? 'bg-white/10! border! border-white/30! text-white! hover:bg-white/20!' : 'bg-slate-100! text-slate-700! hover:bg-slate-200!'}`}
                  >
                    {isCamOff ? <VideoOff size={24} /> : <Video size={24} />}
                  </button>
                  {status === 'connected' && (
                    <button
                      onClick={() => setIsSwapped(!isSwapped)}
                      className={`w-60! h-60! rounded-xl! flex! items-center! justify-center! transition-all! cursor-pointer! ${isFullScreenVideo ? 'bg-white/10! border! border-white/30! text-white! hover:bg-white/20!' : 'bg-slate-100! text-slate-700! hover:bg-slate-200!'}`}
                    >
                      <RefreshCw size={24} />
                    </button>
                  )}
                </>
              )}

              <button
                onClick={endCall}
                className="w-60! h-60! rounded-xl! bg-red-500! flex! items-center! justify-center! text-white! hover:bg-red-600! transition-all! active:scale-90! cursor-pointer! shadow-sm!"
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
      `,
        }}
      />
    </div>
  );
};

export default CallOverlay;
