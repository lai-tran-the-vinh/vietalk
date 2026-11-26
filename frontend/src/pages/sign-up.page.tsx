import { SignupForm } from '@/components/authentication/signup-form.component';

const SignUp = () => {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center px-12 py-20 sm:p-24">
      <div className="w-full max-w-500">
        <SignupForm />
      </div>
    </div>
  );
};

export default SignUp;
