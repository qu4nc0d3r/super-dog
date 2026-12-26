import { createHash } from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { PixelBuffer, drawCharacter, getPalette } from '../engine/gfx/index.mjs';
import { BACKDROPS, CAST, EFFECTS, FIGURES, PORTRAITS, PROPS, REALMS, SPRITES, SPRITE_LOOKS, createXianxiaKit, realmMeter, realmValue } from '../engine/gfx/xianxia/index.mjs';
import { drawHud, drawWatermark, watermarkTextFor } from '../engine/ui/index.mjs';

function paint(fn, t = 1.3) {
  const buf = new PixelBuffer(180, 320);
  fn(createXianxiaKit({ buf, t, seed: 'test' }));
  return Buffer.from(buf.data);
}
const isBlank = (pixels) => pixels.every((v) => v === 0);

const KINDS = {
  backdrop: [BACKDROPS, 7, (kit, id) => kit.backdrop(id)],
  person: [CAST, 6, (kit, id) => kit.person(id, { x: 90, y: 213 })],
  flying: [CAST, 6, (kit, id) => kit.flying(id, { x: 90, y: 200 })],
  prop: [PROPS, 11, (kit, id) => kit.prop(id, { x: 90, y: 150 })],
  effect: [EFFECTS, 5, (kit, id) => kit.effect(id, { x: 90, y: 180 })],
};

for (const [kind, [table, count, draw]] of Object.entries(KINDS)) {
  test(`every xianxia ${kind} draws, is distinct, and is a pure function of t`, () => {
    const ids = Object.keys(table);
    assert.equal(ids.length, count);
    const images = new Set();
    for (const id of ids) {
      const first = paint((kit) => draw(kit, id), 2.1);
      paint((kit) => draw(kit, id), 0.4);
      assert.ok(!isBlank(first), `${id} must draw something`);
      assert.ok(first.equals(paint((kit) => draw(kit, id), 2.1)), `${id} must not depend on earlier frames`);
      // The sword slash is driven by `progress` alone.
      if (id !== 'kiem_quang') assert.ok(!first.equals(paint((kit) => draw(kit, id), 2.9)), `${id} must move with t`);
      assert.ok(typeof table[id].label === 'string' && table[id].label.length > 0);
      images.add(first.toString('base64'));
    }
    assert.equal(images.size, count);
  });

  test(`an unknown xianxia ${kind} names the valid ids`, () => {
    assert.throws(() => paint((kit) => draw(kit, 'nope')), new RegExp(Object.keys(table)[0]));
  });
}

test('props survive tiny scales, off-screen positions, and extreme states', () => {
  for (const id of Object.keys(PROPS)) {
    for (const options of [{ x: 90, y: 90, scale: 0.15 }, { x: -20, y: 330 }, { x: 400, y: -400 }]) {
      assert.doesNotThrow(() => paint((kit) => kit.prop(id, options)), id);
    }
    assert.throws(() => paint((kit) => kit.prop(id)), /numeric x and y/);
  }
  assert.doesNotThrow(() => paint((kit) => {
    kit.prop('phu_luc', { x: 90, y: 90, burn: 1 });
    kit.prop('dan_duoc', { x: 90, y: 90, count: 1, grade: 'kim' });
    kit.prop('tui_tru_vat', { x: 90, y: 90, open: 1 });
    kit.prop('ngoc_gian', { x: 90, y: 90, active: 1 });
  }));
  assert.throws(() => paint((kit) => kit.prop('dan_duoc', { x: 9, y: 9, grade: 'x' })), /luc/);
  assert.throws(() => paint((kit) => kit.prop('linh_thach', { x: 9, y: 9, kind: 'x' })), /thuy/);
});

test('timed effects accept the whole progress range', () => {
  for (const progress of [0, 0.5, 1]) {
    assert.doesNotThrow(() => paint((kit) => {
      kit.effect('dot_pha', { x: 90, y: 200, progress });
      kit.effect('kiem_quang', { x: 90, y: 160, progress });
      kit.effect('ho_thuan', { x: 90, y: 160, hit: progress });
    }));
  }
});

