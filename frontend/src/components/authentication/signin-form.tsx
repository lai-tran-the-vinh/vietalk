import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@radix-ui/react-label';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useAuthenticationStore } from '@/stores/authentication.store';
import { useNavigate } from 'react-router';

const signinSchema = z.object({
    username: z.string().min(3, 'Tên đăng nhập phải có ít nhất 3 ký tự.'),
    password: z.string().min(6, 'Mật khẩu phải có ít nhất 6 ký tự.'),
});

type SigninFormValues = z.infer<typeof signinSchema>;

export function SigninForm({
    className,
    ...props
}: React.ComponentProps<'div'>) {
    const navigate = useNavigate();
    const { signin } = useAuthenticationStore();
    const {
        register,
        handleSubmit,
        formState: { errors, isSubmitting },
    } = useForm<SigninFormValues>({
        resolver: zodResolver(signinSchema),
    });

    const onSubmit = async (data: SigninFormValues) => {
        const { username, password } = data;
        await signin(username, password);
        navigate('/');
    };

    return (
        <div
            className={cn('font-inter flex flex-col gap-24', className)}
            {...props}
        >
            <Card className="overflow-hidden p-0 border-border">
                <CardContent className="grid p-0 md:grid-cols-2">
                    <form
                        className="p-24 md:p-32"
                        onSubmit={handleSubmit(onSubmit)}
                    >
                        <div className="flex flex-col gap-24">
                            <div className="flex flex-col items-center text-center gap-8">
                                <a
                                    href="/"
                                    className="mx-auto block w-fit text-center"
                                >
                                    <img src="/logo.svg" alt="Logo" />
                                </a>
                                <h1 className="text-2xl font-bold">
                                    Chào mừng quay lại
                                </h1>
                                <p className="text-muted-foreground text-balance">
                                    Đăng nhập vào tài khoản Vietalk của bạn
                                </p>
                            </div>

                            <div className="flex flex-col gap-12">
                                <Label
                                    htmlFor="username"
                                    className="block text-sm"
                                >
                                    Tên đăng nhập
                                </Label>
                                <Input
                                    type="text"
                                    id="username"
                                    placeholder="Tên đăng nhập"
                                    {...register('username')}
                                />
                                {errors.username && (
                                    <p className="text-destructive text-sm">
                                        {errors.username.message}
                                    </p>
                                )}
                            </div>

                            <div className="flex flex-col gap-12">
                                <Label
                                    htmlFor="password"
                                    className="block text-sm"
                                >
                                    Mật khẩu
                                </Label>
                                <Input
                                    type="text"
                                    id="password"
                                    placeholder="Mật khẩu"
                                    {...register('password')}
                                />
                                {errors.password && (
                                    <p className="text-destructive text-sm">
                                        {errors.password.message}
                                    </p>
                                )}
                            </div>

                            <Button
                                type="submit"
                                className="w-full cursor-pointer"
                                disabled={isSubmitting}
                            >
                                Đăng nhập
                            </Button>

                            <div className="text-center text-sm">
                                Chưa có tài khoản{' '}
                                <a
                                    href="/signup"
                                    className="underline underline-offset-4"
                                >
                                    Đăng ký
                                </a>
                            </div>
                        </div>
                    </form>
                    <div className="bg-muted relative hidden md:block">
                        <img
                            src="/placeholder.png"
                            alt="Image"
                            className="w-[70%] absolute top-1/2 left-1/2 -translate-1/2 object-cover"
                        />
                    </div>
                </CardContent>
            </Card>
            <div className="text-xs text-balance px-24 text-center *:[a]:hover:text-primary text-muted-foreground *:[a]:underline *:[a]:underline-offset-4">
                Bằng cách tiếp tục, bạn đồng ý với{' '}
                <a href="#">Điều khoản dịch vụ</a> và{' '}
                <a href="#">Chính sách bảo mật</a> của chúng tôi.
            </div>
        </div>
    );
}
