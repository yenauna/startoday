// 담벼락 사진·파일: Supabase Storage 비공개 버킷('startoday-resources')에 올리고,
// 글에는 경로와 표시 정보만 담는다. 사진은 올리기 전에 브라우저에서 줄이고(긴 변 1600px, JPEG),
// 학생이 볼 수 있도록 만료가 긴 서명 URL을 함께 저장한다(버킷은 비공개 그대로).
export const RESOURCE_BUCKET = 'startoday-resources';
export const RESOURCE_IMAGE_MAX_EDGE = 1600;
export const RESOURCE_SIGNED_SECONDS = 60 * 60 * 24 * 365;

export const RESOURCE_FILE_ACCEPT = '.pdf,.hwpx,.hwp,.docx,.pptx,.xlsx,.csv,.txt,.zip,image/*';
export const RESOURCE_IMAGE_ACCEPT = 'image/*';

const safeName = value => String(value || '').replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
const extension = (name, fallback) => (String(name).split('.').pop() || fallback).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) || fallback;

export function fileSizeLabel(bytes) {
  const size = Number(bytes) || 0;
  if (size >= 1024 * 1024) return (size / 1024 / 1024).toFixed(size >= 10 * 1024 * 1024 ? 0 : 1) + 'MB';
  if (size >= 1024) return Math.round(size / 1024) + 'KB';
  return size + 'B';
}

async function decode(file) {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(file); } catch {}
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// 긴 변을 max로 줄이고 JPEG로 다시 담는다. 투명한 사진은 흰 바탕에 올린다.
export async function compressImage(file, {max = RESOURCE_IMAGE_MAX_EDGE, quality = 0.82} = {}) {
  const source = await decode(file);
  const width = source.width || source.naturalWidth || 0;
  const height = source.height || source.naturalHeight || 0;
  if (!width || !height) throw Error('사진을 읽지 못했습니다. 다른 사진으로 다시 시도해 주세요.');
  const scale = Math.min(1, max / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw Error('사진을 줄이지 못했습니다.');
  context.fillStyle = '#FFFFFF';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
  if (!blob) throw Error('사진을 줄이지 못했습니다.');
  return blob;
}

function blobAsDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(Error('사진을 읽지 못했습니다.'));
    reader.readAsDataURL(blob);
  });
}

// 체험·로컬 모드에는 Storage가 없으므로 사진만 작게 줄여 data URL로 담는다(파일은 올릴 수 없다).
export async function localResourceAttachment(file) {
  if (!/^image\//.test(file.type || '')) throw Error('파일 올리기는 클라우드 연결에서만 됩니다. 체험 모드에서는 사진만 붙일 수 있어요.');
  const blob = await compressImage(file, {max: 1200, quality: 0.7});
  const url = await blobAsDataUrl(blob);
  if (url.length > 900000) throw Error('사진이 너무 큽니다. 더 작은 사진으로 다시 시도해 주세요.');
  return {
    id: 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    kind: 'image',
    name: safeName(file.name) || '사진.jpg',
    size: blob.size,
    type: 'image/jpeg',
    url
  };
}

// 교사 브라우저에서 올린다. 실패하면 이미 올린 파일을 지우고 오류를 돌려준다.
export async function uploadResourceAttachment(client, classId, postId, file, {imageOnly = false} = {}) {
  const isImage = /^image\//.test(file.type || '');
  if (imageOnly && !isImage) throw Error('사진만 올릴 수 있습니다.');
  const blob = isImage ? await compressImage(file) : file;
  const id = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const ext = isImage ? 'jpg' : extension(file.name, 'bin');
  const path = `${classId}/${postId}/${id}.${ext}`;
  const storage = client.storage.from(RESOURCE_BUCKET);
  const {error} = await storage.upload(path, blob, {contentType: isImage ? 'image/jpeg' : (file.type || 'application/octet-stream'), upsert: false});
  if (error) throw Error(storageMessage(error));
  const {data: signed, error: signError} = await storage.createSignedUrl(path, RESOURCE_SIGNED_SECONDS);
  if (signError) {
    await storage.remove([path]).catch(() => {});
    throw Error(storageMessage(signError));
  }
  return {
    id,
    kind: isImage ? 'image' : 'file',
    name: safeName(file.name) || (isImage ? '사진.jpg' : '파일'),
    size: blob.size,
    type: isImage ? 'image/jpeg' : (file.type || 'application/octet-stream'),
    path,
    url: signed.signedUrl,
    expiresAt: Date.now() + RESOURCE_SIGNED_SECONDS * 1000
  };
}

export async function removeResourceAttachments(client, attachments = []) {
  const paths = attachments.map(item => item?.path).filter(Boolean);
  if (!client || !paths.length) return;
  try { await client.storage.from(RESOURCE_BUCKET).remove(paths); } catch {}
}

export async function refreshSignedUrl(client, attachment) {
  if (!client || !attachment?.path) return attachment?.url || '';
  if (attachment.url && (!attachment.expiresAt || attachment.expiresAt > Date.now() + 60000)) return attachment.url;
  const {data, error} = await client.storage.from(RESOURCE_BUCKET).createSignedUrl(attachment.path, RESOURCE_SIGNED_SECONDS);
  if (error || !data?.signedUrl) return attachment.url || '';
  return data.signedUrl;
}

export function storageMessage(error) {
  const text = String(error?.message || error || '');
  if (/Bucket not found|bucket/i.test(text)) return '사진·파일 저장소를 찾지 못했습니다. Supabase에 최신 schema.sql을 반영해 주세요.';
  if (/row-level security|policy|permission/i.test(text)) return '사진·파일을 올릴 권한이 없습니다. 다시 로그인해 주세요.';
  if (/Payload too large|too large|exceeded/i.test(text)) return '파일이 너무 큽니다. 10MB 이내로 올려 주세요.';
  return '사진·파일을 올리지 못했습니다. 연결을 확인한 뒤 다시 시도해 주세요.';
}
