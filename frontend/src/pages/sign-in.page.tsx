import SigninForm from '@/components/authentication/signin-form.component';

const SignIn = () => {
    return (
        <div className="flex min-h-svh flex-col items-center justify-center p-6 md:p-10 inset-0 z-0">
            <div className="w-550 max-w-sm md:max-w-4xl">
                <SigninForm />
            </div>
            <div className="text-xs text-balance px-24 text-center *:[a]:hover:text-primary text-muted-foreground *:[a]:underline *:[a]:underline-offset-4">
                Bằng cách tiếp tục, bạn đồng ý với{' '}
                <a href="#">Điều khoản dịch vụ</a> và{' '}
                <a href="#">Chính sách bảo mật</a> của chúng tôi.
            </div>
        </div>
    );
};

export default SignIn;
