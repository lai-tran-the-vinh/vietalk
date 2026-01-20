import { SignupForm } from '@/components/authentication/signup-form.component';

const SignUp = () => {
    return (
        <div className="flex min-h-svh flex-col items-center justify-center p-6 md:p-10 inset-0 z-0">
            <div className="w-550 max-w-sm md:max-w-4xl">
                <SignupForm />
            </div>
        </div>
    );
};

export default SignUp;
