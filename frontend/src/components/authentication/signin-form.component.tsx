import { Link, useNavigate } from 'react-router';
import { Card, Form, Input, Button, Typography } from 'antd';
import useAuthenticationStore from '@/stores/authentication.store';

const SigninForm = ({
    className,
    ...props
}: React.HTMLAttributes<HTMLDivElement>) => {
    const [form] = Form.useForm();
    const navigate = useNavigate();
    const { signin, loading } = useAuthenticationStore();

    type FieldType = {
        username: string;
        password: string;
    };

    const onFinish = async (values: FieldType) => {
        await signin(values.username, values.password);
        navigate('/chat');
    };

    return (
        <Card {...props} className="rounded-xl! border-none!">
            <Typography.Title level={3} className="mb-4! font-medium!">
                Đăng nhập
            </Typography.Title>
            <Typography.Text className="block! mb-10!">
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
                    <Input
                        placeholder="Tên đăng nhập"
                        className="h-48! rounded-xl!"
                        disabled={loading}
                    />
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
                    <Input
                        placeholder="Mật khẩu"
                        className="h-48! rounded-xl!"
                        type="password"
                        disabled={loading}
                    />
                </Form.Item>

                <Form.Item>
                    <Button
                        htmlType="submit"
                        type="primary"
                        className="h-48! mt-20! shadow-none! rounded-xl! w-full!"
                        loading={loading}
                    >
                        Đăng nhập
                    </Button>
                </Form.Item>
            </Form>

            <div className="text-center text-sm">
                Chưa có tài khoản{' '}
                <Link
                    to="/signup"
                    className="underline text-primary! underline-offset-4"
                >
                    Đăng ký
                </Link>
            </div>
        </Card>
    );
};

export default SigninForm;
