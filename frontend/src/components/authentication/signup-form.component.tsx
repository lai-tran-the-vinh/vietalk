import { useEffect, useRef, useState } from 'react';
import { useNavigate, Link } from 'react-router';
import { Typography, Card, Form, Input, Button, Flex, Upload, Avatar } from 'antd';
import {
  ArrowLeftOutlined,
  CheckCircleFilled,
  CloseCircleFilled,
  CloudUploadOutlined,
  LoadingOutlined,
  MailOutlined,
} from '@ant-design/icons';
import useAuthenticationStore from '@/stores/authentication.store';
import AuthenticationService from '@/services/authentication.service';
import type {
  AvailabilityStatus,
  SignupOtpRequestPayload,
} from '@/interfaces/authentication.interface';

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

export function SignupForm({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  const navigate = useNavigate();
  const [form] = Form.useForm<SignupOtpRequestPayload>();

  const loading = useAuthenticationStore((s) => s.loading);
  const requestSignupOtp = useAuthenticationStore((s) => s.requestSignupOtp);
  const resendSignupOtp = useAuthenticationStore((s) => s.resendSignupOtp);
  const verifySignupOtp = useAuthenticationStore((s) => s.verifySignupOtp);

  const [step, setStep] = useState<'form' | 'otp'>('form');
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string>('');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const uploadedAvatarUrlRef = useRef<string>('');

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

  // Giải phóng blob URL ảnh đại diện khi unmount
  useEffect(() => {
    return () => {
      if (avatarPreviewUrl) URL.revokeObjectURL(avatarPreviewUrl);
    };
  }, [avatarPreviewUrl]);

  // Kiểm tra realtime username (debounce 400ms + AbortController chống race condition)
  useEffect(() => {
    const trimmed = usernameInput.trim().toLowerCase();
    if (!trimmed) {
      setUsernameCheck({ status: 'idle' });
      return;
    }

    const localError = validateUsernameLocally(trimmed);
    if (localError) {
      setUsernameCheck({ status: 'invalid', message: localError });
      return;
    }

    setUsernameCheck({ status: 'checking' });
    const controller = new AbortController();

    const timer = setTimeout(async () => {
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

    const localError = validateEmailLocally(trimmed);
    if (localError) {
      setEmailCheck({ status: 'invalid', message: localError });
      return;
    }

    setEmailCheck({ status: 'checking' });
    const controller = new AbortController();

    const timer = setTimeout(async () => {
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

  const handleBeforeUpload = (file: File) => {
    setAvatarFile(file);
    uploadedAvatarUrlRef.current = '';
    setAvatarPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
    return false;
  };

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
      avatarFile,
      cachedAvatarUrl: uploadedAvatarUrlRef.current || undefined,
    });

    if (result.uploadedAvatarUrl) {
      uploadedAvatarUrlRef.current = result.uploadedAvatarUrl;
    }

    if (result.ok) {
      navigate('/chat', { replace: true });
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

  const renderStatusSuffix = (state: FieldCheckState) => {
    if (state.status === 'checking') {
      return <LoadingOutlined className="text-gray-400" />;
    }
    if (state.status === 'available') {
      return <CheckCircleFilled className="text-primary" />;
    }
    if (state.status === 'taken' || state.status === 'invalid') {
      return <CloseCircleFilled className="text-error" />;
    }
    return null;
  };

  const isSubmitBlocked =
    loading ||
    usernameCheck.status === 'checking' ||
    usernameCheck.status === 'taken' ||
    usernameCheck.status === 'invalid' ||
    emailCheck.status === 'checking' ||
    emailCheck.status === 'taken' ||
    emailCheck.status === 'invalid';

  return (
    <Card
      {...props}
      className={`border-none! w-full! [&_.ant-card-body]:p-16! sm:[&_.ant-card-body]:p-24! ${className || ''}`}
    >
      {step === 'form' ? (
        <>
          <Typography.Title level={3} className="mb-4! font-medium!">
            Đăng ký
          </Typography.Title>
          <Typography.Text className="block! mb-14! text-gray-500!">
            Chào mừng bạn đến với Vietalk, vui lòng điền thông tin để tạo tài khoản!
          </Typography.Text>

          <Form
            form={form}
            layout="vertical"
            onFinish={handleRequestOtp}
            className="pt-8! [&_.ant-form-item]:mb-14"
          >
            <Flex justify="center" className="mb-20">
              <Upload.Dragger
                name="avatar"
                showUploadList={false}
                beforeUpload={handleBeforeUpload}
                accept="image/*"
                disabled={loading}
                className="w-full! bg-gray-50! hover:bg-gray-100! border-dashed! border-2! border-gray-300! hover:border-primary! rounded-xl! transition-colors! p-8! md:p-12!"
              >
                <Flex align="center" gap={14} className="text-left px-4">
                  <div className="shrink-0">
                    {avatarPreviewUrl ? (
                      <Avatar
                        size={{ xs: 52, sm: 56, md: 60, lg: 60, xl: 60, xxl: 60 }}
                        src={avatarPreviewUrl}
                        className="border border-gray-200 shadow-sm"
                      />
                    ) : (
                      <div className="w-52 h-52 md:w-60 md:h-60 rounded-full bg-white flex items-center justify-center shadow-sm border border-gray-200">
                        <CloudUploadOutlined className="text-xl md:text-2xl text-gray-400" />
                      </div>
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <Typography.Text className="block! text-gray-700! font-medium! mb-2! text-[13px]! md:text-[14px]!">
                      {avatarPreviewUrl ? 'Thay đổi ảnh đại diện' : 'Kéo thả ảnh đại diện'}
                    </Typography.Text>
                    <Typography.Text className="block! text-gray-400! text-[11px]! md:text-xs!">
                      Tùy chọn — sẽ được tải lên sau khi xác thực email
                    </Typography.Text>
                  </div>
                </Flex>
              </Upload.Dragger>
            </Flex>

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
              validateStatus={
                usernameCheck.status === 'taken' || usernameCheck.status === 'invalid'
                  ? 'error'
                  : usernameCheck.status === 'checking'
                    ? 'validating'
                    : undefined
              }
              help={
                usernameCheck.status === 'checking' ? (
                  <span className="text-[12px] text-gray-400">Đang kiểm tra tên đăng nhập...</span>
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
              validateStatus={
                emailCheck.status === 'taken' || emailCheck.status === 'invalid'
                  ? 'error'
                  : emailCheck.status === 'checking'
                    ? 'validating'
                    : undefined
              }
              help={
                emailCheck.status === 'checking' ? (
                  <span className="text-[12px] text-gray-400">Đang kiểm tra email...</span>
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
                className="h-46! mt-12! shadow-none! w-full! font-medium!"
                loading={loading}
                disabled={isSubmitBlocked}
              >
                Tiếp tục xác thực email
              </Button>
            </Form.Item>
          </Form>

          <div className="text-center text-sm text-gray-600">
            Bạn đã có tài khoản?{' '}
            <Link to="/signin" className="underline text-primary! underline-offset-4">
              Đăng nhập
            </Link>
          </div>
        </>
      ) : (
        <div className="py-6">
          <button
            type="button"
            onClick={handleBackToForm}
            disabled={loading}
            className="inline-flex items-center gap-6 text-[13px] text-gray-500 hover:text-gray-800 cursor-pointer transition-colors mb-18 disabled:opacity-50"
          >
            <ArrowLeftOutlined style={{ fontSize: 13 }} />
            <span>Quay lại chỉnh sửa</span>
          </button>

          <div className="flex flex-col items-center text-center">
            <div className="w-54 h-54 rounded-full bg-[#E3F5F2] text-primary flex items-center justify-center mb-14">
              <MailOutlined style={{ fontSize: 24 }} />
            </div>

            <Typography.Title level={4} className="mb-6! font-semibold!">
              Xác thực địa chỉ email
            </Typography.Title>

            <Typography.Text className="text-gray-600! text-[13.5px]! leading-relaxed! max-w-360">
              Nhập mã xác thực gồm <strong>6 chữ số</strong> đã được gửi đến{' '}
              <span className="font-semibold text-gray-900 break-all">{pendingEmail}</span>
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
              <div className="mt-22 mb-8 w-full flex justify-center [&_.ant-otp]:gap-6! sm:[&_.ant-otp]:gap-8! [&_.ant-otp-input]:w-38! [&_.ant-otp-input]:h-44! sm:[&_.ant-otp-input]:w-44! sm:[&_.ant-otp-input]:h-48! [&_.ant-otp-input]:text-[18px]! [&_.ant-otp-input]:font-semibold!">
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
                Xác thực &amp; Hoàn tất đăng ký
              </Button>
            </form>

            <div className="mt-16 text-[13px] text-gray-500">
              Không nhận được mã?{' '}
              {cooldown > 0 ? (
                <span className="font-medium text-gray-400 tabular-nums">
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
        </div>
      )}
    </Card>
  );
}
