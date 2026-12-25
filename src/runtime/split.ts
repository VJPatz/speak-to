/** The speech models take 30 seconds at most. Longer answers are cut where the speaker is quietest. */
export function split(audio: Float32Array, rate = 16000, min = 15, max = 28): Float32Array[] {
  const out: Float32Array[] = []
  const step = Math.round(rate * 0.1),
    wide = step * 3
  let from = 0
  while (audio.length - from > max * rate) {
    let best = from + max * rate,
      low = Infinity
    for (let i = from + min * rate; i + wide <= from + max * rate; i += step) {
      let e = 0
      for (let j = i; j < i + wide; j++) e += audio[j]! ** 2
      if (e < low) {
        low = e
        best = i + wide / 2
      }
    }
    out.push(audio.subarray(from, best))
    from = best
  }
  out.push(audio.subarray(from))
  return out
}
