// 結果発表。ニ長調、16分音符を1単位とし、音高は中央のレ (D4) からの半音数。
(root => {
  const level = height => Math.min(10, Math.max(0, Math.floor(height / 100)));

  // [長さ, 主旋律, 下の声部]。上の段階ほど、終止の前に応答や駆け上がりを足す。
  const call = [[3, 0, -5], [1, -5, -8], [2, 2, -5], [2, 4, 0]];
  const reply = [[2, 7, 4], [1, 4, 0], [1, 7, 4], [3, 9, 5], [1, 5, 0]];
  const climb = [[2, 2, -5], [1, 4, 0], [1, 5, 2], [3, 7, 2], [1, 11, 7]];
  const salute = [[3, 12, 7], [1, 9, 5], [2, 11, 7], [2, 7, 2]];
  const phrases = [
    [[2, -5], [2, 2]],
    [[2, -5], [3, 0], [1, 2]],
    call,
    [...call, [2, 2, -5]],
    [...call, [3, 7, 2], [1, 11, 7]],
    [...call, [2, 7, 4], [2, 9, 5], [2, 11, 7]],
    [...call, ...climb],
    [...call, ...reply, [3, 7, 2], [1, 11, 7]],
    [...call, ...reply, ...climb],
    [...call, ...reply, ...climb, ...salute],
  ];

  function build(ac, out, unpack, white) {
    const brass = unpack(root.BAND.brass), crash = unpack(root.BAND.crash);
    return height => {
      const rank = level(height);
      if (!rank) return;
      const tick = .105, start = ac.currentTime + .04;
      const mix = ac.createGain(), master = ac.createGain(), sources = [];
      mix.connect(master).connect(out);
      // 客席の左右から短い反射音。余韻も含めて一緒に止める。
      const pan = side => {
        const p = ac.createStereoPanner();
        p.pan.value = side;
        p.connect(mix);
        return p;
      };
      const left = pan(-.28), right = pan(.28);
      for (const side of [-1, 1]) {
        const delay = ac.createDelay(), echo = ac.createGain(), p = ac.createStereoPanner();
        delay.delayTime.value = side < 0 ? .064 : .126;
        echo.gain.value = side < 0 ? .18 : .11;
        p.pan.value = side * .8;
        mix.connect(delay).connect(echo).connect(p).connect(master);
      }

      function play(node, beat, length, volume, decay, dest = mix) {
        const at = start + beat * tick, end = at + length, g = ac.createGain();
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(volume, at + .005);
        g.gain.setValueAtTime(volume, end - decay);
        g.gain.exponentialRampToValueAtTime(.0001, end);
        node.connect(g).connect(dest);
        node.start(at);
        node.stop(end);
        sources.push(node);
      }
      function sample(buffer, rate = 1) {
        const s = ac.createBufferSource();
        s.buffer = buffer;
        s.playbackRate.value = rate;
        return s;
      }
      function horn(beat, pitch, length, volume, dest) {
        // 録音の立ち上がりで少し高い音程を落ち着かせる。
        const rate = 293.665 / 295.7 * 2 ** (pitch / 12);
        const s = sample(brass), at = start + beat * tick;
        s.playbackRate.setValueAtTime(rate * .988, at);
        s.playbackRate.linearRampToValueAtTime(rate, at + .24 / rate);
        const hold = Math.min(length * tick * .9, 1.28 / rate);
        const tail = length > 3 ? .42 : .13;
        play(s, beat, hold + tail, volume, tail, dest);
      }
      function drum(beat, volume) {
        const o = ac.createOscillator(), at = start + beat * tick;
        o.frequency.setValueAtTime(155, at);
        o.frequency.exponentialRampToValueAtTime(73.42, at + .055);
        play(o, beat, .48, volume, .46);
      }
      function bell(beat, pitch, dest) {
        const hz = 1174.66 * 2 ** (pitch / 12);
        for (const [partial, strength, duration] of [[1, .075, .78], [2.76, .016, .25]]) {
          const o = ac.createOscillator();
          o.frequency.value = hz * partial;
          play(o, beat, duration, strength, duration - .01, dest);
        }
      }

      let beat = 0;
      for (const [length, high, low] of phrases[rank - 1]) {
        horn(beat, high, length, length === 1 ? .41 : .55, left);
        if (rank >= 4) horn(beat, low, length, .31, right);
        if (rank >= 6 && length >= 2) horn(beat, high - 12, length, .23);
        if (rank >= 8 && beat >= 8) bell(beat, high, right);
        beat += length;
      }

      // 大太鼓、小太鼓のロール、最後の一打に向かって広がる金管とシンバル。
      if (rank >= 3) drum(beat, .24);
      if (rank >= 5) play(sample(crash), beat, 1.6, .35, .55);
      if (rank >= 7) {
        drum(0, .19);
        for (let i = 0; i < 8; i++) play(sample(white), beat - 4 + i / 2, .116, .022 + i * .008, .11);
      }
      if (rank >= 9) {
        drum(8, .16);
        drum(16, .21);
        play(sample(crash, 1.13), 0, 1.35, .23, .48);
      }
      if (rank === 10) {
        drum(24, .27);
        play(sample(crash, .92), 24, 1.65, .32, .65);
        for (const offset of [0, 8, 16, 24]) horn(offset, -17, 3, .28);
      }
      const hold = 3 + rank * .65;
      horn(beat, 0, hold, .51);
      if (rank >= 2) horn(beat, 4, hold, .34, right);
      if (rank >= 3) horn(beat, 7, hold, .37, left);
      if (rank >= 4) horn(beat, -12, hold, .38);
      if (rank >= 5) horn(beat, 12, hold, .28, right);
      if (rank >= 6) bell(beat, 0, left);
      if (rank >= 8) bell(beat + 1, 7, right);
      if (rank >= 9) bell(beat + 2, 12, left);
      if (rank === 10) {
        horn(beat, -5, hold, .33, left);
        horn(beat, -8, hold, .31, right);
        [-5, 0, 4, 7, 12].forEach((note, i) => bell(beat + 6 + i * .85, note, i % 2 ? left : right));
      }

      return () => {
        const t = ac.currentTime;
        master.gain.setValueAtTime(1, t);
        master.gain.linearRampToValueAtTime(0, t + .025);
        for (const s of sources) s.stop(t + .03);
      };
    };
  }
  root.Fanfare = { level, build };
})(globalThis);
