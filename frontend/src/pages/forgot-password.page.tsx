import ForgotPasswordForm from '@/components/authentication/forgot-password-form.component';

const ForgotPassword = () => {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center px-12 py-20 sm:p-24">
      <div className="w-full max-w-460">
        <ForgotPasswordForm />
      </div>
    </div>
  );
};

export default ForgotPassword;
