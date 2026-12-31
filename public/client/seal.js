// What the code of a room gives to those who know it: the place where they meet and the key that closes their words to everybody else there.
const utf = new TextEncoder();
export const hex = b => Array.from(b, x => x.toString(16).padStart(2, '0')).join('');

export async function secret(code) {
  const { subtle } = crypto, word = await subtle.importKey('raw', utf.encode(code), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: utf.encode('room by code'), iterations: 300000 }, word, 384));
  const key = await subtle.importKey('raw', bits.subarray(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return {
    place: hex(bits.subarray(32)),
    async seal(m) {
      const iv = crypto.getRandomValues(new Uint8Array(12)), b = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, key, utf.encode(JSON.stringify(m))));
      return Uint8Array.of(...iv, ...b);
    },
    // Nothing for whatever was not sealed with this code.
    open: b => subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) }, key, b.subarray(12)).then(t => JSON.parse(new TextDecoder().decode(t))).catch(() => null),
  };
}
