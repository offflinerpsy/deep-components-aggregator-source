import assert from 'node:assert/strict';
import test from 'node:test';

import { preparePdfResponse } from '../src/utils/pdf-response.mjs';

test('PDF response keeps real PDF bytes and creates a safe filename', () => {
  const result = preparePdfResponse({
    body: Buffer.from('%PDF-1.7\nexample'),
    requestedName: '../../STM32F407VGT6 datasheet.exe'
  });
  assert.ok(result);
  assert.equal(result.fileName, 'STM32F407VGT6-datasheet.pdf');
  assert.equal(result.buffer.subarray(0, 5).toString(), '%PDF-');
});

test('PDF response rejects an upstream HTML error page', () => {
  assert.equal(preparePdfResponse({ body: Buffer.from('<html>blocked</html>'), contentType: 'text/html' }), null);
});
