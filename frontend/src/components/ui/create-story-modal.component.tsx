import React, { useEffect, useRef, useState } from 'react';
import { Button, Input, Modal } from 'antd';
import {
  Globe,
  ImagePlus,
  Lock,
  RefreshCw,
  Type,
  Users,
  Video,
  X,
} from 'lucide-react';
import StoryService, { MAX_STORY_VIDEO_SECONDS } from '@/services/story.service';
import useStoryStore from '@/stores/story.store';
import useMessageStore from '@/stores/message.store';
import {
  STORY_BACKGROUNDS,
  STORY_PRIVACY_OPTIONS,
  getStoryBackgroundColor,
  type StoryBackgroundKey,
  type StoryPrivacy,
} from '@/interfaces/story.interface';

interface CreateStoryModalProps {
  open: boolean;
  onClose: () => void;
}

type CreatorMode = 'media' | 'text';

const ACCEPT_STORY_MEDIA =
  'image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime';

const modalStyles = {
  container: {
    padding: 0,
    overflow: 'hidden',
    borderRadius: 12,
    border: '1px solid #E5E7EB',
    boxShadow: 'none',
  },
  body: {
    padding: 0,
  },
  mask: {
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
};

const renderPrivacyIcon = (privacy: StoryPrivacy, size = 14) => {
  if (privacy === 'public') return <Globe size={size} strokeWidth={1.65} />;
  if (privacy === 'only_me') return <Lock size={size} strokeWidth={1.65} />;
  return <Users size={size} strokeWidth={1.65} />;
};

const CreateStoryModal: React.FC<CreateStoryModalProps> = ({ open, onClose }) => {
  const createStory = useStoryStore((s) => s.createStory);
  const creating = useStoryStore((s) => s.creating);

  const [mode, setMode] = useState<CreatorMode>('media');
  const [privacy, setPrivacy] = useState<StoryPrivacy>('friends');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [mediaKind, setMediaKind] = useState<'image' | 'video'>('image');
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [caption, setCaption] = useState('');
  const [textContent, setTextContent] = useState('');
  const [bgStyle, setBgStyle] = useState<StoryBackgroundKey>('ocean');
  const [uploading, setUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [isDragOver, setIsDragOver] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textAreaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const resetForm = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setMode('media');
    setPrivacy('friends');
    setSelectedFile(null);
    setPreviewUrl('');
    setCaption('');
    setTextContent('');
    setBgStyle('ocean');
    setUploading(false);
    setUploadPercent(0);
    setIsDragOver(false);
  };

  useEffect(() => {
    if (!open) {
      resetForm();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const acceptFile = (file: File) => {
    const isImage = file.type.startsWith('image/');
    const isVideo = file.type.startsWith('video/');
    if (!isImage && !isVideo) {
      useMessageStore.getState().error('Vui lòng chọn tệp ảnh hoặc video hợp lệ.');
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setMediaKind(isVideo ? 'video' : 'image');
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    acceptFile(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) acceptFile(file);
  };

  const canSubmit =
    !uploading &&
    !creating &&
    (mode === 'media' ? Boolean(selectedFile) : textContent.trim().length > 0);

  const handlePublish = async () => {
    if (!canSubmit) return;

    try {
      if (mode === 'text') {
        const created = await createStory({
          type: 'text',
          privacy,
          caption: textContent.trim(),
          backgroundStyle: bgStyle,
        });
        if (created) onClose();
        return;
      }

      if (!selectedFile) return;
      setUploading(true);
      setUploadPercent(5);

      const uploaded = await StoryService.uploadStoryMedia(
        selectedFile,
        mediaKind,
        (pct) => setUploadPercent(pct),
      );

      const created = await createStory({
        type: mediaKind,
        privacy,
        mediaUrl: uploaded.url,
        mediaPublicId: uploaded.publicId,
        caption: caption.trim() || undefined,
        duration: uploaded.duration,
      });

      if (created) onClose();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } }; message?: string })?.response?.data
          ?.message ||
        (err as { message?: string })?.message ||
        'Không thể tải lên tệp tin nhanh.';
      useMessageStore.getState().error(msg);
    } finally {
      setUploading(false);
    }
  };

  const busy = uploading || creating;

  return (
    <Modal
      open={open}
      onCancel={() => !busy && onClose()}
      centered
      destroyOnHidden
      closable={false}
      title={null}
      footer={null}
      width={440}
      styles={modalStyles}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPT_STORY_MEDIA}
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Header */}
      <div className="h-50 px-18 flex items-center justify-between border-b border-[#E5E7EB] bg-white">
        <span className="text-[15.5px] font-[520] text-[#18202A]">Tạo tin nhanh 24h</span>
        <button
          type="button"
          disabled={busy}
          onClick={onClose}
          className="w-28 h-28 -mr-4 rounded-full flex items-center justify-center text-[#4B5563] hover:bg-gray-100 hover:text-[#18202A] cursor-pointer transition-colors disabled:opacity-40"
          title="Đóng"
        >
          <X size={18} strokeWidth={1.65} />
        </button>
      </div>

      {/* Chọn loại tin: Ảnh/Video | Chữ nền màu */}
      <div className="px-18 pt-14 pb-12">
        <div className="grid grid-cols-2 gap-6 p-4 rounded-xl bg-[#F4F6F9] border border-[#E2E8F0]">
          <button
            type="button"
            disabled={busy}
            onClick={() => setMode('media')}
            className={`h-34 rounded-lg flex items-center justify-center gap-7 text-[13px] transition-colors cursor-pointer ${
              mode === 'media'
                ? 'bg-white text-primary font-medium border border-[#E2E8F0]'
                : 'text-[#4B5563] font-[450] hover:text-[#18202A]'
            }`}
          >
            <ImagePlus size={15.5} strokeWidth={1.65} />
            <span>Ảnh / Video</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => setMode('text')}
            className={`h-34 rounded-lg flex items-center justify-center gap-7 text-[13px] transition-colors cursor-pointer ${
              mode === 'text'
                ? 'bg-white text-primary font-medium border border-[#E2E8F0]'
                : 'text-[#4B5563] font-[450] hover:text-[#18202A]'
            }`}
          >
            <Type size={15.5} strokeWidth={1.65} />
            <span>Chữ nền màu</span>
          </button>
        </div>

        {/* Nội dung theo chế độ */}
        {mode === 'media' ? (
          <div className="mt-14">
            {!selectedFile ? (
              <div
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragOver(true);
                }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={handleDrop}
                className={`h-250 rounded-xl border border-dashed flex flex-col items-center justify-center text-center px-20 cursor-pointer transition-colors ${
                  isDragOver
                    ? 'border-primary bg-primary/6'
                    : 'border-[#CBD5E1] bg-[#F8FAFC] hover:border-primary/60 hover:bg-[#F4F8FB]'
                }`}
              >
                <div className="flex items-center gap-8 mb-12 text-primary">
                  <div className="w-42 h-42 rounded-full bg-primary/10 flex items-center justify-center">
                    <ImagePlus size={20} strokeWidth={1.65} />
                  </div>
                  <div className="w-42 h-42 rounded-full bg-primary/10 flex items-center justify-center">
                    <Video size={20} strokeWidth={1.65} />
                  </div>
                </div>
                <div className="text-[14.5px] font-medium text-[#18202A]">
                  Chọn ảnh hoặc video để đăng tin
                </div>
                <div className="text-[12.5px] font-[450] text-[#4B5563] mt-4">
                  Video ngắn tối đa {MAX_STORY_VIDEO_SECONDS} giây · Tự động biến mất sau 24 giờ
                </div>
              </div>
            ) : (
              <div>
                <div className="relative h-270 rounded-xl overflow-hidden bg-[#10151C] border border-[#E2E8F0] flex items-center justify-center">
                  {mediaKind === 'image' ? (
                    <img
                      src={previewUrl}
                      alt="Xem trước tin nhanh"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <video
                      src={previewUrl}
                      controls
                      playsInline
                      className="w-full h-full object-contain"
                    />
                  )}

                  {!busy && (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="absolute top-10 right-10 h-30 px-10 rounded-full bg-black/55 hover:bg-black/75 text-white text-[12px] font-medium flex items-center gap-5 cursor-pointer transition-colors backdrop-blur-xs"
                    >
                      <RefreshCw size={13} strokeWidth={1.8} />
                      <span>Đổi tệp</span>
                    </button>
                  )}
                </div>

                <Input
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  maxLength={300}
                  disabled={busy}
                  placeholder="Thêm chú thích cho tin nhanh (tùy chọn)..."
                  className="mt-10! h-38! rounded-lg!"
                />
              </div>
            )}

            {uploading && (
              <div className="mt-10">
                <div className="flex items-center justify-between text-[12px] font-[450] text-[#4B5563] mb-4">
                  <span>Đang tải lên...</span>
                  <span className="tabular-nums">{uploadPercent}%</span>
                </div>
                <div className="w-full h-5 rounded-full bg-[#E5E7EB] overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-full transition-all duration-150"
                    style={{ width: `${uploadPercent}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="mt-14">
            <div
              onClick={() => textAreaRef.current?.focus()}
              className="h-240 rounded-xl p-20 flex items-center justify-center transition-colors cursor-text"
              style={{ backgroundColor: getStoryBackgroundColor(bgStyle) }}
            >
              <textarea
                ref={textAreaRef}
                value={textContent}
                onChange={(e) => {
                  setTextContent(e.target.value);
                  e.target.style.height = 'auto';
                  e.target.style.height = `${Math.min(e.target.scrollHeight, 190)}px`;
                }}
                maxLength={300}
                disabled={busy}
                rows={1}
                spellCheck={false}
                autoCorrect="off"
                placeholder="Bạn đang nghĩ gì?"
                className="w-full max-h-190 bg-transparent text-white placeholder:text-white/75 selection:bg-white/25 text-[20px] font-medium text-center leading-relaxed resize-none outline-none border-none overflow-y-auto"
              />
            </div>

            <div className="flex items-center justify-between mt-12">
              <div className="flex items-center gap-8">
                {STORY_BACKGROUNDS.map((preset) => (
                  <button
                    key={preset.key}
                    type="button"
                    disabled={busy}
                    onClick={() => setBgStyle(preset.key)}
                    title={preset.label}
                    aria-label={preset.label}
                    className={`w-26 h-26 rounded-full cursor-pointer transition-transform ${
                      bgStyle === preset.key
                        ? 'ring-2 ring-primary ring-offset-2 scale-105'
                        : 'hover:scale-105'
                    }`}
                    style={{ backgroundColor: preset.bg }}
                  />
                ))}
              </div>
              <span className="text-[12px] font-[450] text-[#5C6672] tabular-nums">
                {textContent.length}/300
              </span>
            </div>
          </div>
        )}

        {/* Chọn quyền riêng tư: Bạn bè / Công khai / Chỉ mình tôi */}
        <div className="mt-16 pt-14 border-t border-[#F1F5F9]">
          <div className="text-[12.5px] font-[450] text-[#4B5563] mb-8">Ai có thể xem tin này?</div>
          <div className="grid grid-cols-3 gap-6">
            {STORY_PRIVACY_OPTIONS.map((opt) => {
              const selected = privacy === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={busy}
                  onClick={() => setPrivacy(opt.value)}
                  className={`h-36 px-8 rounded-lg border flex items-center justify-center gap-6 text-[12.5px] cursor-pointer transition-colors ${
                    selected
                      ? 'bg-primary/10 border-primary text-primary font-medium'
                      : 'bg-white border-[#E2E8F0] text-[#4B5563] font-[450] hover:border-[#CBD5E1] hover:text-[#18202A]'
                  }`}
                >
                  {renderPrivacyIcon(opt.value, 14)}
                  <span className="truncate">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="px-18 py-12 border-t border-[#E5E7EB] bg-[#FAFAFB] flex items-center justify-end gap-8">
        <Button
          onClick={onClose}
          disabled={busy}
          className="h-36! px-16! rounded-lg! shadow-none!"
        >
          Hủy
        </Button>
        <Button
          type="primary"
          loading={busy}
          disabled={!canSubmit}
          onClick={() => void handlePublish()}
          className="h-36! px-20! rounded-lg! shadow-none!"
        >
          Đăng tin
        </Button>
      </div>
    </Modal>
  );
};

export default CreateStoryModal;
