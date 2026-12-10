import {unzipSync} from '../../vendor/resource-zip-0.8.2.js';

const LIMIT = 8 * 1024 * 1024;
export function resourceArchive(bytes, accept) {
  if (!(bytes instanceof Uint8Array) || bytes.length > 5 * 1024 * 1024) throw Error('파일은 5MB 이내로 올려 주세요.');
  let count = 0, total = 0;
  return unzipSync(bytes, {filter: entry => {
    if (++count > 200 || entry.originalSize > LIMIT || (total += entry.originalSize) > LIMIT) throw Error('압축을 푼 파일이 너무 큽니다. 표의 내용을 나누어 주세요.');
    return accept(entry.name);
  }});
}

export const xmlElements = (node, name) => Array.from(node?.getElementsByTagNameNS('*', name) || []);
export function resourceXml(bytes, Parser = globalThis.DOMParser) {
  if (!bytes) return null;
  const text = new TextDecoder('utf-8', {fatal: true}).decode(bytes);
  if (/<!DOCTYPE|<!ENTITY/iu.test(text)) throw Error('읽을 수 없는 문서 형식입니다.');
  if (!Parser) throw Error('이 환경에서는 문서를 읽을 수 없습니다. 표를 붙여 넣어 주세요.');
  const doc = new Parser().parseFromString(text, 'application/xml');
  if (!doc.documentElement || xmlElements(doc, 'parsererror').length) throw Error('표의 문서 형식을 확인해 주세요.');
  return doc;
}
