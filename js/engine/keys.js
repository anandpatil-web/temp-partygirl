export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (t) => t * t * (3 - 2 * t);
export const lerp = (a, b, t) => a + (b - a) * t;

/** Scalar keyframes [[u, v], …] → value at u (eased between keys). */
export function key(keys, u, fallback = 0) {
  if (!keys || !keys.length) return fallback;
  if (u <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (u <= keys[i][0]) {
      const [ua, va] = keys[i - 1];
      const [ub, vb] = keys[i];
      return lerp(va, vb, smooth((u - ua) / (ub - ua || 1)));
    }
  }
  return keys[keys.length - 1][1];
}

/** Vector keyframes [[u, a, b, c…], …] → [a, b, c…] at u. */
export function keyVec(keys, u) {
  if (!keys || !keys.length) return null;
  if (u <= keys[0][0]) return keys[0].slice(1);
  for (let i = 1; i < keys.length; i++) {
    if (u <= keys[i][0]) {
      const A = keys[i - 1], B = keys[i];
      const f = smooth((u - A[0]) / (B[0] - A[0] || 1));
      return A.slice(1).map((v, k) => lerp(v, B[k + 1], f));
    }
  }
  return keys[keys.length - 1].slice(1);
}

/** Local progress of a layer at master time T, or -1 when it is not live. */
export function localU(layer, T) {
  const [a, b] = layer.at;
  if (T < a || T >= b) return -1;
  return (T - a) / (b - a);
}
