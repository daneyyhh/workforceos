import crypto from 'crypto';

const DEV_FALLBACK_SECRET = 'workforceos-local-dev-credential-secret-change-in-prod';

function resolveEncryptionKey(): Buffer {
  const configured =
    process.env.BIOMETRIC_ENCRYPTION_KEY ||
    process.env.ENCRYPTION_KEY ||
    process.env.JWT_ACCESS_SECRET;

  if (!configured && process.env.NODE_ENV === 'production') {
    throw new Error(
      'BIOMETRIC_ENCRYPTION_KEY or ENCRYPTION_KEY must be configured in production',
    );
  }

  return crypto
    .createHash('sha256')
    .update(configured || DEV_FALLBACK_SECRET, 'utf8')
    .digest();
}

/**
 * Encrypts a JSON-serializable credential object with AES-256-GCM.
 */
export function encryptCredentials(payload: Record<string, unknown>): string {
  const key = resolveEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `v1.${iv.toString('base64')}.${authTag.toString('base64')}.${encrypted.toString('base64')}`;
}

/**
 * Decrypts AES-256-GCM credentials produced by `encryptCredentials`.
 */
export function decryptCredentials(ciphertext: string): Record<string, unknown> {
  const parts = ciphertext.split('.');
  if (parts.length !== 4 || parts[0] !== 'v1') {
    throw new Error('Unsupported encrypted credential payload format');
  }
  const key = resolveEncryptionKey();
  const iv = Buffer.from(parts[1], 'base64');
  const authTag = Buffer.from(parts[2], 'base64');
  const encrypted = Buffer.from(parts[3], 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return JSON.parse(decrypted.toString('utf8')) as Record<string, unknown>;
}
