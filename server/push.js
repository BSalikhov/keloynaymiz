// Web Push without a text: the phone itself knows what to say, so nothing about the game or the person is sent.
const ES256 = { name: 'ECDSA', namedCurve: 'P-256' };
const base64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const encode = (thing) => base64(new TextEncoder().encode(JSON.stringify(thing)));

export async function newKeys() {
  const pair = await crypto.subtle.generateKey(ES256, true, ['sign', 'verify']);
  return {
    publicKey: base64(await crypto.subtle.exportKey('raw', pair.publicKey)),
    privateKey: await crypto.subtle.exportKey('jwk', pair.privateKey),
  };
}

/** Phones say where to send, so only the browsers' own services are allowed. */
export function isPushService(address, env) {
  let url;
  try {
    url = new URL(address);
  } catch {
    return false;
  }
  if (env.LOCAL === '1' && url.hostname === '127.0.0.1') return true;
  return (
    url.protocol === 'https:' &&
    !url.port &&
    /^(fcm\.googleapis\.com|.+\.push\.apple\.com|.+\.push\.services\.mozilla\.com|.+\.notify\.windows\.com)$/.test(url.hostname)
  );
}

export async function push(to, { publicKey, privateKey }, sender) {
  const key = await crypto.subtle.importKey('jwk', privateKey, ES256, false, ['sign']);
  const claims = { aud: new URL(to).origin, exp: Math.floor(Date.now() / 1000) + 3600, sub: sender };
  const text = `${encode({ typ: 'JWT', alg: 'ES256' })}.${encode(claims)}`;
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(text));
  return fetch(to, {
    method: 'POST',
    redirect: 'manual',
    headers: { authorization: `vapid t=${text}.${base64(signature)}, k=${publicKey}`, ttl: '3600', urgency: 'high' },
  });
}
