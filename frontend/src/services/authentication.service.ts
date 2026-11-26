import api from '@/helpers/axios.helper';
import type {
  AvailabilityResponse,
  SignupOtpRequestPayload,
  SignupOtpResponse,
} from '@/interfaces/authentication.interface';

class AuthenticationService {
  static checkAvailability = async (
    params: { username?: string; email?: string },
    signal?: AbortSignal,
  ): Promise<AvailabilityResponse> => {
    const query = new URLSearchParams();
    if (params.username !== undefined) query.append('username', params.username);
    if (params.email !== undefined) query.append('email', params.email);

    const response = await api.get<AvailabilityResponse>(
      `/authentication/check-availability?${query.toString()}`,
      { signal },
    );
    return response.data;
  };

  static requestSignupOtp = async (
    payload: SignupOtpRequestPayload,
  ): Promise<SignupOtpResponse> => {
    const response = await api.post<SignupOtpResponse>(
      '/authentication/signup/request-otp',
      payload,
      { withCredentials: true },
    );
    return response.data;
  };

  static resendSignupOtp = async (email: string): Promise<SignupOtpResponse> => {
    const response = await api.post<SignupOtpResponse>(
      '/authentication/signup/resend-otp',
      { email },
      { withCredentials: true },
    );
    return response.data;
  };

  static verifySignupOtp = async (payload: {
    email: string;
    otp: string;
    avatarUrl?: string;
  }): Promise<{ message: string; accessToken: string }> => {
    const response = await api.post<{ message: string; accessToken: string }>(
      '/authentication/signup/verify-otp',
      payload,
      { withCredentials: true },
    );
    return response.data;
  };

  static uploadAvatar = async (file: File): Promise<string> => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('type', 'avatar');

    const response = await api.post<{ url: string }>('/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data.url;
  };

  static signup = async (
    username: string,
    password: string,
    email: string,
    firstName: string,
    lastName: string,
    avatarUrl?: string,
  ) => {
    const response = await api.post(
      '/authentication/signup',
      {
        username,
        password,
        email,
        firstName,
        lastName,
        avatarUrl,
      },
      { withCredentials: true },
    );

    return response.data;
  };

  static signin = async (username: string, password: string) => {
    const response = await api.post(
      '/authentication/signin',
      { username, password },
      { withCredentials: true },
    );
    return response.data;
  };

  static signout = async () => {
    return api.post('/authentication/signout', {}, { withCredentials: true });
  };

  static refresh = async () => {
    const response = await api.post('/authentication/refresh', {}, { withCredentials: true });
    return response.data.accessToken;
  };
}

export default AuthenticationService;
