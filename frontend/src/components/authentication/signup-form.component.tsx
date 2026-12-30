import { useEffect, useRef, useState } from 'react';
import { useNavigate, Link } from 'react-router';
import { Typography, Card, Form, Input, Button } from 'antd';
import { ArrowLeft, Camera, Check, Loader2, X } from 'lucide-react';
import Avatar from 'react-avatar';
import useAuthenticationStore from '@/stores/authentication.store';
import AuthenticationService from '@/services/authentication.service';
import type {
  AvailabilityStatus,
  SignupOtpRequestPayload,
} from '@/interfaces/authentication.interface';
import AvatarCropModal from '@/components/ui/avatar-crop-modal.component';

const USERNAME_REGEX = /^[a-z0-9._]{3,30}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const validateUsernameLocally = (raw: string): string | null => {
  const value = raw.trim().toLowerCase();
  if (!value) return null;
  if (!USERNAME_REGEX.test(value)) {
    return '3–30 ký tự, chỉ gồm chữ thường không dấu, số, dấu chấm (.) hoặc gạch dưới (_).';
  }
  if (value.startsWith('.') || value.endsWith('.') || value.includes('..')) {
    return 'Không được bắt đầu/kết thúc bằng dấu chấm hoặc có 2 dấu chấm liên tiếp.';
  }
  return null;
};

const validateEmailLocally = (raw: string): string | null => {
  const value = raw.trim().toLowerCase();
  if (!value) return null;
  if (!EMAIL_REGEX.test(value)) {
    return 'Địa chỉ email không đúng định dạng.';
  }
  return null;
};

interface FieldCheckState {
  status: AvailabilityStatus;
  message?: string;
}

type SignupStep = 'form' | 'otp' | 'avatar';

