import crypto from 'node:crypto';

// Criptografia em repouso para documentos fiscais (AES-256-GCM).
// Chave: DOC_ENCRYPTION_KEY (recomendado) ou derivada do JWT_SECRET.
const PREFIX = 'enc:v1:';
function key() {
  const base = process.env.DOC_ENCRYPTION_KEY || process.env.JWT_SECRET || 'dev-secret-troque-isto';
  return crypto.createHash('sha256').update('monvy-docs|' + base).digest();
}
export function encryptText(plain) {
  if (plain == null || plain === '') return plain;
  if (String(plain).startsWith(PREFIX)) return plain;
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([c.update(String(plain), 'utf8'), c.final()]);
  return PREFIX + Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64');
}
export function decryptText(stored) {
  if (!stored || !String(stored).startsWith(PREFIX)) return stored;
  try {
    const buf = Buffer.from(String(stored).slice(PREFIX.length), 'base64');
    const d = crypto.createDecipheriv('aes-256-gcm', key(), buf.subarray(0, 12));
    d.setAuthTag(buf.subarray(12, 28));
    return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8');
  } catch { return null; }
}
