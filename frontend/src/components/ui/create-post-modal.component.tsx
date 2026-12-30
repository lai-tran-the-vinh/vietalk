import React, { useEffect, useRef, useState } from 'react';
import Avatar from 'react-avatar';
import { Dropdown, Modal } from 'antd';
import {
  ChevronDown,
  Globe,
  ImagePlus,
  Lock,
  Play,
  Plus,
  Users,
  X,
} from 'lucide-react';
import useAuthenticationStore from '@/stores/authentication.store';
import useMessageStore from '@/stores/message.store';
import usePostStore from '@/stores/post.store';
import PostService from '@/services/post.service';
import { MAX_FILE_SIZE, getVideoPreviewSrc } from '@/helpers/media.utils';
import {
  MAX_POST_MEDIA,
  POST_PRIVACY_OPTIONS,
  type PostItem,
  type PostMediaItem,
  type PostMediaUploadPayload,
  type PostPrivacy,
} from '@/interfaces/post.interface';

interface PendingPostFile {
  id: string;
  file: File;
  type: 'image' | 'video';
  previewUrl: string;
}

interface CreatePostModalProps {
  open: boolean;
  editingPost?: PostItem | null;
  initialOpenMediaPicker?: boolean;
  onClose: () => void;
}

const modalStyles = {
  container: {
    padding: 0,
    overflow: 'hidden',
    borderRadius: 10,
    boxShadow: 'none',
    border: '1px solid #E5E7EB',
  },
  body: {
    padding: 0,
  },
  mask: {
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
};

const renderPrivacyIcon = (privacy: PostPrivacy, size = 14, strokeWidth = 1.9) => {
  if (privacy === 'public') return <Globe size={size} strokeWidth={strokeWidth} />;
  if (privacy === 'only_me') return <Lock size={size} strokeWidth={strokeWidth} />;
  return <Users size={size} strokeWidth={strokeWidth} />;
};

const CreatePostModal: React.FC<CreatePostModalProps> = ({
  open,
  editingPost = null,
  initialOpenMediaPicker = false,
  onClose,
}) => {
  const user = useAuthenticationStore((s) => s.user);
  const createPost = usePostStore((s) => s.createPost);
  const updatePost = usePostStore((s) => s.updatePost);

  const [content, setContent] = useState('');
  const [privacy, setPrivacy] = useState<PostPrivacy>('friends');
  const [existingMedia, setExistingMedia] = useState<PostMediaItem[]>([]);
  const [pendingFiles, setPendingFiles] = useState<PendingPostFile[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<{
    current: number;
    total: number;
    percent: number;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingRef = useRef<PendingPostFile[]>([]);
  pendingRef.current = pendingFiles;

  const isEditMode = Boolean(editingPost);

  useEffect(() => {
    if (!open) {
      pendingRef.current.forEach((p) => URL.revokeObjectURL(p.previewUrl));
      setPendingFiles([]);
      setUploadStatus(null);
      return;
    }

    if (editingPost) {
      setContent(editingPost.content || '');
      setPrivacy(editingPost.privacy);
      setExistingMedia(editingPost.media || []);
    } else {
      setContent('');
      setPrivacy('friends');
      setExistingMedia([]);
    }
    setPendingFiles([]);
    setUploadStatus(null);

    if (!editingPost && initialOpenMediaPicker) {
      const timer = window.setTimeout(() => {
        fileInputRef.current?.click();
      }, 120);
      return () => window.clearTimeout(timer);
    }
  }, [open, editingPost, initialOpenMediaPicker]);

  useEffect(() => {
    return () => {
      pendingRef.current.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    };
  }, []);

  const totalMediaCount = existingMedia.length + pendingFiles.length;
  const remainingSlots = Math.max(0, MAX_POST_MEDIA - totalMediaCount);

  const handleSelectFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = '';
    if (picked.length === 0) return;

    const toast = useMessageStore.getState();
    const valid: File[] = [];

    for (const file of picked) {
      if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) {
        toast.warning(`Bỏ qua "${file.name}" vì chỉ hỗ trợ ảnh hoặc video.`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE) {
        toast.warning(`"${file.name}" vượt quá giới hạn 50MB.`);
        continue;
      }
      valid.push(file);
    }

    if (valid.length === 0) return;

    if (remainingSlots <= 0) {
      toast.warning(`Mỗi bài viết tối đa ${MAX_POST_MEDIA} ảnh hoặc video.`);
      return;
    }

    const accepted = valid.slice(0, remainingSlots);
    if (valid.length > remainingSlots) {
      toast.warning(`Chỉ thêm được tối đa ${MAX_POST_MEDIA} ảnh/video trong một bài viết.`);
    }

    const nextItems: PendingPostFile[] = accepted.map((file) => ({
      id: crypto.randomUUID(),
      file,
      type: file.type.startsWith('video/') ? 'video' : 'image',
      previewUrl: URL.createObjectURL(file),
    }));

    setPendingFiles((prev) => [...prev, ...nextItems]);
  };

  const handleRemoveExisting = (mediaId: string) => {
    setExistingMedia((prev) => prev.filter((m) => m._id !== mediaId));
  };

  const handleRemovePending = (id: string) => {
    setPendingFiles((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
  };

  const canSubmit = !submitting && (content.trim().length > 0 || totalMediaCount > 0);

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);

    try {
      const uploadedMedia: PostMediaUploadPayload[] = [];
      if (pendingFiles.length > 0) {
        for (let i = 0; i < pendingFiles.length; i++) {
          const item = pendingFiles[i];
          setUploadStatus({
            current: i + 1,
            total: pendingFiles.length,
            percent: 0,
          });
          const uploaded = await PostService.uploadPostMedia(item.file, (pct) => {
            setUploadStatus({
              current: i + 1,
              total: pendingFiles.length,
              percent: pct,
            });
          });
          uploadedMedia.push(uploaded);
        }
      }

      let ok = false;
      if (editingPost) {
        ok = await updatePost(editingPost._id, {
          content: content.trim(),
          privacy,
          keepMediaIds: existingMedia.map((m) => m._id),
          newMedia: uploadedMedia,
        });
      } else {
        ok = await createPost({
          content: content.trim(),
          privacy,
          media: uploadedMedia,
        });
      }

      if (ok) {
        onClose();
      }
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        (err instanceof Error ? err.message : 'Không thể tải ảnh/video lên.');
      useMessageStore.getState().error(msg);
    } finally {
      setSubmitting(false);
      setUploadStatus(null);
    }
  };

  const activePrivacy =
    POST_PRIVACY_OPTIONS.find((opt) => opt.value === privacy) || POST_PRIVACY_OPTIONS[0];
  const displayName = user?.displayName || user?.username || 'Bạn';

  return (
    <Modal
      open={open}
      onCancel={submitting ? undefined : onClose}
      centered
      destroyOnHidden
      closable={false}
      title={null}
      footer={null}
      width={520}
      styles={modalStyles}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,image/gif,image/avif,video/mp4,video/webm,video/quicktime"
        className="hidden"
        onChange={handleSelectFiles}
      />

      <div className="bg-white flex flex-col max-h-[86svh]">
        {/* Header phẳng đồng bộ */}
        <div className="h-48 px-16 flex items-center justify-between border-b border-[#E5E7EB] shrink-0">
          <h3 className="m-0 text-[15.5px] font-[520] text-[#18202A]">
            {isEditMode ? 'Chỉnh sửa bài viết' : 'Tạo bài viết'}
          </h3>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Đóng"
            className="w-28 h-28 -mr-4 rounded-full flex items-center justify-center text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#18202A] cursor-pointer transition-colors disabled:opacity-40"
          >
            <X size={17} strokeWidth={1.65} />
          </button>
        </div>

        {/* Thân nội dung cuộn được */}
        <div className="flex-1 overflow-y-auto custom-scrollbar px-16 py-14">
          {/* Tác giả & chọn quyền riêng tư */}
          <div className="flex items-center gap-10 mb-12">
            <Avatar
              name={displayName}
              src={user?.avatarUrl}
              size="40"
              round={true}
              maxInitials={2}
              color="var(--color-primary)"
              className="shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="text-[14px] font-medium text-[#18202A] truncate leading-snug">
                {displayName}
              </div>
              <Dropdown
                trigger={['click']}
                disabled={submitting}
                menu={{
                  items: POST_PRIVACY_OPTIONS.map((opt) => ({
                    key: opt.value,
                    label: (
                      <div className="flex items-start gap-9 py-3 max-w-240">
                        <span
                          className={`mt-2 shrink-0 ${
                            privacy === opt.value ? 'text-primary' : 'text-[#374151]'
                          }`}
                        >
                          {renderPrivacyIcon(opt.value, 16, 1.9)}
                        </span>
                        <div className="min-w-0">
                          <div
                            className={`text-[13.5px] leading-snug ${
                              privacy === opt.value
                                ? 'text-primary font-medium'
                                : 'text-[#18202A] font-medium'
                            }`}
                          >
                            {opt.label}
                          </div>
                          <div className="text-[11.5px] font-[450] text-[#5C6672] leading-snug mt-1">
                            {opt.description}
                          </div>
                        </div>
                      </div>
                    ),
                    onClick: () => setPrivacy(opt.value),
                  })),
                }}
              >
                <button
                  type="button"
                  className="mt-3 h-24 px-8 rounded-md bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#374151] text-[12px] font-medium inline-flex items-center gap-5 cursor-pointer transition-colors"
                >
                  {renderPrivacyIcon(privacy, 12.5)}
                  <span>{activePrivacy.label}</span>
                  <ChevronDown size={12.5} strokeWidth={1.8} />
                </button>
              </Dropdown>
            </div>
          </div>

          {/* Ô nhập nội dung */}
          <textarea
            value={content}
            disabled={submitting}
            onChange={(e) => setContent(e.target.value)}
            maxLength={5000}
            rows={totalMediaCount > 0 ? 3 : 5}
            spellCheck={false}
            autoCorrect="off"
            placeholder={`Bạn đang nghĩ gì, ${displayName}?`}
            className="w-full resize-none border-0 outline-none bg-transparent text-[15px] font-normal text-[#18202A] placeholder:text-[#5C6672] leading-relaxed"
          />

          {/* Lưới xem trước ảnh/video đã chọn */}
          {totalMediaCount > 0 && (
            <div className="mt-10 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-10">
              <div className="flex items-center justify-between mb-8">
                <span className="text-[12.5px] font-medium text-[#374151]">
                  Ảnh &amp; Video ({totalMediaCount}/{MAX_POST_MEDIA})
                </span>
                {remainingSlots > 0 && !submitting && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-[12.5px] font-medium text-primary hover:underline inline-flex items-center gap-4 cursor-pointer"
                  >
                    <Plus size={13.5} strokeWidth={2} />
                    <span>Thêm</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-4 gap-8">
                {existingMedia.map((item) => (
                  <div
                    key={item._id}
                    className="relative aspect-square rounded-lg overflow-hidden border border-[#E5E7EB] bg-[#141A21]"
                  >
                    {item.type === 'video' ? (
                      <>
                        <video
                          src={getVideoPreviewSrc(item.url)}
                          muted
                          playsInline
                          preload="metadata"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                          <div className="w-26 h-26 rounded-full bg-black/55 text-white flex items-center justify-center">
                            <Play size={12} fill="currentColor" className="ml-1" />
                          </div>
                        </div>
                      </>
                    ) : (
                      <img src={item.url} alt="" className="w-full h-full object-cover" />
                    )}

                    {!submitting && (
                      <button
                        type="button"
                        onClick={() => handleRemoveExisting(item._id)}
                        aria-label="Gỡ tệp"
                        className="absolute top-4 right-4 w-22 h-22 rounded-full bg-black/65 hover:bg-black/85 text-white flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <X size={12.5} strokeWidth={2.2} />
                      </button>
                    )}
                  </div>
                ))}

                {pendingFiles.map((item) => (
                  <div
                    key={item.id}
                    className="relative aspect-square rounded-lg overflow-hidden border border-[#E5E7EB] bg-[#141A21]"
                  >
                    {item.type === 'video' ? (
                      <>
                        <video
                          src={item.previewUrl}
                          muted
                          playsInline
                          preload="metadata"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                          <div className="w-26 h-26 rounded-full bg-black/55 text-white flex items-center justify-center">
                            <Play size={12} fill="currentColor" className="ml-1" />
                          </div>
                        </div>
                      </>
                    ) : (
                      <img
                        src={item.previewUrl}
                        alt={item.file.name}
                        className="w-full h-full object-cover"
                      />
                    )}

                    {!submitting && (
                      <button
                        type="button"
                        onClick={() => handleRemovePending(item.id)}
                        aria-label="Gỡ tệp"
                        className="absolute top-4 right-4 w-22 h-22 rounded-full bg-black/65 hover:bg-black/85 text-white flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <X size={12.5} strokeWidth={2.2} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Thanh tiến trình upload khi đang tải ảnh/video lên R2 */}
          {uploadStatus && (
            <div className="mt-12 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-12 py-9">
              <div className="flex items-center justify-between text-[12px] font-medium text-[#374151] mb-6">
                <span>
                  Đang tải lên tệp {uploadStatus.current}/{uploadStatus.total}...
                </span>
                <span className="tabular-nums">{uploadStatus.percent}%</span>
              </div>
              <div className="h-4 w-full rounded-full bg-[#E5E7EB] overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full transition-all duration-200"
                  style={{ width: `${uploadStatus.percent}%` }}
                />
              </div>
            </div>
          )}

          {/* Khối chọn thêm Ảnh/Video */}
          <div className="mt-12 rounded-lg border border-[#E5E7EB] px-12 py-9 flex items-center justify-between gap-10">
            <span className="text-[13px] font-medium text-[#374151]">Thêm vào bài viết</span>
            <button
              type="button"
              disabled={submitting || remainingSlots <= 0}
              onClick={() => fileInputRef.current?.click()}
              className="h-32 px-11 rounded-lg bg-[#F1F5F9] hover:bg-[#E2E8F0] disabled:opacity-45 text-[#18202A] text-[13px] font-medium inline-flex items-center gap-6 cursor-pointer disabled:cursor-not-allowed transition-colors"
            >
              <ImagePlus size={16} strokeWidth={1.7} className="text-primary" />
              <span>Ảnh / Video</span>
            </button>
          </div>
        </div>

        {/* Footer phẳng */}
        <div className="px-16 py-12 border-t border-[#E5E7EB] bg-[#FAFAFB] flex items-center justify-end gap-8 shrink-0">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="h-36 px-16 rounded-lg border border-[#D8DEE6] bg-white hover:bg-[#F3F4F6] text-[13.5px] font-medium text-[#18202A] cursor-pointer transition-colors disabled:opacity-50"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={!canSubmit}
            onClick={() => void handleSubmit()}
            className="h-36 px-20 rounded-lg bg-primary hover:bg-primary/90 disabled:bg-[#CBD5E1] text-white text-[13.5px] font-medium inline-flex items-center justify-center gap-6 cursor-pointer disabled:cursor-not-allowed transition-colors"
          >
            {submitting && (
              <span className="w-12 h-12 rounded-full border-[1.5px] border-white/85 border-t-transparent animate-spin shrink-0" />
            )}
            <span>{isEditMode ? 'Lưu thay đổi' : 'Đăng bài'}</span>
          </button>
        </div>
      </div>
    </Modal>
  );
};

export default CreatePostModal;
