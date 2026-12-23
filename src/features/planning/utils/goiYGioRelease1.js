// GỢI Ý GIỜ RELEASE 1 — KHU MÁY (22/12/2026, người dùng: "nhập SL release, ngày, chuyền rồi thì tự chọn giờ bắt đầu, kết thúc và định
//   mức, xếp vào lịch trống gần nhất"; chốt: CHỈ khu Máy). Luật ở BE `kehoachtudong/goiYGioRelease1.js` — ở đây chỉ gọi + câu mô tả.
//   Dùng ở sidebar Release 1 (1 phần in) và modal Release 1 nhiều dòng. Ô người lập SỬA TAY (giờ / định mức) luôn thắng — nơi gọi
//   giữ cờ `tay` và không ghi đè ô đó.
import { goiYGioRelease1 } from '../../../services/planningService';
import { timChuyen } from './chuyenGiaCong';
import { fmtNum } from '../../../utils/format';

export const laChuyenMay = (chuyen, id) => timChuyen(chuyen, id)?.ma_loai_chuyen === 'MAY';

const NGUON_DM = { NHAP: 'định mức đã nhập', TAY: 'HSKT', ERP: 'HSKT (ERP)', LICH_SU: 'kế hoạch cũ cùng phim' };

// → kết quả BE hoặc null (thiếu dữ liệu / lỗi mạng — im lặng, người lập vẫn nhập tay được).
export async function goiYMotDong({ chuyenId, ngay, sl, dotVaiIds, dinhMuc = null, them = [], khac = [] }) {
  if (!chuyenId || !ngay || !(Number(sl) > 0)) return null;
  try {
    const r = await goiYGioRelease1({ chuyenId, ngay, soLuong: Number(sl), dotVaiIds, dinhMuc: Number(dinhMuc) > 0 ? Number(dinhMuc) : null, them, khac });
    return r.data || null;
  } catch { return null; }
}

const thoiLuong = (p) => (p >= 60 ? `${Math.floor(p / 60)} giờ${p % 60 ? ` ${p % 60}'` : ''}` : `${p}'`);
// Câu ngắn dưới ô giờ.
export function moTaGoiY(g) {
  if (!g) return '';
  if (g.ly_do) return g.ly_do;
  return `Tự xếp ${g.may}: ${fmtNum(g.dinh_muc)} SP/giờ (${NGUON_DM[g.nguon_dinh_muc] || 'định mức'}) · in ${thoiLuong(g.phut)} · ô trống sớm nhất`
    + `${g.cho_tho ? ` — lùi vì ${g.cho_tho.luc} đã đủ ${g.cho_tho.so_chuyen} máy chạy cùng lúc (${g.cho_tho.may.join(', ')})` : ''}`
    + `${g.qua_ngay ? ' · ⚠ dài hơn 1 ngày' : ''}`;
}
