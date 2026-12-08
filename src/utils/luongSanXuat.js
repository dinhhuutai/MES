// ─────────────────────────────────────────────────────────────────────────────
// LUỒNG SẢN XUẤT THEO TÍNH CHẤT IN (mig 126) — GƯƠNG của backend `utils/luongSanXuat.js` (sửa luật thì sửa cả hai).
//   · `luong_sx` của phần in: THUONG · IN_KIENG · IN_EP · LOGO · KIENG_KHONG_EP (in kiếng đã bỏ ép — 1 công đoạn,
//     tem vẫn nhập kiếng).
//   · Phần in 2 công đoạn (IN_KIENG / IN_EP) ⇒ lệnh / dòng Kế hoạch có `giai_doan` 'IN' hoặc 'EP_UI' (ép ủi).
//   · Bỏ 1 công đoạn (Quản trị phần in): bỏ In ⇒ Logo · bỏ Ép ⇒ In kiếng (không ép) / In thường — `luongSauKhiBo`.
// ─────────────────────────────────────────────────────────────────────────────
export const GD_IN = 'IN';
export const GD_EP = 'EP_UI';

// 3 công đoạn In · In kiếng · Ép/Logo (14/11/2026) — luồng = tổ hợp công đoạn.
export const LUONG_SX = [
  { ma: 'THUONG', ten: 'In thường' },
  { ma: 'IN_KIENG', ten: 'In kiếng + Ép (kiếng ủi)' },
  { ma: 'IN_EP', ten: 'In + Logo' },
  { ma: 'LOGO', ten: 'Logo' },
  { ma: 'KIENG_KHONG_EP', ten: 'In kiếng' },
  { ma: 'KIENG_EP_IN', ten: 'In kiếng + Ép + In' },
];

// ⚠ KIẾNG ỦI CÓ IN THƯỜNG `KIENG_EP_IN` (08/12/2026 — gương BE): 3 công đoạn In kiếng · Ép · In nhưng 2 `giai_doan`; công
//   đoạn In của đợt là In kiếng hay In thường theo LOẠI ĐỢT (`inKiengDot`: 4I ⇒ In kiếng; đợt khác ⇒ In thường + Ép).
export const LUONG_3CD = 'KIENG_EP_IN';
export const laHaiCongDoan = (luong) => luong === 'IN_KIENG' || luong === 'IN_EP' || luong === LUONG_3CD;
export const laLogo = (luong) => luong === 'LOGO';
export const laKieng = (luong) => luong === 'IN_KIENG' || luong === 'KIENG_KHONG_EP' || luong === LUONG_3CD;
export const inKiengDot = (luong, maLoaiDot) => (luong === LUONG_3CD ? maLoaiDot === 'IN_KIENG' : luong === 'IN_KIENG' || luong === 'KIENG_KHONG_EP');
export function luongSauKhiBo(luong, bo) {
  if (!laHaiCongDoan(luong) || luong === LUONG_3CD) return null;
  if (bo !== GD_EP) return 'LOGO';
  return luong === 'IN_KIENG' ? 'KIENG_KHONG_EP' : 'THUONG';
}
// Thêm 1 công đoạn cho phần in 1 công đoạn — gương BE `luongSauKhiThem` (Quản trị phần in › Thêm công đoạn).
const THEM_CONG_DOAN = {
  THUONG: { luong: 'IN_EP', them: GD_EP },
  KIENG_KHONG_EP: { luong: 'IN_KIENG', them: GD_EP },
  LOGO: { luong: 'IN_EP', them: GD_IN },
  IN_KIENG: { luong: LUONG_3CD, them: GD_IN, inThuong: true },
};
export const luongSauKhiThem = (luong) => THEM_CONG_DOAN[luong || 'THUONG'] || null;
export const chuanGd = (gd) => (gd === GD_EP ? GD_EP : GD_IN);
export const laEp = (r) => chuanGd(r && r.giai_doan) === GD_EP;
// Dòng ép ủi của đợt CHƯA Ready mà chưa lưu được Kế hoạch tạm (BE chưa chạy mig 128 ⇒ không gắn `ep_tam_duoc`) — khóa
//   ô chọn ở Release 1 / Gom đợt vải. Có mig 128 ⇒ dòng ép chưa Ready lưu Kế hoạch tạm như dòng in.
export const epChoLapSau = (r) => laEp(r) && !r.qc_done && !r.ep_tam_duoc;

