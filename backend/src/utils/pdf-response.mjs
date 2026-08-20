import path from 'node:path';

export function preparePdfResponse({ body, contentType = '', requestedName = 'datasheet.pdf' }) {
  const buffer = Buffer.isBuffer(body) ? body : Buffer.from(body);
  const isPdf = buffer.subarray(0, 5).equals(Buffer.from('%PDF-'))
    || String(contentType).toLowerCase().includes('application/pdf');
  if (!isPdf) return null;

  const safeStem = path.basename(String(requestedName), path.extname(String(requestedName)))
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120) || 'datasheet';
  const fileName = `${safeStem}.pdf`;
  return { buffer, fileName, encodedName: encodeURIComponent(fileName) };
}
