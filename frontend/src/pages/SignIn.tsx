import { SigninForm } from '@/components/authentication/signin-form';

const SignIn = () => {
    return (
        <div className="bg-muted flex min-h-svh flex-col items-center justify-center p-6 md:p-10 inset-0 z-0 bg-gradient-purple">
            <div className="w-full max-w-sm md:max-w-4xl">
                <SigninForm />
            </div>
        </div>
    );
};

export default SignIn;
