import { SignupForm } from '@/components/authentication/signup-form';

const SignUp = () => {
    return (
        <div className="bg-gray-200 flex min-h-svh flex-col items-center justify-center p-6 md:p-10 inset-0 z-0">
            <div className="w-full max-w-sm md:max-w-4xl">
                <SignupForm />
            </div>
        </div>
    );
};

export default SignUp;
