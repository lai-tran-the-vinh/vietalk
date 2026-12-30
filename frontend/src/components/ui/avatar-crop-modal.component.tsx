import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Modal, Slider, Tooltip } from 'antd';
import { RotateCw, ZoomIn, ZoomOut } from 'lucide-react';

interface AvatarCropModalProps {
  open: boolean;
  imageFile: File | null;
  onCancel: () => void;
  onConfirm: (croppedFile: File, previewUrl: string) => void;
}

const DESKTOP_STAGE_SIZE = 368;
const MIN_STAGE_SIZE = 240;
const OUTPUT_SIZE = 512;
const MIN_ZOOM = 1;
const MAX_ZOOM = 3;

const computeStageSize = () => {
  if (typeof window === 'undefined') return DESKTOP_STAGE_SIZE;
  return Math.max(MIN_STAGE_SIZE, Math.min(DESKTOP_STAGE_SIZE, window.innerWidth - 80));
};

const AvatarCropModal: React.FC<AvatarCropModalProps> = ({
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

  const [stageSize, setStageSize] = useState<number>(computeStageSize);
  const [imgSize, setImgSize] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [exporting, setExporting] = useState(false);

  // Giữ khung cắt to thoáng trên PC (368px) nhưng vẫn gọn vừa màn hình nhỏ từ 320px
  useEffect(() => {
    const onResize = () => setStageSize(computeStageSize());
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
      const baseScale = Math.max(stageSize / effW, stageSize / effH);
      const scale = baseScale * nextZoom;
      const maxX = Math.max(0, (effW * scale - stageSize) / 2);
      const maxY = Math.max(0, (effH * scale - stageSize) / 2);
      return {
        x: Math.min(maxX, Math.max(-maxX, x)),
        y: Math.min(maxY, Math.max(-maxY, y)),
      };
    },
    [imgSize, stageSize, getEffectiveSize],
  );

  // Nạp file ảnh vào Image object khi mở modal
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

  // Vẽ khung xem trước lên Canvas (khớp tuyệt đối 100% với ảnh xuất ra)
  useEffect(() => {
    const canvas = canvasRef.current;
    const img = imageRef.current;
    if (!open || !canvas || !img || !imgSize) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = stageSize * dpr;
    canvas.height = stageSize * dpr;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, stageSize, stageSize);
    ctx.fillStyle = '#F3F4F6';
    ctx.fillRect(0, 0, stageSize, stageSize);

    const { effW, effH } = getEffectiveSize(rotation);
    const baseScale = Math.max(stageSize / effW, stageSize / effH);
    const scale = baseScale * zoom;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.translate(stageSize / 2 + offset.x, stageSize / 2 + offset.y);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.scale(scale, scale);
    ctx.drawImage(img, -imgSize.w / 2, -imgSize.h / 2, imgSize.w, imgSize.h);
    ctx.restore();

    // Mặt nạ tối nhẹ ở 4 góc ngoài vòng tròn cắt 1:1 (vòng tròn chạm sát khung, không thừa viền đen)
    const circleRadius = stageSize / 2 - 1;
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.rect(0, 0, stageSize, stageSize);
    ctx.arc(stageSize / 2, stageSize / 2, circleRadius, 0, Math.PI * 2, true);
    ctx.fill('evenodd');

    // Viền trắng mảnh sắc nét quanh vùng tròn
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(stageSize / 2, stageSize / 2, circleRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }, [open, stageSize, imgSize, zoom, rotation, offset, getEffectiveSize]);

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
      outCanvas.width = OUTPUT_SIZE;
      outCanvas.height = OUTPUT_SIZE;
      const ctx = outCanvas.getContext('2d');
      if (!ctx) return;

      const { effW, effH } = getEffectiveSize(rotation);
      const baseScale = Math.max(stageSize / effW, stageSize / effH);
      const scale = baseScale * zoom;
      const ratio = OUTPUT_SIZE / stageSize;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.translate(OUTPUT_SIZE / 2 + offset.x * ratio, OUTPUT_SIZE / 2 + offset.y * ratio);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.scale(scale * ratio, scale * ratio);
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
      const croppedFile = new File([blob], `avatar_${Date.now()}.${ext}`, { type: blob.type });
      const previewUrl = URL.createObjectURL(blob);
      onConfirm(croppedFile, previewUrl);
    } finally {
      setExporting(false);
    }
  };

  return (
    <Modal
      open={open}
      title={<span className="text-[15.5px] font-[520] text-[#18202A]">Chỉnh sửa ảnh đại diện</span>}
      onCancel={onCancel}
      centered
      destroyOnHidden
      width={480}
      footer={
        <div className="flex items-center justify-end gap-8 pt-8">
          <Button onClick={onCancel} disabled={exporting} className="h-38! px-18! shadow-none!">
            Hủy
          </Button>
          <Button
            type="primary"
            onClick={handleConfirm}
            loading={exporting}
            disabled={!imgSize}
            className="h-38! px-20! shadow-none!"
          >
            Cắt &amp; Sử dụng
          </Button>
        </div>
      }
    >
      <div className="flex flex-col items-center pt-8 select-none">
        {/* Khung kéo chỉnh ảnh 1:1 full khung, không viền đen thừa */}
        <div
          className="rounded-lg overflow-hidden bg-gray-100 border border-gray-200 cursor-grab active:cursor-grabbing"
          style={{ width: stageSize, height: stageSize }}
        >
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="block touch-none"
            style={{ width: stageSize, height: stageSize }}
          />
        </div>

        <p className="text-[12.5px] font-[450] text-[#4B5563] mt-12 mb-6">
          Kéo để canh giữa khuôn mặt, cuộn chuột hoặc kéo thanh trượt để phóng to
        </p>

        {/* Thanh điều khiển Zoom + Xoay 90° */}
        <div className="w-full flex items-center gap-8" style={{ maxWidth: stageSize }}>
          <button
            type="button"
            onClick={() => handleZoomChange(+(zoom - 0.15).toFixed(2))}
            disabled={zoom <= MIN_ZOOM}
            className="w-28 h-28 rounded-md flex items-center justify-center text-gray-600 hover:bg-gray-100 disabled:opacity-35 cursor-pointer transition-colors"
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
            className="w-28 h-28 rounded-md flex items-center justify-center text-gray-600 hover:bg-gray-100 disabled:opacity-35 cursor-pointer transition-colors"
            title="Phóng to"
          >
            <ZoomIn size={16} strokeWidth={1.8} />
          </button>

          <Tooltip title="Xoay 90°">
            <button
              type="button"
              onClick={handleRotate}
              className="w-30 h-30 rounded-md border border-gray-200 flex items-center justify-center text-gray-600 hover:text-primary hover:border-primary/40 hover:bg-gray-50 cursor-pointer transition-colors ml-2"
            >
              <RotateCw size={15} strokeWidth={1.8} />
            </button>
          </Tooltip>
        </div>
      </div>
    </Modal>
  );
};

export default AvatarCropModal;
