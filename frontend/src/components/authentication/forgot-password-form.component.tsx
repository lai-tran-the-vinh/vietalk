import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button, Card, Form, Input, Typography } from 'antd';
import { ArrowLeft } from 'lucide-react';
import useAuthenticationStore from '@/stores/authentication.store';

type ForgotStep = 'email' | 'reset';

interface EmailFormValues {
  email: string;
}

interface ResetFormValues {
  otp: string;
  newPassword: string;
  confirmPassword: string;
}

export const ForgotPasswordForm: React.FC = () => {
  const navigate = useNavigate();
  const loading = useAuthenticationStore((s) => s.loading);
  const requestPasswordResetOtp = useAuthenticationStore((s) => s.requestPasswordResetOtp);
  const resendPasswordResetOtp = useAuthenticationStore((s) => s.resendPasswordResetOtp);
  const resetPasswordWithOtp = useAuthenticationStore((s) => s.resetPasswordWithOtp);

  const [step, setStep] = useState<ForgotStep>('email');
  const [targetEmail, setTargetEmail] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [emailForm] = Form.useForm<EmailFormValues>();
  const [resetForm] = Form.useForm<ResetFormValues>();

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const handleRequestOtp = async (values: EmailFormValues) => {
    const email = values.email.trim().toLowerCase();
    const res = await requestPasswordResetOtp(email);
    if (res.ok) {
      setTargetEmail(res.data?.email || email);
      setCooldown(res.data?.cooldownSeconds ?? 60);
      setStep('reset');
    } else if (res.retryAfter) {
      setTargetEmail(email);
      setCooldown(res.retryAfter);
      setStep('reset');
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || !targetEmail) return;
    const res = await resendPasswordResetOtp(targetEmail);
    if (res.ok) {
      setCooldown(res.data?.cooldownSeconds ?? 60);
    } else if (res.retryAfter) {
      setCooldown(res.retryAfter);
    }
  };

  const handleResetPassword = async (values: ResetFormValues) => {
    const res = await resetPasswordWithOtp({
      email: targetEmail,
      otp: values.otp.trim(),
      newPassword: values.newPassword,
    });
    if (res.ok) {
      navigate('/signin', { replace: true });
    }
  };

  return (
    <Card className="border-none! shadow-none! [&_.ant-card-body]:p-16! sm:[&_.ant-card-body]:p-24!">
      {/* Thanh bước tinh gọn */}
      <div className="flex items-center gap-6 mb-20">
        <div className="h-3 flex-1 rounded-full bg-primary" />
        <div
          className={`h-3 flex-1 rounded-full transition-colors ${
            step === 'reset' ? 'bg-primary' : 'bg-gray-200'
          }`}
        />
      </div>

      {step === 'email' ? (
        <div>
          <Typography.Title level={3} className="mb-4! font-[520]! text-[#18202A]!">
            Quên mật khẩu
          </Typography.Title>
          <Typography.Text className="block! mb-20! text-[#4B5563]! font-[450]! text-[13.5px]!">
            Nhập email đã đăng ký tài khoản Vietalk. Chúng tôi sẽ gửi mã xác thực 6 chữ số để bạn
            đặt lại mật khẩu mới.
          </Typography.Text>

          <Form
            form={emailForm}
            layout="vertical"
            onFinish={handleRequestOtp}
            className="[&_.ant-form-item]:mb-14! [&_.ant-form-item-label]:pb-4!"
          >
            <Form.Item
              name="email"
              label="Email tài khoản"
              rules={[
                { required: true, message: 'Vui lòng nhập email.' },
                { type: 'email', message: 'Địa chỉ email không đúng định dạng.' },
              ]}
            >
              <Input
                placeholder="ban@example.com"
                className="h-44! rounded-lg!"
                autoComplete="email"
                disabled={loading}
              />
            </Form.Item>

            <Button
              type="primary"
              htmlType="submit"
              loading={loading}
              className="h-44! mt-6! w-full! rounded-lg! shadow-none!"
            >
              Gửi mã xác thực
            </Button>
          </Form>

          <div className="text-center text-[13.5px] font-[450] text-[#4B5563] mt-18">
            Đã nhớ mật khẩu?{' '}
            <Link to="/signin" className="font-medium text-primary! hover:underline underline-offset-4">
              Quay lại đăng nhập
            </Link>
          </div>
        </div>
      ) : (
        <div>
          <button
            type="button"
            onClick={() => setStep('email')}
            disabled={loading}
            className="inline-flex items-center gap-6 text-[13px] font-[450] text-[#4B5563] hover:text-[#18202A] mb-14 cursor-pointer transition-colors"
          >
            <ArrowLeft size={14} strokeWidth={1.65} />
            <span>Đổi email khác</span>
          </button>

          <Typography.Title level={3} className="mb-4! font-[520]! text-[#18202A]!">
            Đặt lại mật khẩu
          </Typography.Title>
          <Typography.Text className="block! mb-18! text-[#4B5563]! font-[450]! text-[13.5px]! leading-relaxed!">
            Mã 6 chữ số đã được gửi tới{' '}
            <span className="font-medium text-[#18202A] whitespace-nowrap">{targetEmail}</span>.
          </Typography.Text>

          <Form
            form={resetForm}
            layout="vertical"
            onFinish={handleResetPassword}
            className="[&_.ant-form-item]:mb-14! [&_.ant-form-item-label]:pb-4!"
          >
            <Form.Item
              name="otp"
              label="Mã xác thực (6 chữ số)"
              rules={[
                { required: true, message: 'Vui lòng nhập mã xác thực.' },
                { pattern: /^\d{6}$/, message: 'Mã xác thực gồm đúng 6 chữ số.' },
              ]}
            >
              <Input.OTP length={6} size="large" disabled={loading} />
            </Form.Item>

            <Form.Item
              name="newPassword"
              label="Mật khẩu mới"
              rules={[
                { required: true, message: 'Vui lòng nhập mật khẩu mới.' },
                { min: 6, message: 'Mật khẩu tối thiểu 6 ký tự.' },
                { max: 128, message: 'Mật khẩu tối đa 128 ký tự.' },
              ]}
            >
              <Input.Password
                placeholder="Tối thiểu 6 ký tự"
                className="h-42! rounded-lg!"
                autoComplete="new-password"
                disabled={loading}
              />
            </Form.Item>

            <Form.Item
              name="confirmPassword"
              label="Xác nhận mật khẩu mới"
              dependencies={['newPassword']}
              rules={[
                { required: true, message: 'Vui lòng nhập lại mật khẩu mới.' },
                ({ getFieldValue }) => ({
                  validator(_, value) {
                    if (!value || getFieldValue('newPassword') === value) {
                      return Promise.resolve();
                    }
                    return Promise.reject(new Error('Mật khẩu xác nhận không khớp.'));
                  },
                }),
              ]}
            >
              <Input.Password
                placeholder="Nhập lại mật khẩu mới"
                className="h-42! rounded-lg!"
                autoComplete="new-password"
                disabled={loading}
              />
            </Form.Item>

            <Button
              type="primary"
              htmlType="submit"
              loading={loading}
              className="h-44! mt-6! w-full! rounded-lg! shadow-none!"
            >
              Xác nhận đặt lại mật khẩu
            </Button>
          </Form>

          <div className="text-center text-[13px] font-[450] text-[#4B5563] mt-16">
            Không nhận được mã?{' '}
            {cooldown > 0 ? (
              <span className="text-[#5C6672] tabular-nums">Gửi lại sau {cooldown}s</span>
            ) : (
              <button
                type="button"
                onClick={handleResend}
                disabled={loading}
                className="font-medium text-primary hover:underline underline-offset-4 cursor-pointer"
              >
                Gửi lại mã
              </button>
            )}
          </div>
        </div>
      )}
    </Card>
  );
};

export default ForgotPasswordForm;
