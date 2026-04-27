import { useNavigate, Link } from 'react-router';
import { Typography, Card, Form, Input, Button, Flex } from 'antd';
import useAuthenticationStore from '@/stores/authentication.store';

export function SignupForm({
    className,
    ...props
}: React.HTMLAttributes<HTMLDivElement>) {
    const navigate = useNavigate();
    const [form] = Form.useForm();
    const { signup, loading } = useAuthenticationStore();

    type FieldType = {
        firstName: string;
        lastName: string;
        username: string;
        password: string;
        email: string;
    };

    const onFinish = async (values: FieldType) => {
        const { firstName, lastName, username, password, email } = values;
        await signup(username, password, email, firstName, lastName);
        navigate('/');
    };

    return (
        <Card {...props} className="rounded-xl! border-none!">
            <Typography.Title level={3} className="mb-4! font-medium!">
                Đăng ký
            </Typography.Title>
            <Typography.Text className="block! mb-10!">
                Chào mừng bạn đến với Vietalk, xin vui lòng đăng ký để sử dụng
                dịch vụ!
            </Typography.Text>
            <Form
                form={form}
                layout="vertical"
                onFinish={onFinish}
                className="p-24 md:p-32 [&_.ant-form-item]:mb-12"
            >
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
                        <Input
                            placeholder="Họ"
                            className="h-48! w-full! rounded-xl!"
                            disabled={loading}
                        />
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
                        <Input
                            placeholder="Tên"
                            className="h-48! w-full! rounded-xl!"
                            disabled={loading}
                        />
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
                    <Input
                        placeholder="email"
                        className="h-48! rounded-xl!"
                        type="email"
                        disabled={loading}
                    />
                </Form.Item>

                <Form.Item>
                    <Button
                        htmlType="submit"
                        type="primary"
                        className="h-48! rounded-xl! mt-20! shadow-none! w-full!"
                        loading={loading}
                    >
                        Đăng ký
                    </Button>
                </Form.Item>
            </Form>

            <div className="text-center text-sm">
                Bạn đã có tài khoản?{' '}
                <Link
                    to="/signin"
                    className="underline text-primary! underline-offset-4"
                >
                    Đăng nhập
                </Link>
            </div>
        </Card>
    );
}
