import jwt from "jsonwebtoken";
import { Resend } from "resend";

import logger from "@middleware/Log";
import Config from "@providers/Config";

class Email {
  resend: Resend;

  constructor() {
    this.resend = new Resend(Config.config().resendApiKey);
  }

  public async sendEmail(
    emailRecipient: string,
    emailSubject: string,
    emailBody: string,
  ): Promise<boolean> {
    const senderAddress = Config.config().emailSenderAddress;
    if (!senderAddress) {
      logger.error("EMAIL_SENDER_ADDRESS is not configured");
      return false;
    }
    const resend = new Resend(Config.config().resendApiKey);
    const { error } = await resend.emails.send({
      from: senderAddress,
      to: [emailRecipient],
      subject: emailSubject,
      html: emailBody,
    });
    if (error) {
      logger.warn(
        `Failed to send email with subject: "${emailSubject}" code to ${emailRecipient}: ${error}`,
      );
      return false;
    }
    return true;
  }

  public async sendVerificationEmail(
    userId: string,
    recipientEmail: string,
    recipientName: string,
  ) {
    logger.debug(`Sending email verification code to ${recipientEmail}`);

    const token = jwt.sign(
      {
        id: userId,
        email: recipientEmail,
      },
      Config.config().appSecret,
      {
        expiresIn: Config.config().jwtExpiresIn as jwt.SignOptions["expiresIn"],
      },
    );

    const url = Email.buildVerificationLink(token);
    logger.debug(`Verification link: ${url}`);

    const VERIFICATION_EMAIL_SUBJECT = `[Radicle Garden] Please verify your email address.`;
    const VERIFICATION_EMAIL_BODY = `
                <html lang="en">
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

    const senderAddress = Config.config().emailSenderAddress;
    if (!senderAddress) {
      logger.error("EMAIL_SENDER_ADDRESS is not configured");
      return { error: { message: "EMAIL_SENDER_ADDRESS is not configured" } };
    }
    return await this.resend.emails.send({
      from: senderAddress,
      to: [recipientEmail],
      subject: VERIFICATION_EMAIL_SUBJECT,
      html: VERIFICATION_EMAIL_BODY,
    });
  }

  private static buildVerificationLink(token: string) {
    return `${Config.config().frontendUrl}/email-verify/${token}`;
  }
}

export default new Email();
