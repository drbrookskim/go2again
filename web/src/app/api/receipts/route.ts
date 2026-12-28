// POST /api/receipts (REQ-01 AC-1·AC-2, REQ-06 AC-1·AC-5, EX-05) — multipart: image, capturedAt(선택)
import { ApiFailure, ok, withAuth } from '@/lib/api';
import { uploadReceipt } from '@/server/services/receipts';
import type { ReceiptUploadResult } from '@/types/api';

export const POST = withAuth(async ({ req, userId }) => {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new ApiFailure(400, 'IMAGE_REQUIRED', 'multipart image is required');
  }
  const image = form.get('image');
  const file = image instanceof Blob ? image : null;
  const input = file
    ? {
        data: Buffer.from(await file.arrayBuffer()),
        fileName: 'name' in file && typeof file.name === 'string' ? file.name : '',
        mimeType: file.type ?? '',
        capturedAt: form.get('capturedAt'),
      }
    : null;
  return ok<ReceiptUploadResult>(await uploadReceipt(userId, input));
});
