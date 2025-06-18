import Config from './Config.ts';
import logger from '../middleware/Log';

class S3 {
  private static instance: Bun.S3Client;

  /**
   * Initialize the S3 client
   */
  public static init(): Bun.S3Client {
    if (!this.instance) {
      const config = Config.config();

      logger.debug('Initializing S3 client...');

      this.instance = new Bun.S3Client({
        endpoint: config.s3Endpoint,
        region: config.s3Region,
        accessKeyId: config.s3AccessKeyId,
        secretAccessKey: config.s3SecretAccessKey,
        bucket: config.s3BucketName,
      });

      logger.info('S3 client initialized');
    }

    return this.instance;
  }

  /**
   * Upload a file to the S3 bucket
   * @param file The file buffer to upload
   * @param fileName The name to give the file in the bucket
   * @param contentType The content type of the file
   * @returns The URL of the uploaded file
   */
  public static async uploadFile(
    file: Buffer,
    fileName: string,
    contentType: string
  ): Promise<string> {
    try {
      const config = Config.config();
      const client = this.init();

      // Create an S3 file object
      const s3file = client.file(fileName);

      // Write the file with content type
      await s3file.write(file, {
        type: contentType
      });

      // Construct the URL for the uploaded file
      const fileUrl = `${config.s3PublicUrl}/${config.s3BucketName}/${fileName}`;
      logger.debug(`File uploaded successfully: ${fileUrl}`);

      return fileUrl;
    } catch (error) {
      logger.warn('Error uploading file to S3:', error);
      throw new Error('Failed to upload file to S3');
    }
  }

  /**
   * Generate a presigned URL for uploading a file to the S3 bucket
   * @param fileName The name to give the file in the bucket
   * @param contentType The content type of the file
   * @param expiresIn The number of seconds until the presigned URL expires (default: 120 seconds / 2 minutes)
   * @returns An object containing the presigned URL and the final file URL
   */
  public static async generatePresignedUrl(
    fileName: string,
    contentType: string,
    expiresIn: number = 120
  ): Promise<{ presignedUrl: string; fileUrl: string }> {
    try {
      const config = Config.config();
      const client = this.init();


      const presignedUrl = client.presign(fileName, {
        expiresIn: expiresIn,
        type: contentType,
        method: "PUT",
        acl: 'public-read'
      });

      // Construct the final URL for the file
      const fileUrl = `${config.s3PublicUrl}/${config.s3BucketName}/${fileName}`;
      logger.debug(`Presigned URL generated successfully for: ${fileUrl}`);

      return {
        presignedUrl,
        fileUrl
      };
    } catch (error) {
      logger.warn('Error generating presigned URL:', error);
      throw new Error('Failed to generate presigned URL');
    }
  }
}

export default S3;
