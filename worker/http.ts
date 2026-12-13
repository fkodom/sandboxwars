export class BodyLimitError extends Error {}
export async function readBounded(
  stream: ReadableStream<Uint8Array> | null,
  maxBytes: number,
): Promise<string> {
  if (!stream) return '';
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel();
        throw new BodyLimitError('Body too large');
      }
      chunks.push(value);
    }
    const body = new Uint8Array(bytes);
    let offset = 0;
    for (const chunk of chunks) {
      body.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(body);
  } finally {
    reader.releaseLock();
  }
}
export function visitorIP(value: string | null): string | null {
  if (!value) return null;
  const ip = value.trim();
  if (ip.includes(':')) {
    // URL canonicalization rejects invalid IPv6 and unifies equivalent spellings.
    if (!/^[a-fA-F0-9:.]+$/.test(ip)) return null;
    try {
      return new URL(`http://[${ip}]/`).hostname.toLowerCase();
    } catch {
      return null;
    }
  }
  const octets = ip.split('.');
  return octets.length === 4 &&
    octets.every((part) => /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255)
    ? ip
    : null;
}
