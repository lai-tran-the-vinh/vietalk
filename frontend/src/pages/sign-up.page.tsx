import { SignupForm } from '@/components/authentication/signup-form.component';

const SignUp = () => {
  return (
    <div className="flex min-h-svh flex-col items-center px-12 sm:px-24 py-16 md:py-24">
      <img
        src="/logo-text-primary.svg"
        alt="Vietalk"
        className="h-88 md:h-96 w-auto object-contain select-none -mt-12 -mb-14 shrink-0"
      />
      <div className="flex-1 flex flex-col items-center justify-center w-full py-12">
        <div className="w-full max-w-500">
          <SignupForm />
        </div>
      </div>
    </div>
  );
};

export default SignUp;