export function SignupForm({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  const navigate = useNavigate();
  const [form] = Form.useForm<SignupOtpRequestPayload>();

  const user = useAuthenticationStore((s) => s.user);
  const loading = useAuthenticationStore((s) => s.loading);
  const requestSignupOtp = useAuthenticationStore((s) => s.requestSignupOtp);
  const resendSignupOtp = useAuthenticationStore((s) => s.resendSignupOtp);
  const verifySignupOtp = useAuthenticationStore((s) => s.verifySignupOtp);
  const updateAvatar = useAuthenticationStore((s) => s.updateAvatar);

  const [step, setStep] = useState<SignupStep>('form');

  const [usernameInput, setUsernameInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [usernameCheck, setUsernameCheck] = useState<FieldCheckState>({ status: 'idle' });
  const [emailCheck, setEmailCheck] = useState<FieldCheckState>({ status: 'idle' });

  const [draftValues, setDraftValues] = useState<SignupOtpRequestPayload | null>(null);
  const [pendingEmail, setPendingEmail] = useState('');
  const [devFallback, setDevFallback] = useState(false);
  const [otpValue, setOtpValue] = useState('');
  const [otpError, setOtpError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  // Bước 3: Chọn & cắt ảnh đại diện 1:1 sau khi xác thực email thành công
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [rawAvatarFile, setRawAvatarFile] = useState<File | null>(null);
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [croppedAvatarFile, setCroppedAvatarFile] = useState<File | null>(null);
  const [croppedPreviewUrl, setCroppedPreviewUrl] = useState<string>('');

  // Giải phóng blob URL xem trước khi unmount
  useEffect(() => {
    return () => {
      if (croppedPreviewUrl) URL.revokeObjectURL(croppedPreviewUrl);
    };
  }, [croppedPreviewUrl]);

  // Kiểm tra realtime username (debounce 400ms + AbortController chống race condition)
  useEffect(() => {
    const trimmed = usernameInput.trim().toLowerCase();
    if (!trimmed) {
      setUsernameCheck({ status: 'idle' });
      return;
    }

    setUsernameCheck((prev) => (prev.status === 'idle' ? prev : { status: 'idle' }));
    const controller = new AbortController();

    const timer = setTimeout(async () => {
      const localError = validateUsernameLocally(trimmed);
      if (localError) {
        setUsernameCheck({ status: 'invalid', message: localError });
        return;
      }

      setUsernameCheck({ status: 'checking' });
      try {
        const res = await AuthenticationService.checkAvailability(
          { username: trimmed },
          controller.signal,
        );
        const info = res.username;
        if (!info) return;
        if (!info.valid) {
          setUsernameCheck({ status: 'invalid', message: info.message });
        } else if (info.available) {
          setUsernameCheck({ status: 'available', message: 'Tên đăng nhập khả dụng' });
        } else {
          setUsernameCheck({
            status: 'taken',
            message: info.message || 'Tên đăng nhập đã được sử dụng.',
          });
        }
      } catch (err: unknown) {
        if ((err as { name?: string })?.name === 'CanceledError') return;
        setUsernameCheck({ status: 'idle' });
      }
    }, 400);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [usernameInput]);

  // Kiểm tra realtime email (debounce 400ms + AbortController)
  useEffect(() => {
    const trimmed = emailInput.trim().toLowerCase();
    if (!trimmed) {
      setEmailCheck({ status: 'idle' });
      return;
    }

    setEmailCheck((prev) => (prev.status === 'idle' ? prev : { status: 'idle' }));
    const controller = new AbortController();

    const timer = setTimeout(async () => {
      const localError = validateEmailLocally(trimmed);
      if (localError) {
        setEmailCheck({ status: 'invalid', message: localError });
        return;
      }

      setEmailCheck({ status: 'checking' });
      try {
        const res = await AuthenticationService.checkAvailability(
          { email: trimmed },
          controller.signal,
        );
        const info = res.email;
        if (!info) return;
        if (!info.valid) {
          setEmailCheck({ status: 'invalid', message: info.message });
        } else if (info.available) {
          setEmailCheck({ status: 'available', message: 'Email có thể sử dụng' });
        } else {
          setEmailCheck({
            status: 'taken',
            message: info.message || 'Email này đã được đăng ký tài khoản.',
          });
        }
      } catch (err: unknown) {
        if ((err as { name?: string })?.name === 'CanceledError') return;
        setEmailCheck({ status: 'idle' });
      }
    }, 400);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [emailInput]);

  // Bộ đếm ngược thời gian gửi lại mã OTP
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleRequestOtp = async (values: SignupOtpRequestPayload) => {
    if (usernameCheck.status === 'taken' || usernameCheck.status === 'invalid') return;
    if (emailCheck.status === 'taken' || emailCheck.status === 'invalid') return;

    const normalizedPayload: SignupOtpRequestPayload = {
      firstName: values.firstName.trim(),
      lastName: values.lastName.trim(),
      username: values.username.trim().toLowerCase(),
      email: values.email.trim().toLowerCase(),
      password: values.password,
    };

    const result = await requestSignupOtp(normalizedPayload);
    if (result.ok && result.data) {
      setDraftValues(normalizedPayload);
      setPendingEmail(result.data.email);
      setDevFallback(Boolean(result.data.devFallback));
      setCooldown(result.data.cooldownSeconds || 60);
      setOtpValue('');
      setOtpError(null);
      setStep('otp');
    } else if (result.retryAfter) {
      setCooldown(result.retryAfter);
    }
  };

  const handleResendOtp = async () => {
    if (cooldown > 0 || !pendingEmail || loading) return;
    const result = await resendSignupOtp(pendingEmail);
    if (result.ok && result.data) {
      setDevFallback(Boolean(result.data.devFallback));
      setCooldown(result.data.cooldownSeconds || 60);
      setOtpValue('');
      setOtpError(null);
    } else if (result.retryAfter) {
      setCooldown(result.retryAfter);
    }
  };

  const handleVerifyOtp = async () => {
    const cleanOtp = otpValue.trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      setOtpError('Vui lòng nhập đủ 6 chữ số xác thực.');
      return;
    }

    setOtpError(null);
    const result = await verifySignupOtp({
      email: pendingEmail,
      otp: cleanOtp,
    });

    if (result.ok) {
      setStep('avatar');
    } else if (result.message) {
      setOtpError(result.message);
    }
  };

  const handleBackToForm = () => {
    setStep('form');
    setOtpError(null);
    if (draftValues) {
      requestAnimationFrame(() => {
        form.setFieldsValue(draftValues);
      });
    }
  };

  const handleAvatarFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setRawAvatarFile(file);
    setCropModalOpen(true);
  };

  const handleCropConfirmed = (croppedFile: File, previewUrl: string) => {
    setCroppedPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return previewUrl;
    });
    setCroppedAvatarFile(croppedFile);
    setCropModalOpen(false);
    setRawAvatarFile(null);
  };

  const handleSaveAvatarAndEnter = async () => {
    if (!croppedAvatarFile) {
      avatarInputRef.current?.click();
      return;
    }
    const ok = await updateAvatar(croppedAvatarFile);
    if (ok) {
      navigate('/chat', { replace: true });
    }
  };

  const renderStatusSuffix = (state: FieldCheckState) => {
    if (state.status === 'checking') {
      return <Loader2 size={15} className="text-[#5C6672] animate-spin" />;
    }
    if (state.status === 'available') {
      return <Check size={15} strokeWidth={2.2} className="text-primary" />;
    }
    if (state.status === 'taken' || state.status === 'invalid') {
      return <X size={15} strokeWidth={2.2} className="text-error" />;
    }
    // Luôn giữ node suffix tồn tại để AntD Input không bị remount gây mất focus khi bắt đầu gõ
    return <span className="inline-block w-14" />;
  };

  const isSubmitBlocked =
    loading ||
    usernameCheck.status === 'checking' ||
    usernameCheck.status === 'taken' ||
    usernameCheck.status === 'invalid' ||
    emailCheck.status === 'checking' ||
    emailCheck.status === 'taken' ||
    emailCheck.status === 'invalid';

  const displayName =
    user?.displayName ||
    (draftValues ? `${draftValues.firstName} ${draftValues.lastName}` : 'Vietalk');

  const stepIndex = step === 'form' ? 1 : step === 'otp' ? 2 : 3;

  return (
    <Card
      {...props}
      className={`border-none! w-full! [&_.ant-card-body]:p-16! sm:[&_.ant-card-body]:p-24! ${className || ''}`}
    >
      {/* Thanh tiến trình 3 bước tối giản */}
      <div className="flex items-center gap-6 mb-18">
        {[1, 2, 3].map((idx) => (
          <div
            key={idx}
            className={`h-4 flex-1 rounded-full transition-colors duration-200 ${
              idx <= stepIndex ? 'bg-primary' : 'bg-gray-200'
            }`}
          />
        ))}
      </div>

      {step === 'form' && (
        <>
          <Typography.Title level={3} className="mb-4! font-[520]! text-[#18202A]!">
            Đăng ký
          </Typography.Title>
          <Typography.Text className="block! mb-18! text-[#4B5563]! font-[450]! text-[13.5px]!">
            Chào mừng bạn đến với Vietalk, vui lòng điền thông tin để tạo tài khoản!
          </Typography.Text>

          <Form
            form={form}
            layout="vertical"
            onFinish={handleRequestOtp}
            className="[&_.ant-form-item]:mb-14"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-10">
              <Form.Item
                name="firstName"
                label="Họ"
                rules={[
                  { required: true, whitespace: true, message: 'Họ không được để trống.' },
                  { max: 50, message: 'Họ tối đa 50 ký tự.' },
                ]}
              >
                <Input placeholder="Nguyễn" className="h-44! w-full!" disabled={loading} />
              </Form.Item>

              <Form.Item
                name="lastName"
                label="Tên"
                rules={[
                  { required: true, whitespace: true, message: 'Tên không được để trống.' },
                  { max: 50, message: 'Tên tối đa 50 ký tự.' },
                ]}
              >
                <Input placeholder="Minh Trí" className="h-44! w-full!" disabled={loading} />
              </Form.Item>
            </div>

            <Form.Item
              name="username"
              label="Tên đăng nhập"
              validateTrigger={['onBlur', 'onSubmit']}
              validateStatus={
                usernameCheck.status === 'taken' || usernameCheck.status === 'invalid'
                  ? 'error'
                  : usernameCheck.status === 'checking'
                    ? 'validating'
                    : undefined
              }
              help={
                usernameCheck.status === 'checking' ? (
                  <span className="text-[12px] font-[450] text-[#5C6672]">Đang kiểm tra tên đăng nhập...</span>
                ) : usernameCheck.status === 'available' ? (
                  <span className="text-[12px] text-primary">{usernameCheck.message}</span>
                ) : usernameCheck.status === 'taken' || usernameCheck.status === 'invalid' ? (
                  <span className="text-[12px] text-error">{usernameCheck.message}</span>
                ) : undefined
              }
              rules={[
                { required: true, whitespace: true, message: 'Vui lòng nhập tên đăng nhập.' },
                {
                  validator: async (_, value: string) => {
                    if (!value) return;
                    const err = validateUsernameLocally(value);
                    if (err) throw new Error(err);
                  },
                },
              ]}
            >
              <Input
                placeholder="vd: minhtri.2026"
                className="h-44!"
                disabled={loading}
                autoComplete="username"
                suffix={renderStatusSuffix(usernameCheck)}
                onChange={(e) => setUsernameInput(e.target.value)}
              />
            </Form.Item>

            <Form.Item
              name="email"
              label="Email xác thực"
              validateTrigger={['onBlur', 'onSubmit']}
              validateStatus={
                emailCheck.status === 'taken' || emailCheck.status === 'invalid'
                  ? 'error'
                  : emailCheck.status === 'checking'
                    ? 'validating'
                    : undefined
              }
              help={
                emailCheck.status === 'checking' ? (
                  <span className="text-[12px] font-[450] text-[#5C6672]">Đang kiểm tra email...</span>
                ) : emailCheck.status === 'available' ? (
                  <span className="text-[12px] text-primary">{emailCheck.message}</span>
                ) : emailCheck.status === 'taken' || emailCheck.status === 'invalid' ? (
                  <span className="text-[12px] text-error">{emailCheck.message}</span>
                ) : undefined
              }
              rules={[
                { required: true, whitespace: true, message: 'Vui lòng nhập địa chỉ email.' },
                {
                  validator: async (_, value: string) => {
                    if (!value) return;
                    const err = validateEmailLocally(value);
                    if (err) throw new Error(err);
                  },
                },
              ]}
            >
              <Input
                placeholder="ban@example.com"
                type="email"
                className="h-44!"
                disabled={loading}
                autoComplete="email"
                suffix={renderStatusSuffix(emailCheck)}
                onChange={(e) => setEmailInput(e.target.value)}
              />
            </Form.Item>

            <Form.Item
              name="password"
              label="Mật khẩu"
              rules={[
                { required: true, message: 'Vui lòng nhập mật khẩu.' },
                { min: 6, message: 'Mật khẩu phải có ít nhất 6 ký tự.' },
                { max: 128, message: 'Mật khẩu tối đa 128 ký tự.' },
              ]}
            >
              <Input.Password
                placeholder="Tối thiểu 6 ký tự"
                className="h-44!"
                disabled={loading}
                autoComplete="new-password"
              />
            </Form.Item>

            <Form.Item className="mb-10!">
              <Button
                htmlType="submit"
                type="primary"
                className="h-46! mt-10! shadow-none! w-full! font-medium!"
                loading={loading}
                disabled={isSubmitBlocked}
              >
                Tiếp tục xác thực email
              </Button>
            </Form.Item>
          </Form>

          <div className="text-center text-[13.5px] font-[450] text-[#4B5563]">
            Bạn đã có tài khoản?{' '}
            <Link to="/signin" className="font-medium underline text-primary! underline-offset-4">
              Đăng nhập
            </Link>
          </div>
        </>
      )}

      {step === 'otp' && (
        <div className="py-2">
          <button
            type="button"
            onClick={handleBackToForm}
            disabled={loading}
            className="inline-flex items-center gap-6 text-[13px] font-[450] text-[#4B5563] hover:text-[#18202A] cursor-pointer transition-colors mb-16 disabled:opacity-50"
          >
            <ArrowLeft size={14} strokeWidth={1.65} />
            <span>Quay lại chỉnh sửa</span>
          </button>

          <Typography.Title level={3} className="mb-6! font-[520]! text-[#18202A]!">
            Xác thực địa chỉ email
          </Typography.Title>

          <Typography.Text className="block! text-[#4B5563]! font-[450]! text-[13.5px]! leading-relaxed!">
            Nhập mã 6 chữ số đã được gửi tới
            <span className="block font-medium text-[#18202A] mt-2 wrap-break-words">
              {pendingEmail}
            </span>
          </Typography.Text>

          {devFallback && (
            <div className="mt-12 px-12 py-8 rounded-lg bg-[#E3F5F2] border border-[#CFE8E3] text-[12px] text-[#1F4E46] w-full">
              Chưa cấu hình SMTP trong <code>backend/.env</code> — bạn xem mã OTP tại cửa sổ
              terminal đang chạy backend nhé.
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (otpValue.length === 6 && !loading) {
                handleVerifyOtp();
              }
            }}
            className="w-full flex flex-col items-center"
          >
            <div className="mt-24 mb-8 w-full flex justify-center [&_.ant-otp]:gap-6! sm:[&_.ant-otp]:gap-8! [&_.ant-otp-input]:w-40! [&_.ant-otp-input]:h-46! sm:[&_.ant-otp-input]:w-48! sm:[&_.ant-otp-input]:h-50! [&_.ant-otp-input]:text-[18px]! [&_.ant-otp-input]:font-medium!">
              <Input.OTP
                length={6}
                size="large"
                value={otpValue}
                disabled={loading}
                formatter={(str) => str.replace(/\D/g, '')}
                onChange={(val) => {
                  setOtpValue(val);
                  if (otpError) setOtpError(null);
                }}
              />
            </div>

            {otpError && (
              <div className="text-[12.5px] text-error mt-4 text-center">{otpError}</div>
            )}

            <Button
              htmlType="submit"
              type="primary"
              size="large"
              loading={loading}
              disabled={otpValue.length < 6}
              className="w-full! h-46! mt-20! shadow-none! font-medium!"
            >
              Xác thực email
            </Button>
          </form>

          <div className="mt-16 text-center text-[13px] font-[450] text-[#4B5563]">
            Không nhận được mã?{' '}
            {cooldown > 0 ? (
              <span className="font-[450] text-[#5C6672] tabular-nums">
                Gửi lại sau {cooldown}s
              </span>
            ) : (
              <button
                type="button"
                onClick={handleResendOtp}
                disabled={loading}
                className="font-medium text-primary hover:underline cursor-pointer disabled:opacity-50"
              >
                Gửi lại mã mới
              </button>
            )}
          </div>
        </div>
      )}

      {step === 'avatar' && (
        <div className="py-4 flex flex-col items-center text-center">
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="hidden"
            onChange={handleAvatarFilePicked}
          />

          <Typography.Title level={3} className="mb-6! font-[520]! text-[#18202A]! w-full text-left!">
            Chọn ảnh đại diện
          </Typography.Title>
          <Typography.Text className="block! w-full text-left! text-[#4B5563]! font-[450]! text-[13.5px]!">
            Tài khoản đã được kích hoạt. Thêm ảnh đại diện để bạn bè dễ dàng nhận ra bạn.
          </Typography.Text>

          {/* Vòng tròn Avatar + nút Camera bấm để chọn/đổi ảnh */}
          <div className="relative mt-24 mb-10">
            <button
              type="button"
              onClick={() => avatarInputRef.current?.click()}
              disabled={loading}
              className="relative w-120 h-120 rounded-full overflow-hidden border-3 border-[#E3F5F2] shadow-sm flex items-center justify-center cursor-pointer group focus:outline-none"
              title="Chọn ảnh đại diện"
            >
              {croppedPreviewUrl ? (
                <img
                  src={croppedPreviewUrl}
                  alt={displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Avatar
                  name={displayName}
                  size="120"
                  round={true}
                  maxInitials={2}
                  color="var(--color-primary)"
                />
              )}

              <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center">
                <Camera
                  size={22}
                  strokeWidth={1.8}
                  className="text-white opacity-0 group-hover:opacity-100 transition-opacity"
                />
              </div>
            </button>

            <button
              type="button"
              onClick={() => avatarInputRef.current?.click()}
              disabled={loading}
              className="absolute bottom-2 right-2 w-34 h-34 rounded-full bg-white border border-gray-200 shadow-sm text-gray-700 hover:text-primary hover:border-primary/40 flex items-center justify-center cursor-pointer transition-colors"
              title="Tải ảnh lên"
            >
              <Camera size={16} strokeWidth={1.8} />
            </button>
          </div>

          <div className="text-[15px] font-medium text-[#18202A]">{displayName}</div>
          {croppedPreviewUrl && (
            <button
              type="button"
              onClick={() => avatarInputRef.current?.click()}
              disabled={loading}
              className="mt-4 text-[12.5px] font-medium text-primary hover:underline cursor-pointer"
            >
              Chọn ảnh khác
            </button>
          )}

          <Button
            type="primary"
            size="large"
            loading={loading}
            onClick={handleSaveAvatarAndEnter}
            className="w-full! h-46! mt-24! shadow-none! font-medium!"
          >
            {croppedAvatarFile ? 'Lưu ảnh & Bắt đầu trò chuyện' : 'Chọn ảnh đại diện'}
          </Button>

          <Button
            type="text"
            disabled={loading}
            onClick={() => navigate('/chat', { replace: true })}
            className="w-full! h-40! mt-8! text-[#4B5563]! hover:text-[#18202A]!"
          >
            Bỏ qua, vào trò chuyện ngay
          </Button>

          <AvatarCropModal
            open={cropModalOpen}
            imageFile={rawAvatarFile}
            onCancel={() => {
              setCropModalOpen(false);
              setRawAvatarFile(null);
            }}
            onConfirm={handleCropConfirmed}
          />
        </div>
      )}
    </Card>
  );
}
