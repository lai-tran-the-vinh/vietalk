import { useState } from 'react';
import { useNavigate, Link } from 'react-router';
import { Typography, Card, Form, Input, Button, Flex, Upload, Avatar, message } from 'antd';
import { CloudUploadOutlined } from '@ant-design/icons';
import useAuthenticationStore from '@/stores/authentication.store';
import api from '@/helpers/axios.helper';

export function SignupForm({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const { signup, loading } = useAuthenticationStore();

  const [avatarUrl, setAvatarUrl] = useState<string>('');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  type FieldType = {
    firstName: string;
    lastName: string;
    username: string;
    password: string;
    email: string;
  };

  const handleBeforeUpload = (file: File) => {
    setAvatarFile(file);
    setAvatarUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
    return false; // Ngăn chặn việc tự động upload lên server ngay lập tức
  };

  const onFinish = async (values: FieldType) => {
    const { firstName, lastName, username, password, email } = values;
    let finalAvatarUrl = '';
    setSubmitting(true);

    try {
      if (avatarFile) {
        const formData = new FormData();
        formData.append('file', avatarFile);
        formData.append('type', 'avatar');

        try {
          const res = await api.post('/upload', formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
          });
          finalAvatarUrl = res.data.url;
        } catch (error) {
          console.error(error);
          message.error('Lỗi tải lên ảnh đại diện');
          return;
        }
      }

      await signup(username, password, email, firstName, lastName, finalAvatarUrl);
      navigate('/');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card {...props} className=" border-none!">
      <Typography.Title level={3} className="mb-4! font-medium!">
        Đăng ký
      </Typography.Title>
      <Typography.Text className="block! mb-10!">
        Chào mừng bạn đến với Vietalk, xin vui lòng đăng ký để sử dụng dịch vụ!
      </Typography.Text>
      <Form
        form={form}
        layout="vertical"
        onFinish={onFinish}
        className="p-24 md:p-32 [&_.ant-form-item]:mb-12"
      >
        <Flex justify="center" className="mb-24">
          <Upload.Dragger
            name="avatar"
            showUploadList={false}
            beforeUpload={handleBeforeUpload}
            accept="image/*"
            disabled={submitting}
            className="w-full! bg-gray-50! hover:bg-gray-100! border-dashed! border-2! border-gray-300! hover:border-primary! rounded-xl! transition-colors! p-8! md:p-12!"
          >
            <Flex align="center" gap={16} className="text-left px-4">
              <div className="shrink-0">
                {avatarUrl ? (
                  <Avatar
                    size={{ xs: 56, sm: 56, md: 64, lg: 64, xl: 64, xxl: 64 }}
                    src={avatarUrl}
                    className="border border-gray-200 shadow-sm"
                  />
                ) : (
                  <div className="w-56 h-56 md:w-64 md:h-64 rounded-full bg-white flex items-center justify-center shadow-sm border border-gray-200">
                    <CloudUploadOutlined className="text-xl md:text-2xl text-gray-400" />
                  </div>
                )}
              </div>

              <div className="flex-1">
                <Typography.Text className="block! text-gray-700! font-medium! mb-2! md:mb-4! text-[13px]! md:text-[14px]!">
                  {avatarUrl ? 'Thay đổi ảnh đại diện' : 'Kéo thả ảnh đại diện'}
                </Typography.Text>
                <Typography.Text className="block! text-gray-400! text-[11px]! md:text-xs!">
                  Hoặc nhấp để tải lên (JPG, PNG)
                </Typography.Text>
              </div>
            </Flex>
          </Upload.Dragger>
        </Flex>

        <Flex gap={6}>
          <Form.Item
            name="firstName"
            className="w-1/2!"
            label="Họ"
            rules={[
              {
                required: true,
                message: 'Họ không được để trống.',
              },
            ]}
          >
            <Input placeholder="Họ" className="h-48! w-full! " disabled={loading} />
          </Form.Item>

          <Form.Item
            name="lastName"
            className="max-md:w-1/2! grow!"
            label="Tên"
            rules={[
              {
                required: true,
                message: 'Tên không được để trống.',
              },
            ]}
          >
            <Input placeholder="Tên" className="h-48! w-full! " disabled={loading} />
          </Form.Item>
        </Flex>
        <Form.Item
          name="username"
          label="Tên đăng nhập"
          rules={[
            {
              required: true,
              message: 'Tên đăng nhập phải có ít nhất 3 ký tự.',
            },
          ]}
        >
          <Input placeholder="Tên đăng nhập" className="h-48! " disabled={loading} />
        </Form.Item>

        <Form.Item
          name="password"
          label="Mật khẩu"
          rules={[
            {
              required: true,
              message: 'Mật khẩu phải có ít nhất 6 ký tự.',
            },
          ]}
        >
          <Input.Password placeholder="Mật khẩu" className="h-48! " disabled={loading} />
        </Form.Item>

        <Form.Item
          name="email"
          label="Email"
          rules={[
            {
              required: true,
              message: 'Email phải đúng định dạng.',
            },
          ]}
        >
          <Input placeholder="Email" className="h-48! " type="email" disabled={loading} />
        </Form.Item>

        <Form.Item>
          <Button
            htmlType="submit"
            type="primary"
            className="h-48!  mt-20! shadow-none! w-full!"
            loading={submitting}
          >
            Đăng ký
          </Button>
        </Form.Item>
      </Form>

      <div className="text-center text-sm">
        Bạn đã có tài khoản?{' '}
        <Link to="/signin" className="underline text-primary! underline-offset-4">
          Đăng nhập
        </Link>
      </div>
    </Card>
  );
}
