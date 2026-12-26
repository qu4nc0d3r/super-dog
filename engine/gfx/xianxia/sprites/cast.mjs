/**
 * The channel's shared cast: everyone drawn from a description (keys in ../sprite-maker.mjs).
 * A person stays here for good, so every later episode shows the same one. Add new people and new
 * `outfits`; never change a look that is already here (test/xianxia.test.mjs keeps a fingerprint).
 */
export default {
  mac_dai_phu: {
    label: 'Mặc đại phu', build: 'gia', hairColor: 'xam', beard: 'de', color: 'than', inner: 'do', belt: 'do',
    trim: ['#e8b878', '#b87c48', '#84502c', '#54301f'],
  },
  le_phi_vu: {
    label: 'Lệ Phi Vũ', hair: 'duoi_ngua', hairColor: 'muc', color: ['#86a4dc', '#4c6cb0', '#304680', '#1e2c58'], robe: 'ngan', sleeve: 'gon', inner: 'xam', belt: 'do', pants: 'den', shoes: 'nau', boots: true, item: 'dao',
  },
  nam_cung_uyen: {
    label: 'Nam Cung Uyển', build: 'nu', hair: 'bui_nu', color: 'trang', panel: 'hong', inner: 'hong', trim: 'hong', belt: 'hong', shoes: 'hong', sash: true,
  },
  truong_lao: {
    label: 'Trưởng lão', build: 'gia', hair: 'quan', hairColor: 'bac', beard: 'dai', color: 'tim', panel: 'trang', trim: 'vang_kim', item: 'gay', itemColor: 'ngoc',
  },
  de_tu: { label: 'Đệ tử tông môn', hairColor: 'muc', color: 'trang', panel: 'ngoc', trim: 'ngoc', belt: 'ngoc', item: 'kiem_lung' },
  ma_tu: { label: 'Ma tu', hair: 'xoa', hairColor: 'bac', eyes: '#e02838', color: 'den', panel: 'do', inner: 'do', trim: 'do', belt: 'do' },
  duoc_dong: { label: 'Dược đồng', build: 'tre', hair: 'hai_bui', hairColor: 'nau', color: 'luc', robe: 'ngan', sleeve: 'gon', belt: 'nau', shoes: 'nau', item: 'gui' },
  kiem_khach: { label: 'Kiếm khách', hair: 'duoi_ngua', color: 'xam', robe: 'ngan', sleeve: 'gon', scarf: 'do', belt: 'nau', pants: 'den', shoes: 'nau', boots: true, item: 'kiem' },
  nu_kiem_khach: {
    label: 'Nữ kiếm khách', build: 'nu', hair: 'duoi_ngua', hairColor: 'muc', color: 'ngoc', robe: 'ngan', sleeve: 'gon', trim: 'vang_kim', cloak: 'trang', shoes: 'trang', boots: true, item: 'kiem',
  },
  dao_khach: { label: 'Đao khách', hair: 'non', cloak: 'than', color: 'do', robe: 'ngan', sleeve: 'gon', belt: 'nau', pants: 'den', boots: true, item: 'dao' },
  vo_tang: { label: 'Võ tăng', build: 'to', hair: 'troc', skin: 'ram', color: 'vang', robe: 'ngan', sleeve: 'gon', inner: 'do', trim: 'do', belt: 'do', shoes: 'nau' },
  ao_choang: { label: 'Người áo choàng', hair: 'mu_trum', cloak: 'tim', color: 'den', sleeve: 'gon', belt: 'tim', eyes: '#c46bff' },
};
