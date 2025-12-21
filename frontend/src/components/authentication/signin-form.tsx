import { useNavigate } from 'react-router';
import { Card, Form, Input, Button, Typography } from 'antd';
import { useAuthenticationStore } from '@/stores/authentication.store';

const SigninForm = ({
    className,
    ...props
}: React.HTMLAttributes<HTMLDivElement>) => {
    const [form] = Form.useForm();
    const navigate = useNavigate();
    const { signin } = useAuthenticationStore();

    type FieldType = {
        username: string;
        password: string;
    }

    const onFinish = async (values: FieldType) => {
        await signin(values.username, values.password);
        navigate('/');
    };

    return (
        <Card {...props}>
            <Typography.Title level={3} className="mb-0!">
                Đăng nhập
            </Typography.Title>
            <Typography.Text className="block! mb-10!">
                Chào mừng bạn trở lại! Vui lòng đăng nhập vào tài khoản của bạn.
            </Typography.Text>
            <Form form={form} name='Đăng nhập' title='Đăng nhập' layout='vertical' onFinish={onFinish} className="p-24 md:p-32">
                <Form.Item
                    name='username'
                    label="Tên đăng nhập"
                    rules={[
                        {
                            required: true,
                            message:
                                'Tên đăng nhập phải có ít nhất 3 ký tự.',
                        },
                    ]}
                >
                    <Input placeholder="Tên đăng nhập" />
                </Form.Item>

                <Form.Item
                    name='password'
                    label="Mật khẩu"
                    rules={[
                        {
                            required: true,
                            message:
                                'Mật khẩu phải có ít nhất 6 ký tự.',
                        },
                    ]}
                >
                    <Input placeholder="Mật khẩu" type='password' />
                </Form.Item>

                <Form.Item>
                    <Button
                        htmlType='submit'
                        type='primary'
                    >
                        Đăng nhập
                    </Button>
                </Form.Item>
            </Form>

            <div className="text-center text-sm">
                Chưa có tài khoản{' '}
                <a
                    href="/signup"
                    className="underline underline-offset-4"
                >
                    Đăng ký
                </a>
            </div>


            {/* <div className="bg-muted relative hidden md:block">
                    <img
                        src="/placeholder.png"
                        alt="Image"
                        className="w-[70%] absolute top-1/2 left-1/2 -translate-1/2 object-cover"
                    />
                </div> */}
        </Card>
    );
}

export default SigninForm;
