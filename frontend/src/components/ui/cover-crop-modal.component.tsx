import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Slider, Tooltip } from 'antd';
import { RotateCw, X, ZoomIn, ZoomOut } from 'lucide-react';

interface CoverCropModalProps {
  open: boolean;
  imageFile: File | null;
  onCancel: () => void;
  onConfirm: (croppedFile: File, previewUrl: string) => void;
}

const OUTPUT_WIDTH = 1200;
const OUTPUT_HEIGHT = 456;
const COVER_ASPECT = OUTPUT_WIDTH / OUTPUT_HEIGHT; // ~2.6316 (khớp khung 400x152 của ProfileModal)

const DESKTOP_MODAL_WIDTH = 560;
const MIN_STAGE_WIDTH = 280;
const CROP_INSET_X = 16;
const MIN_ZOOM = 1;
const MAX_ZOOM = 3;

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
    backgroundColor: 'rgba(15, 23, 42, 0.48)',
  },
};

const computeStageWidth = () => {
  if (typeof window === 'undefined') return DESKTOP_MODAL_WIDTH;
  return Math.max(MIN_STAGE_WIDTH, Math.min(DESKTOP_MODAL_WIDTH, window.innerWidth - 32));
};

const CoverCropModal: React.FC<CoverCropModalProps> = ({
  open,
  imageFile,
  onCancel,
  onConfirm,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const draggingRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
  });

  const [stageWidth, setStageWidth] = useState<number>(computeStageWidth);
  const stageHeight = Math.min(380, Math.max(240, Math.round(stageWidth * 0.66)));
  const cropWidth = stageWidth - CROP_INSET_X * 2;
  const cropHeight = Math.round(cropWidth / COVER_ASPECT);

  const [imgSize, setImgSize] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const onResize = () => setStageWidth(computeStageWidth());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const getEffectiveSize = useCallback(
    (rot: number) => {
      if (!imgSize) return { effW: 1, effH: 1 };
      const swapped = Math.abs(rot) % 180 === 90;
      return swapped ? { effW: imgSize.h, effH: imgSize.w } : { effW: imgSize.w, effH: imgSize.h };
    },
    [imgSize],
  );

  const clampOffset = useCallback(
    (x: number, y: number, nextZoom: number, nextRot: number) => {
      if (!imgSize) return { x: 0, y: 0 };
      const { effW, effH } = getEffectiveSize(nextRot);
      const baseScale = Math.max(cropWidth / effW, cropHeight / effH);
      const scale = baseScale * nextZoom;
      const maxX = Math.max(0, (effW * scale - cropWidth) / 2);
      const maxY = Math.max(0, (effH * scale - cropHeight) / 2);
      return {
        x: Math.min(maxX, Math.max(-maxX, x)),
        y: Math.min(maxY, Math.max(-maxY, y)),
      };
    },
    [imgSize, cropWidth, cropHeight, getEffectiveSize],
  );

  // Nạp file ảnh vào đối tượng Image khi mở hộp thoại
  useEffect(() => {
    if (!open || !imageFile) {
      imageRef.current = null;
      setImgSize(null);
      return;
    }

    const objectUrl = URL.createObjectURL(imageFile);
    const img = new Image();
    img.onload = () => {
      imageRef.current = img;
      setImgSize({ w: img.naturalWidth, h: img.naturalHeight });
      setZoom(1);
      setRotation(0);
      setOffset({ x: 0, y: 0 });
    };
    img.src = objectUrl;

    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [open, imageFile]);

  // Vẽ toàn cảnh bức ảnh đầy khung stage + lớp phủ mờ vùng ngoài khung cắt tỉ lệ 1200x456
  useEffect(() => {
    const canvas = canvasRef.current;
    const img = imageRef.current;
    if (!open || !canvas || !img || !imgSize) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = stageWidth * dpr;
    canvas.height = stageHeight * dpr;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cropX = (stageWidth - cropWidth) / 2;
    const cropY = (stageHeight - cropHeight) / 2;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, stageWidth, stageHeight);

    // Nền tối gọn cho vùng ngoài khi ảnh rộng không phủ hết chiều cao stage
    ctx.fillStyle = '#141A21';
    ctx.fillRect(0, 0, stageWidth, stageHeight);

    const { effW, effH } = getEffectiveSize(rotation);
    const baseScale = Math.max(cropWidth / effW, cropHeight / effH);
    const scale = baseScale * zoom;

    // 1. Vẽ toàn bộ ảnh tràn đầy khung stage để người dùng nhìn thấy trọn vẹn phần trên/dưới
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.translate(stageWidth / 2 + offset.x, stageHeight / 2 + offset.y);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.scale(scale, scale);
    ctx.drawImage(img, -imgSize.w / 2, -imgSize.h / 2, imgSize.w, imgSize.h);
    ctx.restore();

    // 2. Lớp phủ mờ vùng ngoài khung cắt (vẫn thấy rõ toàn bộ ảnh phía sau để dễ canh)
    ctx.save();
    ctx.fillStyle = 'rgba(10, 15, 22, 0.56)';
    ctx.beginPath();
    ctx.rect(0, 0, stageWidth, stageHeight);
    ctx.rect(cropX, cropY, cropWidth, cropHeight);
    ctx.fill('evenodd');

    // 3. Lưới 1/3 mảnh nhẹ bên trong khung cắt
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cropX + cropWidth / 3, cropY);
    ctx.lineTo(cropX + cropWidth / 3, cropY + cropHeight);
    ctx.moveTo(cropX + (cropWidth * 2) / 3, cropY);
    ctx.lineTo(cropX + (cropWidth * 2) / 3, cropY + cropHeight);
    ctx.moveTo(cropX, cropY + cropHeight / 3);
    ctx.lineTo(cropX + cropWidth, cropY + cropHeight / 3);
    ctx.moveTo(cropX, cropY + (cropHeight * 2) / 3);
    ctx.lineTo(cropX + cropWidth, cropY + (cropHeight * 2) / 3);
    ctx.stroke();

    // 4. Viền trắng sắc nét quanh đúng vùng ảnh bìa sẽ xuất ra
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(cropX + 0.75, cropY + 0.75, cropWidth - 1.5, cropHeight - 1.5);
    ctx.restore();

    ctx.restore();
  }, [open, stageWidth, stageHeight, cropWidth, cropHeight, imgSize, zoom, rotation, offset, getEffectiveSize]);

  // Hỗ trợ cuộn con lăn chuột để zoom trên PC
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!open || !canvas) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.12 : -0.12;
      setZoom((prevZoom) => {
        const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, +(prevZoom + delta).toFixed(2)));
        setOffset((prevOff) => clampOffset(prevOff.x, prevOff.y, nextZoom, rotation));
        return nextZoom;
      });
    };

    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [open, rotation, clampOffset]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: offset.x,
      originY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingRef.current.active || draggingRef.current.pointerId !== e.pointerId) return;
    const dx = e.clientX - draggingRef.current.startX;
    const dy = e.clientY - draggingRef.current.startY;
    setOffset(
      clampOffset(draggingRef.current.originX + dx, draggingRef.current.originY + dy, zoom, rotation),
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (draggingRef.current.pointerId === e.pointerId) {
      draggingRef.current.active = false;
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleZoomChange = (nextZoom: number) => {
    const bounded = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, nextZoom));
    setZoom(bounded);
    setOffset((prev) => clampOffset(prev.x, prev.y, bounded, rotation));
  };

  const handleRotate = () => {
    const nextRot = (rotation + 90) % 360;
    setRotation(nextRot);
    setOffset((prev) => clampOffset(prev.x, prev.y, zoom, nextRot));
  };

  const handleConfirm = async () => {
    const img = imageRef.current;
    if (!img || !imgSize) return;

    setExporting(true);
    try {
      const outCanvas = document.createElement('canvas');
      outCanvas.width = OUTPUT_WIDTH;
      outCanvas.height = OUTPUT_HEIGHT;
      const ctx = outCanvas.getContext('2d');
      if (!ctx) return;

      const { effW, effH } = getEffectiveSize(rotation);
      const baseScale = Math.max(cropWidth / effW, cropHeight / effH);
      const scale = baseScale * zoom;
      const ratioX = OUTPUT_WIDTH / cropWidth;
      const ratioY = OUTPUT_HEIGHT / cropHeight;
      const scaleRatio = Math.max(ratioX, ratioY);

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.translate(
        OUTPUT_WIDTH / 2 + offset.x * ratioX,
        OUTPUT_HEIGHT / 2 + offset.y * ratioY,
      );
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.scale(scale * scaleRatio, scale * scaleRatio);
      ctx.drawImage(img, -imgSize.w / 2, -imgSize.h / 2, imgSize.w, imgSize.h);

      const blob = await new Promise<Blob | null>((resolve) => {
        outCanvas.toBlob(
          (webpBlob) => {
            if (webpBlob) return resolve(webpBlob);
            outCanvas.toBlob((jpegBlob) => resolve(jpegBlob), 'image/jpeg', 0.92);
          },
          'image/webp',
          0.9,
        );
      });

      if (!blob) return;
      const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
      const croppedFile = new File([blob], `cover_${Date.now()}.${ext}`, { type: blob.type });
      const previewUrl = URL.createObjectURL(blob);
      onConfirm(croppedFile, previewUrl);
    } finally {
      setExporting(false);
    }
  };

  return (
    <Modal
      open={open}
      onCancel={exporting ? undefined : onCancel}
      centered
      destroyOnHidden
      closable={false}
      title={null}
      footer={null}
      width={stageWidth}
      styles={modalStyles}
    >
      <div className="bg-white select-none">
        {/* Thanh tiêu đề phẳng đồng bộ */}
        <div className="h-48 px-16 flex items-center justify-between border-b border-[#E5E7EB]">
          <h3 className="m-0 text-[15px] font-[520] text-[#18202A]">Chỉnh sửa ảnh bìa</h3>
          <button
            type="button"
            disabled={exporting}
            onClick={onCancel}
            aria-label="Đóng"
            className="w-28 h-28 -mr-4 rounded-full flex items-center justify-center text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#18202A] cursor-pointer transition-colors disabled:opacity-40"
          >
            <X size={17} strokeWidth={1.65} />
          </button>
        </div>

        {/* Vùng ảnh toàn cảnh tràn viền ngang, thấy trọn ảnh phía trên/dưới khung cắt */}
        <div
          className="relative bg-[#141A21] overflow-hidden cursor-grab active:cursor-grabbing"
          style={{ width: stageWidth, height: stageHeight }}
        >
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="block touch-none"
            style={{ width: stageWidth, height: stageHeight }}
          />
        </div>

        {/* Thanh điều khiển Zoom + Xoay 90° */}
        <div className="px-16 pt-12 pb-10">
          <div className="flex items-center gap-8">
            <button
              type="button"
              onClick={() => handleZoomChange(+(zoom - 0.15).toFixed(2))}
              disabled={zoom <= MIN_ZOOM}
              className="w-28 h-28 rounded-md flex items-center justify-center text-[#4B5563] hover:bg-[#F3F4F6] disabled:opacity-35 cursor-pointer transition-colors"
              title="Thu nhỏ"
            >
              <ZoomOut size={16} strokeWidth={1.8} />
            </button>

            <div className="flex-1">
              <Slider
                min={MIN_ZOOM}
                max={MAX_ZOOM}
                step={0.02}
                value={zoom}
                onChange={handleZoomChange}
                tooltip={{ formatter: (val) => `${Math.round((val || 1) * 100)}%` }}
              />
            </div>

            <button
              type="button"
              onClick={() => handleZoomChange(+(zoom + 0.15).toFixed(2))}
              disabled={zoom >= MAX_ZOOM}
              className="w-28 h-28 rounded-md flex items-center justify-center text-[#4B5563] hover:bg-[#F3F4F6] disabled:opacity-35 cursor-pointer transition-colors"
              title="Phóng to"
            >
              <ZoomIn size={16} strokeWidth={1.8} />
            </button>

            <Tooltip title="Xoay 90°">
              <button
                type="button"
                onClick={handleRotate}
                className="w-30 h-30 rounded-md border border-[#D8DEE6] flex items-center justify-center text-[#4B5563] hover:text-primary hover:border-primary/40 hover:bg-[#F8FAFC] cursor-pointer transition-colors ml-2"
              >
                <RotateCw size={15} strokeWidth={1.8} />
              </button>
            </Tooltip>
          </div>

          <p className="text-[12px] font-[450] text-[#5C6672] text-center m-0 mt-4">
            Kéo ảnh để canh vùng sáng làm ảnh bìa · cuộn chuột để phóng to
          </p>
        </div>

        {/* Thanh nút hành động phẳng */}
        <div className="px-16 py-12 border-t border-[#E5E7EB] bg-[#FAFAFB] flex items-center justify-end gap-8">
          <button
            type="button"
            disabled={exporting}
            onClick={onCancel}
            className="h-36 px-16 rounded-lg border border-[#D8DEE6] bg-white hover:bg-[#F3F4F6] text-[13.5px] font-medium text-[#18202A] cursor-pointer transition-colors disabled:opacity-50"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={exporting || !imgSize}
            onClick={handleConfirm}
            className="h-36 px-18 rounded-lg bg-primary hover:bg-primary/90 text-[13.5px] font-medium text-white inline-flex items-center justify-center gap-6 cursor-pointer transition-colors disabled:opacity-55"
          >
            {exporting && (
              <span className="w-12 h-12 rounded-full border-[1.5px] border-white/85 border-t-transparent animate-spin shrink-0" />
            )}
            <span>Cắt &amp; Sử dụng</span>
          </button>
        </div>
      </div>
    </Modal>
  );
};

export default CoverCropModal;
