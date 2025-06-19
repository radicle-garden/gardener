import { Resend } from "resend";
import Config from "./Config.ts";
import logger from "../middleware/Log.ts";
import jwt from "jsonwebtoken"

class Email {

    resend: Resend;

    constructor() {
        this.resend = new Resend(Config.config().resendApiKey);
    }

    public async sendEmail(emailRecipient: string, emailSubject: string, emailBody: string): Promise<boolean> {

        const resend = new Resend(Config.config().resendApiKey);
        const { data, error } = await resend.emails.send({
            from: Config.config().emailSenderAddress,
            to: [emailRecipient],
            subject: emailSubject,
            html: emailBody,
        });
        if (error) {
            logger.warn(`Failed to send email with subject: "${emailSubject}" code to ${emailRecipient}: ${error}`);
            return false;
        }
        return true;

    }

    public async sendVerificationEmail(userId: string, recipientEmail: string, recipientName: string) {

        logger.debug(`Sending email verification code to ${recipientEmail}`);

        const token = jwt.sign(
            {
                id: userId,
                email: recipientEmail
            },
            Config.config().appSecret,
            { expiresIn: Config.config().jwtExpiresIn as jwt.SignOptions['expiresIn'] }
        )

        const url = Email.buildVerificationLink(token);
        logger.debug(`Verification link: ${url}`);

        const VERIFICATION_EMAIL_SUBJECT = `[Radicle Garden] Please verify your email address.`;
        const VERIFICATION_EMAIL_BODY = `
                <html>
                    <body style="font-family: Arial, sans-serif; padding: 20px;">
                        <h2>Email Verification</h2>
                        <p>Hello ${recipientName} and welcome to the Radicle Garden! </p>
                        <p>Please click the link below to verify your email address and start your very own Radicle Seed Node:</p>
                        <p>
                            <a href="${url}"
                               style="background-color: #4CAF50; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;">
                                Verify Email Address
                            </a>
                        </p>
                        <p>If you did not request an account to be created, please ignore this email.</p>
                    </body>
                </html>
            `;

        return await this.resend.emails.send({
            from: Config.config().emailSenderAddress,
            to: [recipientEmail],
            subject: VERIFICATION_EMAIL_SUBJECT,
            html: VERIFICATION_EMAIL_BODY,
        });
    }

    private static buildVerificationLink(token: string) {
        return `${Config.config().baseUrl}/${Config.config().apiPrefix}/signup/verify-email?token=${token}`;
    }


}

export default new Email();