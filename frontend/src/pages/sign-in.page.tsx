import SigninForm from '@/components/authentication/signin-form.component';

const SignIn = () => {
  return (
    <div className="flex min-h-svh flex-col items-center px-6 md:px-10 py-16 md:py-24 inset-0 z-0">
      <img
        src="/logo-text-primary.svg"
        alt="Vietalk"
        className="h-88 md:h-96 w-auto object-contain select-none -mt-12 -mb-14 shrink-0"
      />
      <div className="flex-1 flex flex-col items-center justify-center w-full py-12">
        <div className="w-550 max-w-sm md:max-w-4xl">
          <SigninForm />
        </div>
        <div className="text-xs text-balance px-24 text-center *:[a]:hover:text-primary text-muted-foreground *:[a]:underline *:[a]:underline-offset-4">
          Bằng cách tiếp tục, bạn đồng ý với <a href="#">Điều khoản dịch vụ</a> và{' '}
          <a href="#">Chính sách bảo mật</a> của chúng tôi.
        </div>
      </div>
    </div>
  );
};

export default SignIn;