// Nhãn công đoạn loại ép theo PHƯƠNG ÁN IN của dòng (18/11/2026, người dùng: "badge còn ghi Ép/Logo, đổi thành Logo"): BE
//   tính PA dòng công đoạn ép theo tính chất in (`paCongDoanSql`: công tắc Logo ⇒ 5 Logo, còn lại 4 Ép; 4 Ép · 5 Logo từ
//   18/11). `pa` = 4 ⇒ "Ép"; còn lại (5 / dòng không mang PA) ⇒ "Logo" — từ 17/11 không còn In + Ép, chỉ In + Logo (DSP Logo)
//   và hàng 1 công đoạn luồng LOGO là hàng tổ Logo (ERP gửi Pain 5).
export const PAIN_EP = 4;
export const tenCdEp = (pa) => (Number(pa) === PAIN_EP ? 'Ép' : 'Logo');
// Nhãn công đoạn — null với phần in 1 công đoạn (không vẽ badge). Kiếng ủi (IN_KIENG) ⇒ "In kiếng" / "Ép" (16/11/2026 —
//   công tắc Logo tách khỏi Ép; ERP gửi kiếng ủi 2 lần: 4I In kiếng, đợt khác Ép); In + Logo ⇒ "In" / "Logo" (`tenCdEp(pa)`).
//   KIENG_EP_IN: công đoạn In ⇒ `kiengDot` true "In kiếng" · false "In" · không biết ⇒ "In / In kiếng".
export function nhanCongDoan(luong, gd, pa, kiengDot) {
  if (!laHaiCongDoan(luong)) return null;
  if (chuanGd(gd) === GD_EP) return luong === 'IN_KIENG' || luong === LUONG_3CD ? 'Ép' : tenCdEp(pa);
  if (luong === LUONG_3CD) return kiengDot === true ? 'In kiếng' : kiengDot === false ? 'In' : 'In / In kiếng';
  return luong === 'IN_KIENG' ? 'In kiếng' : 'In';
}

// ĐỢT THEO CÔNG ĐOẠN (16/11/2026 — gương BE `luongSanXuat.dotGd`): phần in kiếng ủi, đợt 4I (loại `IN_KIENG`) ⇒ công đoạn In
//   kiếng, đợt khác ⇒ Ép; null = đợt có cả 2 công đoạn. BE trả sẵn `cong_doan_dot` ở Release 1.
// ⚠ 25/11/2026 (mig 139): `cdDot` = `dot_vai_ve.cong_doan_dot` đánh dấu (IN · EP_UI · CA_HAI) THẮNG loại đợt — chỉ phần in
//   2 công đoạn (Thêm đợt vải tay / Quản trị phần in / ERP với tính chất "1 tờ TDTHĐH").
export const CD_CA_HAI = 'CA_HAI';
export function dotGd(luong, maLoaiDot, cdDot = null) {
  if (!laHaiCongDoan(luong)) return null;
  if (cdDot === GD_IN || cdDot === GD_EP) return cdDot;
  if (cdDot === CD_CA_HAI || (luong !== 'IN_KIENG' && luong !== LUONG_3CD)) return null;
  if (luong === LUONG_3CD) return maLoaiDot === 'IN_KIENG' ? GD_IN : null;
  return maLoaiDot === 'IN_KIENG' ? GD_IN : GD_EP;
}