test('prop opacity fades the whole prop', () => {
  assert.ok(isBlank(paint((kit) => kit.prop('binh_nho', { x: 90, y: 90, opacity: 0 }))));
});

test('sitting lowers the head and keeps the ground line', () => {
  const box = (pose) => {
    const buf = new PixelBuffer(180, 320);
    drawCharacter(buf, { x: 90, y: 200, outfit: 'robe', hairStyle: 'topknot', pose, shadow: false });
    let top = 320;
    let bottom = 0;
    for (let i = 3; i < buf.data.length; i += 4) {
      if (!buf.data[i]) continue;
      const y = Math.floor(i / 4 / 180);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
    return { top, bottom };
  };
  assert.ok(box('meditate').top > box('idle').top + 5);
  assert.ok(Math.abs(box('meditate').bottom - box('idle').bottom) <= 2);
});

function fakeTextCtx() {
  const ops = [];
  return {
    ops,
    save() {},
    restore() {},
    measureText: (s) => ({ width: [...s].length * 7 }),
    fillText: (text, x, y) => ops.push({ text, x, y }),
    fillRect: (x, y, w, h) => ops.push({ x, y, w, h, color: ops.fill }),
  };
}

test('realm meters climb the ladder and the HUD names the realm without resizing', () => {
  const ids = Object.keys(REALMS);
  assert.deepEqual(ids, ['luyen_khi', 'truc_co', 'ket_dan', 'nguyen_anh', 'hoa_than']);
  for (let i = 1; i < ids.length; i += 1) assert.ok(realmValue(ids[i], 0) > realmValue(ids[i - 1], 1));
  assert.throws(() => realmValue('nope'), /luyen_khi/);

  const meter = realmMeter('luyen_khi', 'hoa_than');
  const barWidths = new Set();
  ids.forEach((id) => {
    const ctx = fakeTextCtx();
    drawHud(ctx, { meters: [{ ...meter, value: realmValue(id) }], palette: getPalette('xianxia_jade') });
    const texts = ctx.ops.filter((o) => o.text).map((o) => o.text);
    assert.ok(texts.includes(REALMS[id].toUpperCase()), `${id} must be named`);
    assert.ok(!texts.some((s) => s.includes('%')));
    barWidths.add(Math.max(...ctx.ops.filter((o) => o.w).map((o) => o.x + o.w)));
  });
  assert.equal(barWidths.size, 1);
});

test('the channel mark follows meta.channel and rejects unknown channels', () => {
  assert.equal(watermarkTextFor(undefined), 'GIẢI MÃ QUANH TA');
  assert.equal(watermarkTextFor('donghua'), 'THẾ GIỚI DONGHUA');
  assert.throws(() => watermarkTextFor('nope'), /donghua/);
  const ctx = fakeTextCtx();
  drawWatermark(ctx, 'donghua');
  assert.ok(ctx.ops.some((o) => o.text === 'THẾ GIỚI DONGHUA'));
});

const paintPortrait = (options, state = {}, id = 'tan_tu') => {
  const fine = new PixelBuffer(360, 640);
  const kit = createXianxiaKit({ buf: new PixelBuffer(180, 320), fineLayer: () => fine, t: 1, ...state });
  kit.portrait(id, options);
  return fine;
};
const samePixels = (a, b) => Buffer.from(a.data).equals(Buffer.from(b.data));

for (const [id, { eyes, mouth }] of Object.entries(PORTRAITS)) test(`every pair of ${id} portrait eyes and mouth draws, repeatably and inside the Safe Zone`, () => {
  assert.deepEqual(Object.keys(eyes), Object.keys(mouth));
  const seen = new Set();
  for (const e of Object.keys(eyes)) {
    for (const m of Object.keys(mouth)) {
      const a = paintPortrait({ eyes: e, mouth: m }, {}, id);
      assert.ok(samePixels(a, paintPortrait({ eyes: e, mouth: m }, {}, id)), `${e}/${m} must be deterministic`);
      seen.add(Buffer.from(a.data).toString('latin1'));
      for (let i = 3; i < a.data.length; i += 4) {
        if (!a.data[i]) continue;
        const px = (i >> 2) % 360;
        const py = Math.floor((i >> 2) / 360);
        assert.ok(px >= 16 && px < 306 && py >= 60 && py < 500, `${e}/${m} leaves the Safe Zone at ${px},${py}`);
      }
    }
  }
  assert.equal(seen.size, 64);
});

test('every full figure draws head to toe in every expression, repeatably, inside the Safe Zone and with its shadow on the ground', () => {
  const paint = (id, options) => {
    const fine = new PixelBuffer(360, 640);
    const buf = new PixelBuffer(180, 320);
    createXianxiaKit({ buf, fineLayer: () => fine, t: 1 }).figure(id, options);
    return { fine, buf };
  };
  const all = Object.values(FIGURES).flatMap((poses) => Object.values(poses));
  assert.equal(new Set(all.map(({ width, height }) => `${width}x${height}`)).size, 1, 'poses share one canvas so nobody shifts');
  for (const [id, poses] of Object.entries(FIGURES)) {
    for (const [pose, { eyes }] of Object.entries(poses)) {
      for (const expression of Object.keys(eyes)) {
        const { fine } = paint(id, { pose, expression, x: 72 });
        assert.ok(samePixels(fine, paint(id, { pose, expression, x: 72 }).fine), `${id}/${pose} must be deterministic`);
        const rows = [];
        for (let i = 3; i < fine.data.length; i += 4) {
          if (!fine.data[i]) continue;
          const px = (i >> 2) % 360;
          assert.ok(px >= 16 && px < 306, `${id}/${pose}/${expression} leaves the Safe Zone at x ${px}`);
          rows.push(Math.floor((i >> 2) / 360));
        }
        assert.ok(rows.length > 12000, `${id}/${pose} has holes: only ${rows.length} pixels drawn`);
        assert.equal(rows.at(-1), 425, `${id}/${pose} must stand on the shared ground line`);
        assert.ok(rows[0] >= 60 && rows.at(-1) - rows[0] > 280, `${id}/${pose} must show the whole person`);
      }
    }
  }
  assert.ok(samePixels(paint('han_lap', { y: 200, ground: 213 }).buf, paint('han_lap').buf), 'the shadow stays on the ground when lifted');
  assert.throws(() => paint('han_lap', { pose: 'x' }), /recoil/);
  assert.throws(() => paint('tan_tu'), /han_lap/);
});

test('every small sprite keeps its feet on the ground line, moves with t, and changes clothes only by colour', () => {
  const at = (id, options, t = 1) => {
    const buf = new PixelBuffer(180, 320);
    createXianxiaKit({ buf, t }).sprite(id, { x: 80, ...options });
    return buf;
  };
  const opaque = (buf) => {
    const cells = [];
    for (let i = 3; i < buf.data.length; i += 4) if (buf.data[i] === 255) cells.push(i >> 2);
    return cells;
  };
  for (const [id, { outfits }] of Object.entries(SPRITES)) {
    for (const pose of ['stand', 'talk', 'walk', 'charge', 'strike', 'recoil']) {
      for (const progress of [0, 0.5, 0.9, 1]) {
        for (const t of [0.2, 0.7, 1.15]) {
          const buf = at(id, { pose, progress }, t);
          assert.ok(samePixels(buf, at(id, { pose, progress }, t)), `${id}/${pose} must be deterministic`);
          const cells = opaque(buf);
          const rows = cells.map((c) => Math.floor(c / 180));
          const height = Math.max(...rows) - Math.min(...rows) + 1;
          assert.ok(Math.abs(Math.max(...rows) - 211) <= 1, `${id}/${pose} must stand on the ground line`);
          assert.ok(height >= (id === 'duoc_dong' ? 36 : 40) && height <= 52, `${id}/${pose} is ${height} px tall, not a small sprite`);
        }
      }
    }
    assert.ok(!samePixels(at(id, { pose: 'walk' }, 1), at(id, { pose: 'walk' }, 1.3)), 'walking moves');
    const looks = Object.keys(outfits).map((outfit) => at(id, { outfit }));
    assert.deepEqual(Object.keys(outfits), Object.keys((PORTRAITS[id] ?? { outfits: { default: [] } }).outfits), 'sprites and portraits share outfit names');
    for (const look of looks.slice(1)) {
      assert.deepEqual(opaque(look), opaque(looks[0]), 'clothes never change the shape');
      assert.ok(!samePixels(look, looks[0]));
    }
  }
  assert.ok(!samePixels(at('han_lap', {}), at('han_lap', { flip: true })));
  assert.ok(!samePixels(at('han_lap', {}), at('han_lap', { glow: { color: '#9cffe0', strength: 0.5 } })));
  assert.throws(() => at('nope', {}), /han_lap/);
  assert.throws(() => at('han_lap', { pose: 'nope' }), /strike/);
  assert.throws(() => at('han_lap', { outfit: 'nope' }), /mon_do/);
  assert.throws(() => at('han_lap', { x: NaN }), /numeric/);
});

// Channel viewers know these people: a changed fingerprint means someone no longer looks like in earlier episodes.
const LOOKS_IN_USE = {
  'ao_choang/default': '2a04f5d92bde',
  'dao_khach/default': '5617fd9efc79',
  'de_tu/default': 'b5ba16ac759d',
  'duoc_dong/default': 'fa8dc359b45d',
  'han_lap/hoang_phong': '5d597968ddf3',
  'han_lap/mon_do': '5729585cc27d',
  'han_lap/tu_si': '28a85f6e4842',
  'kiem_khach/default': '330334289b33',
  'le_phi_vu/default': 'fb2737bb7484',
  'ma_tu/default': 'e449fe6e5b67',
  'mac_dai_phu/default': '5f99681f91f7',
  'nam_cung_uyen/default': 'ce7a9e4a0317',
  'nu_kiem_khach/default': '1efcf8bbf1e5',
  'tan_tu/default': 'cb108c209013',
  'truong_lao/default': '633ce133301e',
  'vo_tang/default': 'aece7cca6d72',
};

test('people from earlier episodes keep their look', () => {
  const now = {};
  for (const [id, { outfits }] of Object.entries(SPRITES)) {
    for (const outfit of Object.keys(outfits)) {
      const hash = createHash('sha256');
      for (const pose of ['stand', 'walk', 'charge', 'strike', 'recoil']) {
        const buf = new PixelBuffer(180, 320);
        createXianxiaKit({ buf, t: 1 }).sprite(id, { x: 90, pose, outfit });
        hash.update(buf.data);
      }
      now[`${id}/${outfit}`] = hash.digest('hex').slice(0, 12);
    }
  }
  assert.deepEqual(now, LOOKS_IN_USE, 'add a line for a new person or outfit; never change an existing line, give the changed look a new id or outfit instead');
});

test('a new person is drawn from a description alone, at the same size as the approved sprites', () => {
  const at = (who, options, t = 1) => {
    const buf = new PixelBuffer(180, 320);
    createXianxiaKit({ buf, t }).sprite(who, { x: 90, ...options });
    return buf;
  };
  const people = Object.entries(SPRITE_LOOKS).flatMap(([part, choices]) => Object.keys(choices).map((choice) => ({ [part]: choice })));
  people.push({ build: 'to', item: 'dao', cloak: 'do', robe: 'dai' }, { build: 'to', hair: 'duoi_ngua', scarf: 'tim', sash: true, vest: true, panel: 'trang' });
  const seen = new Set();
  for (const who of people) {
    const name = JSON.stringify(who);
    for (const pose of ['stand', 'walk', 'charge', 'strike', 'recoil']) {
      const buf = at(who, { pose });
      let [top, bottom] = [320, 0];
      for (let i = 3; i < buf.data.length; i += 4) {
        if (buf.data[i] !== 255) continue;
        const [col, row] = [(i >> 2) % 180, Math.floor((i >> 2) / 180)];
        [top, bottom] = [Math.min(top, row), Math.max(bottom, row)];
        assert.ok(col > 90 - 34 && col < 90 + 37, `${name}/${pose} is cut off at the side`);
      }
      assert.ok(Math.abs(bottom - 211) <= 1, `${name}/${pose} must stand on the ground line, not ${bottom}`);
      assert.ok(bottom - top >= 36 && bottom - top <= 57, `${name}/${pose} is ${bottom - top + 1} px tall`);
    }
    assert.ok(samePixels(at(who), at({ ...who })), 'the same description always gives the same person');
    seen.add(Buffer.from(at(who).data.buffer).toString('base64'));
  }
  // The four defaults (nam, bui, dai robe, rong sleeve) describe one and the same person
  assert.equal(seen.size, people.length - 3, 'every choice changes the picture');
  const changing = { color: 'nau', outfits: { ngheo: {}, giau: { color: 'tim', trim: 'vang_kim' } } };
  assert.ok(!samePixels(at(changing, { outfit: 'ngheo' }), at(changing, { outfit: 'giau' })));
  assert.throws(() => at({ hair: 'x' }), /hai_bui/);
  assert.throws(() => at({ colour: 'do' }), /hairColor/);
  assert.throws(() => at({ color: 'x' }), /vang_kim/);
  assert.throws(() => at({ hairColor: ['#ffffff'] }), /4 #rrggbb/);
  assert.throws(() => at(changing, { outfit: 'x' }), /ngheo/);
});

test('portrait blinks, talks and hops from time alone', () => {
  assert.ok(samePixels(paintPortrait({}, { t: 1.85 }), paintPortrait({ eyes: 'closed' }, { t: 1.85 })), 'blink closes the eyes');
  const mouths = new Set();
  for (let t = 1; t < 1.5; t += 1 / 30) mouths.add(Buffer.from(paintPortrait({ talking: true, eyes: 'closed' }, { t }).data).toString('latin1'));
  assert.ok(mouths.size >= 3, 'the mouth moves while talking');
  assert.ok(!samePixels(paintPortrait({ expression: 'shock' }, { beatTime: 0.12 }), paintPortrait({ expression: 'shock' }, { beatTime: 1 })));
  assert.ok(samePixels(paintPortrait({}, { beatTime: 0.12 }), paintPortrait({}, { beatTime: 1 })));
});

test('portrait rejects unknown names, bad positions and a state without the fine layer', () => {
  assert.throws(() => paintPortrait({ expression: 'x' }), /neutral/);
  assert.throws(() => paintPortrait({ mouth: 'x' }), /mouth/);
  assert.throws(() => paintPortrait({ x: NaN }), /numeric/);
  assert.throws(() => createXianxiaKit({ buf: new PixelBuffer(180, 320) }).portrait('tan_tu'), /fineLayer/);
});

test('two portraits face each other, glow lights the facing side and the soul stream is deterministic', () => {
  const plain = paintPortrait({ x: 90 });
  const mirrored = paintPortrait({ x: 90, flip: true });
  const row = (buf, y, x) => [...buf.data.slice((y * 360 + x) * 4, (y * 360 + x) * 4 + 4)];
  const left = 180 - PORTRAITS.tan_tu.width / 2;
  for (const col of [40, 120, 200]) assert.deepEqual(row(mirrored, 380, left + PORTRAITS.tan_tu.width - 1 - col), row(plain, 380, left + col));
  assert.ok(!samePixels(plain, paintPortrait({ x: 90, glow: { color: '#a23cf0', strength: 0.5 } })));
  const stream = (options) => {
    const fine = new PixelBuffer(360, 640);
    createXianxiaKit({ buf: new PixelBuffer(180, 320), fineLayer: () => fine, t: 1 }).soulStream({ x: 60, y: 170, x2: 110, y2: 160, ...options });
    return fine;
  };
  assert.ok(samePixels(stream({ reach: 0.6 }), stream({ reach: 0.6 })));
  assert.ok(!samePixels(stream({ reach: 0.6 }), stream({ reach: 1 })));
  assert.ok(!samePixels(stream({}), stream({ shatter: 0.5 })));
});
