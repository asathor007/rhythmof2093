// 物件短音。24 kHz 单声道，只合成干声，空间位置和余响交给场景处理。
const hz = 24000, rad = 2 * Math.PI / hz
const D = 293.665, F = 349.228, G = 391.995, A = 440, C = 523.251
const lengths = {
  chime: 2.48, cup: 1.05, paper: 1.01, drop: .78, rain: 1.39,
  umbrella: 1.09, bench: 1.16, lamp: 1.43, tree: 1.74, air: 1.25,
  rail: 1.69, radio: .64
}

export function timbre(name, opening = true) {
  const data = new Float32Array(Math.round((lengths[name] || .78) * hz))
  let seed = opening ? 932048 : 482093
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }

  // 在主振动上叠加衰减速度各异的分音。末两参数让敲击或水泡的音高自然回落或上浮。
  function mode(at, pitch, volume, decay, attack = .008, bend = 0, settle = .015) {
    const start = Math.round(at * hz)
    const end = Math.min(data.length, start + Math.ceil(decay * 7 * hz))
    const fading = Math.exp(-1 / (decay * hz)), turning = Math.exp(-1 / (settle * hz))
    const step = pitch * rad, rise = 1 / (attack * hz)
    let phase = 0, glide = bend * rad, x = 0
    for (let i = start; i < end; ++i) {
      data[i] += volume * Math.sin(phase) * x * (2 - x)
      x = Math.min(1, x + rise)
      phase += step + glide
      glide *= turning
      volume *= fading
    }
  }

  // 纸、布与玻璃上的指腹摩擦。两级滤波，掐掉白噪声的高频尖刺。
  function brush(at, seconds, volume, color) {
    const start = Math.round(at * hz)
    const n = Math.min(data.length - start, Math.round(seconds * hz))
    let a = 0, b = 0, c = 0
    for (let i = 0; i < n; ++i) {
      a += (rand() * 2 - 1 - a) * color
      b += (a - b) * color
      c += (b - c) * color * .48
      const x = i / n
      data[start + i] += (b - c) * volume * 6.75 * x * (1 - x) ** 2
    }
  }

  function bead(at, pitch, volume) {
    brush(at, .029, volume * .47, .43)
    mode(at, pitch, volume, .056, .006, -pitch * .39, .013)
    mode(at + .003, pitch * 2.015, volume * .27, .032, .008, -pitch * .61)
    mode(at + .019, pitch * 1.002, volume * .39, .163, .031)
  }
  function latch(at, volume) {
    brush(at, .036, volume * .85, .49)
    mode(at, D, volume, .022, .003, 32)
    mode(at, A * 2, volume * .37, .018, .003, 16)
    mode(at + .024, D * 1.89, volume * .26, .023, .004)
  }

  switch (name) {
    case 'chime': {
      // 碰到不完全同音的第二片铜，风铃在尾音中缓慢拍动。
      const f = opening ? D * 2 : A
      mode(0, f, .71, .426, .013, 1.4)
      mode(0, f * 2.037, .14, .153)
      mode(.008, f * 3.11, .053, .072)
      mode(.077, f - 2.1, .32, .48, .14)
      mode(.243, f * .75, .21, .35, .057)
      break
    }
    case 'cup': {
      const f = opening ? A : F
      brush(0, .087, .58, .31)
      mode(0, f / 2, .43, .045, .005, 12)
      mode(.004, f * 2, .36, .132, .005)
      mode(.006, f * 2.68, .12, .068)
      mode(.014, f, .52, .211, .019)
      mode(.048, f * 1.005, .23, .14, .021)
      break
    }
    case 'paper':
      for (const at of [0, .162, .272]) {
        brush(at, .183, .57, .29)
        for (let k = 0; k < 7; k++) brush(at + .111 * rand(), .027, .23, .39)
      }
      mode(.006, opening ? F : D, .32, .117, .023, -18)
      mode(.191, C, .15, .162, .066)
      break
    case 'rain':
      bead(0, opening ? A : D, .7)
      bead(.115, opening ? D * 2 : A / 2, .33)
      if (opening) {
        bead(.268, A * 2, .18)
        mode(.114, D, .25, .255, .093)
        mode(.185, A, .145, .224, .125)
      }
      break
    case 'umbrella':
      // 伞骨弹出、绸布绷紧，最后是落在伞面上的两滴水。
      latch(0, .31)
      brush(.008, .26, 1.06, .26)
      mode(.056, D / 2, .66, .078, .032, opening ? -32 : 26, .037)
      mode(.066, A / 2, .35, .19, .038, -8)
      mode(.103, D, .23, .124, .016)
      if (opening) {
        bead(.253, A, .17)
        bead(.396, D, .23)
      }
      break
    case 'bench':
      brush(0, .267, .84, .17)
      mode(0, F / 2, .75, .119, .013, opening ? 12 : -9, .044)
      mode(.003, F * 1.32, .22, .054, .005)
      mode(.014, C / 2, .32, .19, .026)
      mode(.047, F, .28, .209, .053, opening ? 4 : -6, .08)
      break
    case 'lamp':
      latch(0, .57)
      latch(.052, .21)
      mode(.034, opening ? F : F / 2, .44, opening ? .32 : .104, .067)
      mode(.059, C, .22, .167, .07)
      if (opening) mode(.088, F * 2, .08, .23, .134)
      break
    case 'tree':
      brush(0, .64, .68, .17)
      for (let i = 0; i < 21; i++) brush(rand() * .55, .043 + rand() * .076, .22, .42)
      mode(0, opening ? G : D, .39, .24, .032)
      mode(.06, D * 2, .16, .32, .113)
      mode(.148, G * 2 - 1.6, .104, .25, .173)
      break
    case 'air':
      for (const t of [0, .044, .103]) {
        brush(t, .073, .86, .36)
        mode(t, G * 2, .17, .06, .009, -12)
      }
      mode(.123, D, .56, .18, .009, opening ? -31 : 22, .022)
      mode(.134, G / 2, .27, .225, .044)
      if (opening) brush(.119, .45, .72, .114)
      break
    case 'rail':
      latch(0, .42)
      mode(.013, opening ? C : C / 2, .39, .286, .045, opening ? -7 : 6, .071)
      mode(.045, G, .24, .286, .104)
      mode(.091, C * 2 + 2, .074, .144, .029)
      break
    case 'radio':
      latch(0, .55)
      if (opening) {
        latch(.058, .28)
        latch(.102, .14)
        brush(.024, .311, .74, .265)
      }
      mode(.015, C / 2, .31, .115, .015, opening ? -33 : 18, .041)
      mode(.09, G / 2, .17, .11, .051)
      break
    case 'drop':
      bead(0, opening ? G : D, .62)
      mode(.019, D, .19, .134, .039)
      break
  }

  let peak = 0
  for (let i = 0; i < data.length; ++i) {
    data[i] *= Math.min(1, i / 72, (data.length - 1 - i) / 768)
    peak = Math.max(peak, Math.abs(data[i]))
  }
  if (peak) for (let i = 0; i < data.length; ++i) data[i] /= peak
  return data
}
