import { createHash } from 'node:crypto';

export function hashOpaqueToken(token) {
  return createHash('sha256').update(String(token)).digest('hex');
}
