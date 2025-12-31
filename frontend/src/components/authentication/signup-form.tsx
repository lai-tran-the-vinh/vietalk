import { useNavigate } from 'react-router';
import { Typography, Card, Form, Input, Button } from 'antd';
import { useAuthenticationStore } from '@/stores/authentication.store';

export function SignupForm({
    className,
    ...props
}: React.ComponentProps<'div'>) {
    const [form] = Form.useForm(); const navigate = useNavigate();
    const { signup } = useAuthenticationStore();
    const onFinish = async (values: any) => {}
    return (
        <Card {...props} className='rounded-xl! border-none!'>
            <Typography.Title level={3} className="mb-4!">
                Đăng nhập
            </Typography.Title>
            <Typography.Text className="block! mb-10!">
                Chào mừng bạn trở lại! Vui lòng đăng nhập vào tài khoản của bạn.
            </Typography.Text>
            <Form form={form} layout='vertical' onFinish={onFinish} className="p-24 md:p-32">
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
                    <Input placeholder="Tên đăng nhập" className='h-40!' />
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
                    <Input placeholder="Mật khẩu" className='h-40!' type='password' />
                </Form.Item>

                <Form.Item>
                    <Button
                        htmlType='submit'
                        type='primary'
                        className='h-40! mt-10! shadow-none! w-full!'
                    >
                        Đăng nhập
                    </Button>
                </Form.Item>
            </Form>

            <div className="text-center text-sm">
                Chưa có tài khoản{' '}
                <a
                    href="/signup"
                    className="underline text-primary! underline-offset-4"
                >
                    Đăng ký
                </a>
            </div>
        </Card>
        // <div
        //     className={cn('font-roboto flex flex-col gap-24', className)}
        //     {...props}
        // >
        //     <Card className="overflow-hidden p-0 border-none">
        //         <CardContent className="grid p-0 md:grid-cols-2">
        //             <form
        //                 className="p-24 md:p-32"
        //                 onSubmit={handleSubmit(onSubmit)}
        //             >
        //                 <div className="flex flex-col gap-24">
        //                     <div className="flex flex-col items-center text-center gap-8">
        //                         <h1 className="text-3xl font-bold">Đăng ký</h1>
        //                         <p className="text-balance text-gray-500">
        //                             Chào bạn, hãy đăng ký để bắt đầu!
        //                         </p>
        //                     </div>

        //                     <div className="flex">
        //                         <div className="grid grid-cols-2 gap-12">
        //                             <div className="space-y-2">
        //                                 <Label
        //                                     htmlFor="lastname"
        //                                     className="block text-sm"
        //                                 >
        //                                     Họ
        //                                 </Label>
        //                                 <Input
        //                                     type="text"
        //                                     id="lastname"
        //                                     placeholder="Họ"
        //                                     {...register('firstname')}
        //                                 />
        //                                 {errors.firstname && (
        //                                     <p className="text-destructive text-sm">
        //                                         {errors.firstname.message}
        //                                     </p>
        //                                 )}
        //                             </div>
        //                             <div className="space-y-2">
        //                                 <Label
        //                                     htmlFor="firstname"
        //                                     className="block text-sm"
        //                                 >
        //                                     Tên
        //                                 </Label>
        //                                 <Input
        //                                     type="text"
        //                                     id="firstname"
        //                                     placeholder="Tên"
        //                                     {...register('lastname')}
        //                                 />
        //                                 {errors.lastname && (
        //                                     <p className="text-destructive text-sm">
        //                                         {errors.lastname.message}
        //                                     </p>
        //                                 )}
        //                             </div>
        //                         </div>
        //                     </div>

        //                     <div className="flex flex-col gap-12">
        //                         <div className="space-y-2">
        //                             <Label
        //                                 htmlFor="username"
        //                                 className="block text-sm"
        //                             >
        //                                 Tên đăng nhập
        //                             </Label>
        //                             <Input
        //                                 type="text"
        //                                 id="username"
        //                                 placeholder="Tên đăng nhập"
        //                                 {...register('username')}
        //                             />
        //                             {errors.username && (
        //                                 <p className="text-destructive text-sm">
        //                                     {errors.username.message}
        //                                 </p>
        //                             )}
        //                         </div>
        //                     </div>

        //                     <div className="flex flex-col gap-12">
        //                         <div className="space-y-2">
        //                             <Label
        //                                 htmlFor="email"
        //                                 className="block text-sm"
        //                             >
        //                                 Email
        //                             </Label>
        //                             <Input
        //                                 type="text"
        //                                 id="email"
        //                                 placeholder="Email"
        //                                 {...register('email')}
        //                             />
        //                             {errors.email && (
        //                                 <p className="text-destructive text-sm">
        //                                     {errors.email.message}
        //                                 </p>
        //                             )}
        //                         </div>
        //                     </div>

        //                     <div className="flex flex-col gap-12">
        //                         <div className="space-y-2">
        //                             <Label
        //                                 htmlFor="password"
        //                                 className="block text-sm"
        //                             >
        //                                 Mật khẩu
        //                             </Label>
        //                             <Input
        //                                 type="text"
        //                                 id="password"
        //                                 placeholder="Mật khẩu"
        //                                 {...register('password')}
        //                             />
        //                             {errors.password && (
        //                                 <p className="text-destructive text-sm">
        //                                     {errors.password.message}
        //                                 </p>
        //                             )}
        //                         </div>
        //                     </div>

        //                     <Button
        //                         type="submit"
        //                         className="w-full cursor-pointer"
        //                         disabled={isSubmitting}
        //                     >
        //                         Tạo tài khoản
        //                     </Button>

        //                     <div className="text-center text-sm">
        //                         Đã có tài khoản{' '}
        //                         <a
        //                             href="/signin"
        //                             className="underline underline-offset-4"
        //                         >
        //                             Đăng nhập
        //                         </a>
        //                     </div>
        //                 </div>
        //             </form>
        //             <div className="relative hidden md:block">
        //                 <img
        //                     src="/placeholderSignUp.png"
        //                     alt="Image"
        //                     className="w-[70%] absolute top-1/2 left-1/2 -translate-1/2 object-cover"
        //                 />
        //             </div>
        //         </CardContent>
        //     </Card>
        //     <div className="text-xs text-balance px-24 text-center *:[a]:hover:text-primary *:[a]:underline *:[a]:underline-offset-4">
        //         Bằng cách tiếp tục, bạn đồng ý với{' '}
        //         <a href="#">Điều khoản dịch vụ</a> và{' '}
        //         <a href="#">Chính sách bảo mật</a> của chúng tôi.
        //     </div>
        // </div>
    );
}
