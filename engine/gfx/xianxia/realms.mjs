/** Cultivation realms of the mortal world, in ascending order, and the HUD meter that shows them. */

export const REALMS = Object.freeze({
  luyen_khi: 'Luyện Khí',
  truc_co: 'Trúc Cơ',
  ket_dan: 'Kết Đan',
  nguyen_anh: 'Nguyên Anh',
  hoa_than: 'Hóa Thần',
});

const IDS = Object.keys(REALMS);

/**
 * Meter value for the middle of a realm; `within` (0..1) places it inside the realm.
 */
export function realmValue(id, within = 0.5) {
  const index = IDS.indexOf(id);
  if (index < 0) throw new Error(`Unknown realm "${id}" (use ${IDS.join(', ')})`);
  return (index + Math.min(0.999, Math.max(0, within))) / IDS.length;
}

/** An entry for a beat's `meters` that climbs from one realm to another. */
export function realmMeter(from, to = from, { label = 'CẢNH GIỚI', color = '#a4f5bc' } = {}) {
  return { label, color, from: realmValue(from), to: realmValue(to), stages: Object.values(REALMS) };
}