// Đợt của phần in 2 công đoạn mang CẢ 2 công đoạn ⇒ dòng mức đợt trước Release 1 (READY · QC READY) vẽ đủ 2 badge (18/11/2026).
//   `caHaiDot` = cờ BE của DÒNG (`ca_hai_cong_doan` — tính theo đợt, gồm đánh dấu mig 139); không có ⇒ luật cũ theo luồng
//   (In + Logo cả 2, kiếng ủi 1 công đoạn / đợt).
export const dotCaHaiCongDoan = (luong, caHaiDot) => laHaiCongDoan(luong)
  && (typeof caHaiDot === 'boolean' ? caHaiDot : luong !== 'IN_KIENG');

// MỌI công đoạn của PHẦN IN theo luồng, công đoạn đầu trước (`epTruoc` ⇒ ép trước): [{ gd, ten }] — phần in thường ⇒ [].
//   `pa` = PA của dòng (phần in 1 công đoạn LOGO: 4 ⇒ "Ép", còn lại "Logo" — như `CongDoanBadge hienLogo`);
//   `paEp` = PA công đoạn ép của phần in 2 công đoạn (BE `pa_cd_ep` = `paCongDoanEp(tính chất in)`; thiếu ⇒ "Logo").
//   `kiengDot` (boolean) = vẽ cho 1 ĐỢT của KIENG_EP_IN mang cả 2 công đoạn ⇒ [In kiếng | In, Ép].
export function dsCongDoan(luong, { pa, paEp, epTruoc = false, kiengDot } = {}) {
  if (luong === 'LOGO') return [{ gd: GD_EP, ten: tenCdEp(pa) }];
  if (luong === 'KIENG_KHONG_EP') return [{ gd: GD_IN, ten: 'In kiếng' }];
  if (!laHaiCongDoan(luong)) return [];
  if (luong === LUONG_3CD && typeof kiengDot === 'boolean') {
    const ds2 = [{ gd: GD_IN, ten: kiengDot ? 'In kiếng' : 'In' }, { gd: GD_EP, ten: 'Ép' }];
    return epTruoc ? ds2.reverse() : ds2;
  }
  if (luong === LUONG_3CD) {
    const ds3 = [{ gd: GD_IN, ten: 'In kiếng' }, { gd: GD_EP, ten: 'Ép' }, { gd: GD_IN, ten: 'In', inThuong: true }];
    return epTruoc ? [ds3[1], ds3[0], ds3[2]] : ds3;
  }
  const ds = [{ gd: GD_IN, ten: nhanCongDoan(luong, GD_IN) }, { gd: GD_EP, ten: nhanCongDoan(luong, GD_EP, paEp) }];
  return epTruoc ? ds.reverse() : ds;
}

export const tenLuong = (luong) => (LUONG_SX.find((l) => l.ma === luong) || LUONG_SX[0]).ten;

// Khóa so sánh "cùng công đoạn" khi gom dòng / gộp lệnh — lệnh in và lệnh ép ủi KHÔNG BAO GIỜ gom chung.
//   KIENG_EP_IN: lệnh In kiếng (`in_kieng`) và lệnh In thường cũng không gom chung.
const kiengDong = (r) => (typeof r.in_kieng === 'boolean' ? r.in_kieng : inKiengDot(r.luong_sx, r.ma_loai_dot_vai || r.ma_loai));
// Công đoạn In của DÒNG là In kiếng? — chỉ trả boolean khi dòng mang đủ dữ liệu (`in_kieng` BE hoặc mã loại đợt); không ⇒ undefined.
export const kiengCuaDong = (r) => (!r ? undefined : typeof r.in_kieng === 'boolean' ? r.in_kieng
  : (r.ma_loai_dot_vai || r.ma_loai) ? kiengDong(r) : undefined);
export const khoaCongDoan = (r) => `${chuanGd(r && r.giai_doan)}${r && r.luong_sx === LUONG_3CD && chuanGd(r.giai_doan) === GD_IN ? (kiengDong(r) ? '|K' : '|T') : ''}`;
