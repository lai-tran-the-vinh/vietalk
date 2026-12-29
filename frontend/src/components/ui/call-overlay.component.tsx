import { useEffect, useRef, useState } from 'react';
import { useCallStore } from '../../stores/call.store';
import {
  Video,
  VideoOff,
  Mic,
  MicOff,
  RefreshCw,
  Phone,
  Volume2,
  Volume1,
  SwitchCamera,
  Loader2,
} from 'lucide-react';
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
    facingMode,
    callDuration,
    isConnecting,
    connectionQuality,
    mediaError,
    ringProgress,
    isRinging,
    isCallFailed,
    acceptCall,
    rejectCall,
    endCall,
    redial,
    resetCall,
    toggleMic,
    toggleCam,
    switchCamera,
  } = useCallStore();

  const isMobileOrTablet =
    typeof window !== 'undefined' &&
    (/Android|iPhone|iPad|iPod|Tablet/i.test(navigator.userAgent) ||
      (navigator.maxTouchPoints > 1 && /Macintosh/i.test(navigator.userAgent)));

  const [isSwapped, setIsSwapped] = useState(false);
  const [isSpeakerOn, setIsSpeakerOn] = useState(true);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const previewVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);

  const showVideoPreview =
    callType === 'video' && status === 'calling' && !isCallFailed && !!localStream && !isCamOff;

  // Gắn camera preview của bản thân ngay khi đang chờ gọi video (giống Zalo)
  useEffect(() => {
    if (showVideoPreview && previewVideoRef.current && localStream) {
      previewVideoRef.current.srcObject = localStream;
      previewVideoRef.current.play().catch(() => {});
    }
  }, [showVideoPreview, localStream]);

  // Gắn stream khi đã kết nối
  useEffect(() => {
    if (status === 'connected') {
      if (callType === 'video') {
        const bigVideo = isSwapped ? localVideoRef : remoteVideoRef;
        const smallVideo = isSwapped ? remoteVideoRef : localVideoRef;
        if (bigVideo.current) bigVideo.current.srcObject = isSwapped ? localStream : remoteStream;
        if (smallVideo.current)
          smallVideo.current.srcObject = isSwapped ? remoteStream : localStream;
      } else {
        if (remoteAudioRef.current && remoteStream) {
          remoteAudioRef.current.srcObject = remoteStream;
          remoteAudioRef.current.play().catch(() => {});
        }
      }
    }
  }, [status, callType, isSwapped, localStream, remoteStream]);

  // Bật/tắt loa ngoài trên điện thoại
  const toggleSpeaker = async () => {
    const nextState = !isSpeakerOn;
    setIsSpeakerOn(nextState);
    if (remoteAudioRef.current && 'setSinkId' in HTMLMediaElement.prototype) {
      try {
        await remoteAudioRef.current.setSinkId(nextState ? 'default' : 'earpiece');
      } catch {
        // Trình duyệt không hỗ trợ chuyển output sink thì bỏ qua
      }
    }
  };

  if (status === 'idle') return null;

  const isFullScreenVideo = status === 'connected' && callType === 'video' && !isCallFailed;
  const isReconnectingCall =
    status === 'connected' && !isCallFailed && connectionQuality === 'reconnecting';

  // Thông số vẽ vòng tròn chạy quanh avatar trong 20 giây khi đang gọi đi
  const ringRadius = 61;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringStrokeDashoffset =
    ringCircumference - (Math.min(ringProgress, 100) / 100) * ringCircumference;

  return (
    <div
      className="fixed! font-sf! inset-0! z-9999! flex! flex-col! justify-between! bg-primary! text-white! overflow-hidden! select-none! animate-in! fade-in! duration-200!"
      style={{ fontFamily: "'SF Pro Display', -apple-system, BlinkMacSystemFont, sans-serif" }}
    >
      {/* Camera preview của bản thân khi đang chờ gọi video (giống Zalo) */}
      {showVideoPreview && (
        <div className="absolute! inset-0! z-0! bg-black!">
          <video
            ref={previewVideoRef}
            autoPlay
            playsInline
            muted
            className={`w-full! h-full! object-cover! ${facingMode === 'user' ? 'mirror!' : ''}`}
          />
          <div className="absolute! inset-0! bg-black/35!" />
        </div>
      )}

      {/* Video Call toàn màn hình khi đã kết nối */}
      {isFullScreenVideo && (
        <div className="absolute! inset-0! z-10! bg-black!">
          <video
            ref={isSwapped ? localVideoRef : remoteVideoRef}
            autoPlay
            playsInline
            muted={isSwapped}
            className={`w-full! h-full! object-cover! ${isSwapped && facingMode === 'user' ? 'mirror!' : ''}`}
          />
          {/* Khung video nhỏ người đối diện / bản thân */}
          <div
            onClick={() => setIsSwapped(!isSwapped)}
            className="absolute! top-24! right-24! w-110! h-160! md:w-160! md:h-240! bg-gray-900! rounded-2xl! overflow-hidden! border-2! border-white/30! cursor-pointer! hover:scale-105! transition-transform! z-30!"
            title="Nhấn để đổi góc nhìn"
          >
            <video
              ref={isSwapped ? remoteVideoRef : localVideoRef}
              autoPlay
              playsInline
              muted={!isSwapped}
              className={`w-full! h-full! object-cover! ${!isSwapped && facingMode === 'user' ? 'mirror!' : ''}`}
            />
          </div>

          {/* Header hiển thị tên và thời gian trong video call */}
          <div className="absolute! top-24! left-24! z-30! flex! items-center! gap-12! bg-black/40! backdrop-blur-md! px-16! py-8! rounded-full! border! border-white/10!">
            <Avatar src={caller?.avatarUrl} name={caller?.displayName} size="32" round={true} />
            <div className="flex! flex-col!">
              <span className="text-white! text-sm! font-medium! leading-none!">
                {caller?.displayName || 'Người dùng'}
              </span>
              <span
                className={`text-xs! mt-2! tabular-nums! leading-none! ${
                  isReconnectingCall ? 'text-amber-300!' : 'text-emerald-400!'
                }`}
              >
                {isReconnectingCall
                  ? 'Đang kết nối lại...'
                  : `${Math.floor(callDuration / 60)}:${(callDuration % 60).toString().padStart(2, '0')}`}
              </span>
            </div>
          </div>

          {isReconnectingCall && (
            <div className="absolute! top-84! md:top-24! left-1/2! -translate-x-1/2! z-40! flex! items-center! gap-8! bg-black/65! backdrop-blur-md! text-amber-200! text-xs! px-14! py-7! rounded-full! border! border-white/15!">
              <Loader2 size={14} className="animate-spin! shrink-0!" />
              <span>Mạng yếu, đang kết nối lại...</span>
            </div>
          )}
        </div>
      )}

      {/* Header: Logo Vietalk trắng ở chính giữa phía trên cùng */}
      {!isFullScreenVideo && (
        <div className="relative! z-20! pt-12! md:pt-16! flex! items-center! justify-center!">
          <img
            src="/logo-text-white.svg"
            alt="Vietalk"
            draggable={false}
            className="h-80! md:h-92! w-auto! object-contain! select-none!"
          />
        </div>
      )}

      {/* Nội dung trung tâm: Avatar với vòng tròn tiến trình + Tên + Trạng thái */}
      {!isFullScreenVideo && (
        <div className="relative! z-20! flex-1! flex! flex-col! items-center! justify-center! px-20! -mt-20!">
          {/* Avatar Container với SVG Progress Ring */}
          <div className="relative! w-130! h-130! flex! items-center! justify-center! mb-20!">
            {/* Vòng tròn chạy quanh avatar khi đang gọi đi hoặc khi đã hoàn tất */}
            {(status === 'calling' || isCallFailed) && (
              <svg
                className="absolute! inset-0! w-130! h-130! -rotate-90! pointer-events-none!"
                viewBox="0 0 130 130"
              >
                {/* Vòng mờ nền */}
                <circle
                  cx="65"
                  cy="65"
                  r={ringRadius}
                  fill="none"
                  stroke="rgba(255, 255, 255, 0.2)"
                  strokeWidth="3.5"
                />
                {/* Vòng tiến trình màu trắng chạy theo thời gian */}
                <circle
                  cx="65"
                  cy="65"
                  r={ringRadius}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={isCallFailed ? 0 : ringStrokeDashoffset}
                  className="transition-all! duration-150! ease-linear!"
                />
              </svg>
            )}

            {/* Hiệu ứng nhịp đập khi có cuộc gọi đến */}
            {status === 'incoming' && !isConnecting && (
              <div className="absolute! inset-0! rounded-full! bg-white/20! animate-ping! pointer-events-none!" />
            )}

            {/* Ảnh đại diện Avatar */}
            <div className="relative! flex! items-center! justify-center! w-116! h-116! rounded-full! overflow-hidden!">
              <Avatar
                src={caller?.avatarUrl}
                name={caller?.displayName}
                size="116"
                round={true}
              />
            </div>
          </div>

          {/* Tên người nhận / người gọi */}
          <h2 className="text-2xl! md:text-3xl! font-medium! text-white! text-center! tracking-wide!">
            {caller?.displayName || 'Người dùng'}
          </h2>

          {/* Trạng thái cuộc gọi / Thời lượng / Thông báo giọng đọc */}
          <div className="mt-8! flex! items-center! justify-center! min-h-28!">
            {mediaError ? (
              <p className="text-white! text-base! md:text-lg! font-normal! text-center! max-w-md! px-16! leading-relaxed!">
                {mediaError}
              </p>
            ) : status === 'connected' ? (
              <div className="flex! flex-col! items-center! gap-8!">
                <p className="text-white! text-base! md:text-lg! font-medium! tabular-nums! tracking-wider!">
                  {Math.floor(callDuration / 60)}:{(callDuration % 60).toString().padStart(2, '0')}
                </p>
                {isReconnectingCall && (
                  <div className="flex! items-center! gap-6! bg-black/25! text-amber-200! text-xs! px-12! py-5! rounded-full!">
                    <Loader2 size={13} className="animate-spin! shrink-0!" />
                    <span>Mạng yếu, đang kết nối lại...</span>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-white/85! text-base! font-normal!">
                {status === 'incoming' &&
                  !isConnecting &&
                  (callType === 'video' ? 'Cuộc gọi video đến...' : 'Cuộc gọi thoại đến...')}
                {status === 'calling' && (isRinging ? 'Đang đổ chuông...' : 'Đang kết nối...')}
                {isConnecting && 'Đang kết nối...'}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Audio stream cho cuộc gọi thoại */}
      <audio ref={remoteAudioRef} autoPlay playsInline />

      {/* Bộ điều khiển nút bấm Zalo (không shadow, có viền) */}
      <div
        className={`relative! z-30! mt-auto! flex! flex-col! items-center! w-full! ${
          isFullScreenVideo ? 'pb-32! md:pb-44!' : 'pb-60! md:pb-80!'
        }`}
      >
        {/* 1. Màn hình khi cuộc gọi thất bại / không liên lạc được: Nút "Gọi lại" & "Kết thúc" */}
        {isCallFailed ? (
          <div className="flex! items-center! justify-center! gap-52! md:gap-72!">
            {/* Nút Gọi lại */}
            <div className="flex! flex-col! items-center! gap-8!">
              <button
                onClick={redial}
                className="w-64! h-64! rounded-full! bg-emerald-500! hover:bg-emerald-600! active:scale-95! text-white! flex! items-center! justify-center! transition-all! cursor-pointer!"
                title="Gọi lại"
              >
                <Phone size={28} fill="currentColor" />
              </button>
              <span className="text-white/90! text-sm! font-medium!">Gọi lại</span>
            </div>

            {/* Nút Kết thúc / Đóng */}
            <div className="flex! flex-col! items-center! gap-8!">
              <button
                onClick={resetCall}
                className="w-64! h-64! rounded-full! bg-red-500! hover:bg-red-600! active:scale-95! text-white! flex! items-center! justify-center! transition-all! cursor-pointer!"
                title="Kết thúc"
              >
                <Phone size={28} className="rotate-135!" fill="currentColor" />
              </button>
              <span className="text-white/90! text-sm! font-medium!">Kết thúc</span>
            </div>
          </div>
        ) : status === 'incoming' && !isConnecting ? (
          /* 2. Nút Nhận / Từ chối cuộc gọi đến */
          <div className="flex! items-center! justify-center! gap-60! md:gap-80!">
            {/* Nút Từ chối */}
            <div className="flex! flex-col! items-center! gap-8!">
              <button
                onClick={rejectCall}
                className="w-68! h-68! rounded-full! bg-red-500! hover:bg-red-600! active:scale-95! text-white! flex! items-center! justify-center! transition-all! cursor-pointer!"
                title="Từ chối"
              >
                <Phone size={30} className="rotate-135!" fill="currentColor" />
              </button>
              <span className="text-white/90! text-sm! font-medium!">Từ chối</span>
            </div>

            {/* Nút Trả lời */}
            <div className="flex! flex-col! items-center! gap-8!">
              <button
                onClick={acceptCall}
                className="w-68! h-68! rounded-full! bg-emerald-500! hover:bg-emerald-600! active:scale-95! text-white! flex! items-center! justify-center! transition-all! cursor-pointer!"
                title="Trả lời"
              >
                {callType === 'video' ? (
                  <Video size={30} fill="currentColor" />
                ) : (
                  <Phone size={30} fill="currentColor" />
                )}
              </button>
              <span className="text-white/90! text-sm! font-medium!">Trả lời</span>
            </div>
          </div>
        ) : (
          /* 3. Nút điều khiển khi đang gọi hoặc đã kết nối */
          <div className="flex! items-center! justify-center! gap-20! md:gap-32!">
            {/* Nút Bật/Tắt Micro (tối màu có viền như Zalo) */}
            <div className="flex! flex-col! items-center! gap-6!">
              <button
                onClick={toggleMic}
                className={`w-56! h-56! rounded-full! flex! items-center! justify-center! transition-all! cursor-pointer! active:scale-95! border! ${isMicMuted
                  ? 'border-white! bg-white! text-gray-900!'
                  : 'border-white/25! bg-black/35! hover:bg-black/45! text-white!'
                  }`}
                title={isMicMuted ? 'Bật mic' : 'Tắt mic'}
              >
                {isMicMuted ? <MicOff size={24} /> : <Mic size={24} />}
              </button>
              <span className="text-white/80! text-xs!">
                {isMicMuted ? 'Bật mic' : 'Tắt mic'}
              </span>
            </div>

            {/* Nút Loa ngoài / Loa trong (chỉ hiển thị trên điện thoại, ẩn trên máy tính) */}
            <div className="flex! md:hidden! flex-col! items-center! gap-6!">
              <button
                onClick={toggleSpeaker}
                className={`w-56! h-56! rounded-full! flex! items-center! justify-center! transition-all! cursor-pointer! active:scale-95! border! ${isSpeakerOn
                  ? 'border-white! bg-white! text-gray-900!'
                  : 'border-white/25! bg-black/35! hover:bg-black/45! text-white!'
                  }`}
                title={isSpeakerOn ? 'Loa ngoài' : 'Loa trong'}
              >
                {isSpeakerOn ? <Volume2 size={24} /> : <Volume1 size={24} />}
              </button>
              <span className="text-white/80! text-xs!">
                {isSpeakerOn ? 'Loa ngoài' : 'Loa trong'}
              </span>
            </div>

            {/* Nút Bật/Tắt Camera (khi gọi video) */}
            {callType === 'video' && (
              <>
                <div className="flex! flex-col! items-center! gap-6!">
                  <button
                    onClick={toggleCam}
                    className={`w-56! h-56! rounded-full! flex! items-center! justify-center! transition-all! cursor-pointer! active:scale-95! border! ${isCamOff
                      ? 'border-white! bg-white! text-gray-900!'
                      : 'border-white/25! bg-black/35! hover:bg-black/45! text-white!'
                      }`}
                    title={isCamOff ? 'Bật camera' : 'Tắt camera'}
                  >
                    {isCamOff ? <VideoOff size={24} /> : <Video size={24} />}
                  </button>
                  <span className="text-white/80! text-xs! font-medium!">
                    {isCamOff ? 'Bật camera' : 'Tắt camera'}
                  </span>
                </div>

                {/* Nút Đổi camera trước/sau (chỉ hiển thị trên điện thoại / tablet) */}
                {isMobileOrTablet && (
                  <div className="flex! flex-col! items-center! gap-6!">
                    <button
                      onClick={switchCamera}
                      disabled={isCamOff}
                      className={`w-56! h-56! rounded-full! border! border-white/25! bg-black/35! hover:bg-black/45! text-white! flex! items-center! justify-center! transition-all! cursor-pointer! active:scale-95! ${
                        isCamOff ? 'opacity-40! cursor-not-allowed!' : ''
                      }`}
                      title="Đổi camera trước/sau"
                    >
                      <SwitchCamera size={23} />
                    </button>
                    <span className="text-white/80! text-xs! font-medium!">Đổi cam</span>
                  </div>
                )}

                {/* Nút Đổi góc nhìn */}
                {status === 'connected' && (
                  <div className="flex! flex-col! items-center! gap-6!">
                    <button
                      onClick={() => setIsSwapped(!isSwapped)}
                      className="w-56! h-56! rounded-full! border! border-white/25! bg-black/35! hover:bg-black/45! text-white! flex! items-center! justify-center! transition-all! cursor-pointer! active:scale-95!"
                      title="Đổi khung hình"
                    >
                      <RefreshCw size={22} />
                    </button>
                    <span className="text-white/80! text-xs! font-medium!">Đổi góc nhìn</span>
                  </div>
                )}
              </>
            )}

            {/* Nút Kết thúc cuộc gọi */}
            <div className="flex! flex-col! items-center! gap-6!">
              <button
                onClick={endCall}
                className="w-56! h-56! rounded-full! bg-red-500! hover:bg-red-600! active:scale-95! text-white! flex! items-center! justify-center! transition-all! cursor-pointer!"
                title="Kết thúc cuộc gọi"
              >
                <Phone size={26} className="rotate-135!" fill="currentColor" />
              </button>
              <span className="text-white/80! text-xs! font-medium!">Kết thúc</span>
            </div>
          </div>
        )}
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
