/**
 * Base64 text → bytes. A plain loop: about 3× faster than `Uint8Array.from` with a
 * map function (measured in Edge), which matters for screenshots of a few hundred KB.
 */
export function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
