import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { GetObjectCommand, PutObjectCommand, S3Client, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import * as crypto from 'crypto';
import * as fs from 'fs/promises';
import * as path from 'path';

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'text/csv',
  'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export interface UploadedObjectResult {
  storageKey: string;
  checksumSha256: string;
  fileSizeBytes: number;
  mimeType: string;
}

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly mode = process.env.STORAGE_MODE || 's3';
  private readonly localRoot =
    process.env.STORAGE_LOCAL_ROOT ||
    (process.env.VERCEL ? '/tmp/.local-storage' : path.resolve(process.cwd(), '.local-storage'));
  private readonly bucket = process.env.S3_BUCKET || 'workforceos-private-docs';
  private readonly signingSecret =
    process.env.DOCUMENT_SIGNING_SECRET || 'dev_only_doc_signing_secret_change_in_prod';
  private readonly s3Client: S3Client | null = null;

  constructor() {
    if (this.mode === 's3') {
      this.s3Client = new S3Client({
        region: process.env.S3_REGION || 'ap-south-1',
        endpoint: process.env.S3_ENDPOINT || undefined,
        forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
        credentials: {
          accessKeyId: process.env.S3_ACCESS_KEY || '',
          secretAccessKey: process.env.S3_SECRET_KEY || '',
        },
      });
    }
  }

  validateFileContent(
    buffer: Buffer,
    mimeType: string,
    originalName: string,
    options?: { allowedMimeTypes?: Set<string>; maxBytes?: number; allowedExtensions?: Set<string> },
  ): void {
    const maxBytes = options?.maxBytes ?? MAX_FILE_SIZE_BYTES;
    const allowedMimes = options?.allowedMimeTypes ?? ALLOWED_MIME_TYPES;

    if (!buffer || buffer.length === 0) {
      throw new BadRequestException('Uploaded file is empty');
    }
    if (buffer.length > maxBytes) {
      const maxMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
      throw new BadRequestException(`File exceeds maximum allowed size of ${maxMb} MB`);
    }
    if (!allowedMimes.has(mimeType)) {
      throw new BadRequestException(`Unsupported file type: ${mimeType}`);
    }
    if (options?.allowedExtensions) {
      const ext = path.extname(originalName).toLowerCase();
      if (!options.allowedExtensions.has(ext)) {
        throw new BadRequestException(`Unsupported file extension: ${ext || '(none)'}`);
      }
    }

    // Magic-byte validation to prevent spoofed MIME headers
    if (mimeType === 'application/pdf' && buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
      throw new BadRequestException('Invalid PDF file signature');
    }
    if (
      mimeType === 'image/png' &&
      !buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    ) {
      throw new BadRequestException('Invalid PNG file signature');
    }
    if (
      mimeType === 'image/jpeg' &&
      !(buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff)
    ) {
      throw new BadRequestException('Invalid JPEG file signature');
    }
    if (
      mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' &&
      !(buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04)
    ) {
      throw new BadRequestException(`Invalid DOCX archive signature for ${originalName}`);
    }
  }

  async putPrivateObject(params: {
    prefix: string;
    fileName: string;
    mimeType: string;
    buffer: Buffer;
    skipMagicValidation?: boolean;
    allowedMimeTypes?: Set<string>;
    allowedExtensions?: Set<string>;
    maxBytes?: number;
  }): Promise<UploadedObjectResult> {
    if (!params.skipMagicValidation) {
      this.validateFileContent(params.buffer, params.mimeType, params.fileName, {
        allowedMimeTypes: params.allowedMimeTypes,
        allowedExtensions: params.allowedExtensions,
        maxBytes: params.maxBytes,
      });
    }

    const safeName = params.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storageKey = `${params.prefix}/${crypto.randomUUID()}-${safeName}`;
    const checksumSha256 = crypto.createHash('sha256').update(params.buffer).digest('hex');

    if (this.mode === 's3' && this.s3Client) {
      await this.s3Client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: storageKey,
          Body: params.buffer,
          ContentType: params.mimeType,
          Metadata: { sha256: checksumSha256 },
        }),
      );
    } else {
      const targetPath = path.resolve(this.localRoot, storageKey);
      if (!targetPath.startsWith(this.localRoot)) {
        throw new BadRequestException('Invalid storage path');
      }
      await fs.mkdir(path.dirname(targetPath), { recursive: true });
      await fs.writeFile(targetPath, params.buffer);
    }

    return {
      storageKey,
      checksumSha256,
      fileSizeBytes: params.buffer.length,
      mimeType: params.mimeType,
    };
  }

  async createSignedDownloadUrl(params: {
    storageKey: string;
    fileName: string;
    mimeType: string;
    ttlSeconds?: number;
  }): Promise<{ url: string; expiresAt: string }> {
    const ttl = params.ttlSeconds ?? Number(process.env.SIGNED_URL_TTL_SECONDS || 300);
    const expiresAt = new Date(Date.now() + ttl * 1000).toISOString();

    if (this.mode === 's3' && this.s3Client) {
      const command = new GetObjectCommand({
        Bucket: this.bucket,
        Key: params.storageKey,
        ResponseContentDisposition: `attachment; filename="${params.fileName.replace(/"/g, '')}"`,
        ResponseContentType: params.mimeType,
      });
      const url = await getSignedUrl(this.s3Client, command, { expiresIn: ttl });
      return { url, expiresAt };
    }

    const exp = Math.floor(Date.now() / 1000) + ttl;
    const payload = Buffer.from(
      JSON.stringify({
        key: params.storageKey,
        name: params.fileName,
        mime: params.mimeType,
        exp,
      }),
    ).toString('base64url');
    const sig = crypto.createHmac('sha256', this.signingSecret).update(payload).digest('base64url');
    const token = `${payload}.${sig}`;
    return {
      url: `/api/v1/documents/signed-download?token=${encodeURIComponent(token)}`,
      expiresAt,
    };
  }

  verifySignedToken(token: string): { key: string; name: string; mime: string } {
    const parts = token.split('.');
    if (parts.length !== 2) {
      throw new UnauthorizedException('Invalid download token format');
    }
    const [payload, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', this.signingSecret)
      .update(payload)
      .digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      throw new UnauthorizedException('Invalid download signature');
    }
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      key: string;
      name: string;
      mime: string;
      exp: number;
    };
    if (Date.now() / 1000 > decoded.exp) {
      throw new UnauthorizedException('Signed download link has expired');
    }
    return { key: decoded.key, name: decoded.name, mime: decoded.mime };
  }

  async readPrivateObject(storageKey: string): Promise<Buffer> {
    if (this.mode === 's3' && this.s3Client) {
      try {
        const res = await this.s3Client.send(
          new GetObjectCommand({ Bucket: this.bucket, Key: storageKey }),
        );
        if (!res.Body) throw new NotFoundException('Stored file object was not found');
        const chunks: Uint8Array[] = [];
        for await (const chunk of res.Body as AsyncIterable<Uint8Array>) {
          chunks.push(chunk);
        }
        return Buffer.concat(chunks);
      } catch (err) {
        if (err instanceof NotFoundException) throw err;
        throw new NotFoundException('Stored file object was not found');
      }
    }
    return this.readLocalPrivateObject(storageKey);
  }

  async readLocalPrivateObject(storageKey: string): Promise<Buffer> {
    const targetPath = path.resolve(this.localRoot, storageKey);
    if (!targetPath.startsWith(this.localRoot)) {
      throw new BadRequestException('Invalid storage path');
    }
    try {
      return await fs.readFile(targetPath);
    } catch {
      throw new NotFoundException('Stored file object was not found');
    }
  }

  async deletePrivateObject(storageKey: string): Promise<void> {
    if (this.mode === 's3' && this.s3Client) {
      await this.s3Client.send(
        new DeleteObjectCommand({ Bucket: this.bucket, Key: storageKey }),
      );
      return;
    }
    const targetPath = path.resolve(this.localRoot, storageKey);
    if (targetPath.startsWith(this.localRoot)) {
      await fs.unlink(targetPath).catch((err) => {
        this.logger.warn(`Failed to unlink local private file ${storageKey}: ${String(err)}`);
      });
    }
  }
}
