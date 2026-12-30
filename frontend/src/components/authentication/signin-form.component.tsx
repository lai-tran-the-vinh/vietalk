import { Link, useNavigate } from 'react-router';
import { Card, Form, Input, Button, Typography } from 'antd';
import useAuthenticationStore from '@/stores/authentication.store';

const SigninForm = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => {
  const [form] = Form.useForm();
  const navigate = useNavigate();
  const { signin, loading } = useAuthenticationStore();

  type FieldType = {
    username: string;
    password: string;
  };

  const onFinish = async (values: FieldType) => {
    const ok = await signin(values.username, values.password);
    if (ok) {
      navigate('/chat', { replace: true });
    }
  };

  return (
    <Card {...props} className={`border-none! ${className || ''}`}>
      <Typography.Title level={3} className="mb-4! font-[520]! text-[#18202A]!">
        Đăng nhập
      </Typography.Title>
      <Typography.Text className="block! mb-10! text-[#4B5563]! font-[450]! text-[13.5px]!">
        Vui lòng đăng nhập vào tài khoản của bạn.
      </Typography.Text>
      <Form
        form={form}
        layout="vertical"
        onFinish={onFinish}
        className="p-24 md:p-32 [&_.ant-form-item]:mb-12"
      >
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
          className="mb-8!"
        >
          <Input.Password placeholder="Mật khẩu" className="h-48! " disabled={loading} />
        </Form.Item>

        <div className="flex justify-end mb-12">
          <Link
            to="/forgot-password"
            className="text-[13px] font-medium text-primary! hover:underline underline-offset-4"
          >
            Quên mật khẩu?
          </Link>
        </div>

        <Form.Item>
          <Button
            htmlType="submit"
            type="primary"
            className="h-48! mt-4! shadow-none! w-full!"
            loading={loading}
          >
            Đăng nhập
          </Button>
        </Form.Item>
      </Form>

      <div className="text-center text-[13.5px] font-[450] text-[#4B5563]">
        Chưa có tài khoản?{' '}
        <Link to="/signup" className="font-medium underline text-primary! underline-offset-4">
          Đăng ký
        </Link>
      </div>
    </Card>
  );
};

export default SigninForm;
