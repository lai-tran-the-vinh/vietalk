import nodemailer from 'nodemailer';

export interface SendOtpMailResult {
    delivered: boolean;
    devFallback: boolean;
}

class MailHelper {
    private static getTransporter() {
        const user = process.env.SMTP_USER?.trim();
        const pass = process.env.SMTP_PASS?.trim();
        if (!user || !pass) return null;

        const host = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com';
        const port = Number(process.env.SMTP_PORT || 465);
        const secure =
            process.env.SMTP_SECURE !== undefined
                ? process.env.SMTP_SECURE === 'true'
                : port === 465;

        return nodemailer.createTransport({
            host,
            port,
            secure,
            auth: { user, pass },
        });
    }

    static async sendSignupOtpEmail(
        toEmail: string,
        displayName: string,
        otp: string
    ): Promise<SendOtpMailResult> {
        const transporter = this.getTransporter();

        if (!transporter) {
            console.log(
                [
                    '',
                    '====================================================',
                    ' [Vietalk OTP - Chế độ Dev (chưa cấu hình SMTP)]',
                    ` Người nhận : ${displayName} <${toEmail}>`,
                    ` Mã OTP     : ${otp} (hiệu lực 5 phút)`,
                    ' Cấu hình SMTP_USER & SMTP_PASS trong backend/.env để gửi mail thật',
                    '====================================================',
                    '',
                ].join('\n')
            );
            return { delivered: false, devFallback: true };
        }

        const fromAddress =
            process.env.SMTP_FROM?.trim() ||
            `"Vietalk" <${process.env.SMTP_USER?.trim()}>`;

        const html = `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 28px 24px; background-color: #ffffff; border: 1px solid #e5e7eb; border-radius: 12px; color: #111827;">
                <div style="font-size: 22px; font-weight: 700; color: #007E6E; letter-spacing: -0.3px; margin-bottom: 16px;">
                    Vietalk
                </div>
                <p style="font-size: 15px; line-height: 1.6; margin: 0 0 12px;">
                    Xin chào <strong>${displayName}</strong>,
                </p>
                <p style="font-size: 14px; line-height: 1.6; color: #374151; margin: 0 0 20px;">
                    Cảm ơn bạn đã đăng ký tài khoản Vietalk. Vui lòng nhập mã xác thực 6 chữ số dưới đây để hoàn tất đăng ký:
                </p>
                <div style="background-color: #E3F5F2; border: 1px solid #CFE8E3; border-radius: 10px; padding: 18px; text-align: center; margin-bottom: 20px;">
                    <span style="font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #007E6E; font-family: 'Courier New', monospace;">
                        ${otp}
                    </span>
                </div>
                <p style="font-size: 13px; line-height: 1.5; color: #6B7280; margin: 0 0 8px;">
                    Mã có hiệu lực trong <strong>5 phút</strong>. Tuyệt đối không chia sẻ mã này với bất kỳ ai.
                </p>
                <p style="font-size: 12px; line-height: 1.5; color: #9CA3AF; margin: 16px 0 0; padding-top: 12px; border-top: 1px solid #f3f4f6;">
                    Nếu bạn không yêu cầu đăng ký tài khoản Vietalk, vui lòng bỏ qua email này.
                </p>
            </div>
        `;

        await transporter.sendMail({
            from: fromAddress,
            to: toEmail,
            subject: `[Vietalk] Mã xác thực đăng ký của bạn là ${otp}`,
            text: `Xin chào ${displayName},\n\nMã xác thực đăng ký tài khoản Vietalk của bạn là: ${otp}\nMã có hiệu lực trong 5 phút. Không chia sẻ mã này cho bất kỳ ai.`,
            html,
        });

        return { delivered: true, devFallback: false };
    }

    static async sendPasswordResetOtpEmail(
        toEmail: string,
        displayName: string,
        otp: string
    ): Promise<SendOtpMailResult> {
        const transporter = this.getTransporter();

        if (!transporter) {
            console.log(
                [
                    '',
                    '====================================================',
                    ' [Vietalk Quên mật khẩu - Chế độ Dev (chưa cấu hình SMTP)]',
                    ` Người nhận : ${displayName} <${toEmail}>`,
                    ` Mã OTP     : ${otp} (hiệu lực 5 phút)`,
                    ' Cấu hình SMTP_USER & SMTP_PASS trong backend/.env để gửi mail thật',
                    '====================================================',
                    '',
                ].join('\n')
            );
            return { delivered: false, devFallback: true };
        }

        const fromAddress =
            process.env.SMTP_FROM?.trim() ||
            `"Vietalk" <${process.env.SMTP_USER?.trim()}>`;

        const html = `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 28px 24px; background-color: #ffffff; border: 1px solid #e5e7eb; border-radius: 12px; color: #111827;">
                <div style="font-size: 22px; font-weight: 700; color: #007E6E; letter-spacing: -0.3px; margin-bottom: 16px;">
                    Vietalk
                </div>
                <p style="font-size: 15px; line-height: 1.6; margin: 0 0 12px;">
                    Xin chào <strong>${displayName}</strong>,
                </p>
                <p style="font-size: 14px; line-height: 1.6; color: #374151; margin: 0 0 20px;">
                    Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản Vietalk của bạn. Vui lòng nhập mã xác thực 6 chữ số dưới đây:
                </p>
                <div style="background-color: #E3F5F2; border: 1px solid #CFE8E3; border-radius: 10px; padding: 18px; text-align: center; margin-bottom: 20px;">
                    <span style="font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #007E6E; font-family: 'Courier New', monospace;">
                        ${otp}
                    </span>
                </div>
                <p style="font-size: 13px; line-height: 1.5; color: #6B7280; margin: 0 0 8px;">
                    Mã có hiệu lực trong <strong>5 phút</strong>. Tuyệt đối không chia sẻ mã này với bất kỳ ai.
                </p>
                <p style="font-size: 12px; line-height: 1.5; color: #9CA3AF; margin: 16px 0 0; padding-top: 12px; border-top: 1px solid #f3f4f6;">
                    Nếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này — mật khẩu hiện tại của bạn vẫn an toàn.
                </p>
            </div>
        `;

        await transporter.sendMail({
            from: fromAddress,
            to: toEmail,
            subject: `[Vietalk] Mã đặt lại mật khẩu của bạn là ${otp}`,
            text: `Xin chào ${displayName},\n\nMã đặt lại mật khẩu tài khoản Vietalk của bạn là: ${otp}\nMã có hiệu lực trong 5 phút. Không chia sẻ mã này cho bất kỳ ai.`,
            html,
        });

        return { delivered: true, devFallback: false };
    }
}

export default MailHelper;
