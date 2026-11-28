/** 带状态的伪随机数：同一 seed 下可复现，读档后战斗结果不会“变卦”。 */

/** mulberry32：返回 [0,1) 的随机数与推进后的状态 */
export function rand(state: number): [number, number] {
  const t = (state + 0x6d2b79f5) | 0;
  let r = Math.imul(t ^ (t >>> 15), 1 | t);
  r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
  const v = ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  return [v, t];
}

/** 闭区间整数随机 */
export function randInt(state: number, min: number, max: number): [number, number] {
  const [v, next] = rand(state);
  return [min + Math.floor(v * (max - min + 1)), next];
}

/** 浮点抖动：base * [1-amt, 1+amt] */
export function jitter(state: number, base: number, amt: number): [number, number] {
  const [v, next] = rand(state);
  return [base * (1 - amt + v * amt * 2), next];
}

export function seedFromNow(): number {
  return (Date.now() ^ (Math.random() * 0xffffffff)) >>> 0;
}
