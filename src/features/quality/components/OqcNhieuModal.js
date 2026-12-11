import { memo, useEffect, useMemo, useRef, useState } from 'react';
import Modal from '../../../components/common/Modal';
import Button from '../../../components/common/Button';
import Badge from '../../../components/common/Badge';
import SearchableSelect from '../../../components/common/SearchableSelect';
import ChonNhieu from '../../../components/common/ChonNhieu';
import { recordOqc } from '../../../services/qualityService';
import { fmtNum } from '../../../utils/format';
import { tenNguoi, timNguoi, nhoTen } from '../../../hooks/useDsNguoi';

// ─── LUẬT FORM OQC — nguồn duy nhất cho form lẻ (OqcPage) và modal nhiều tem bên dưới ───────────────────────────────
// NGƯỜI KIỂM bắt buộc, điền sẵn tên vừa nhập trên máy này (quét liên tục khỏi gõ lại).
export const KHOA_NGUOI_KIEM_OQC = 'oqc.nguoiKiem';
// `loaiLoiChoGiaoIds` (02/12/2026, người dùng: "lỗi cho giao, 1 tem cho chọn nhiều lỗi") = MẢNG id Danh mục lỗi.
// 03/12/2026: `guiKhKiemTra` (Không đạt — gửi khách hàng kiểm tra: owner + lý do không bắt buộc) · `ghiNhanTraVe` + `loaiLoiTraVeIds`
//   + `soLanTraVe` + `lyDoTraVe` (ghi lại lần OQC trả về đã xử lý ngoài xưởng — lỗi bắt buộc khi tích).
// 10/12/2026: `slTungLoi` = { [id lỗi]: chuỗi SL } — SL TỪNG LỖI cho giao (thay ô "SL lỗi cho giao" chung 09/12).
// 10/12/2026: `ghiChuLoiChoGiao` (ghi chú lỗi cho giao ⇒ cột "Ghi chú" Excel QCO) · `slTungLoiTraVe` = { [id lỗi]: chuỗi SL } —
//   SL TỪNG LỖI của lần ghi nhận trả về (thay ô "SL lỗi" chung; SL kiểm vẫn 1 ô).
export const FORM_MOI = () => ({
  soLuongKiem: '', soLuongDat: '', ketQua: 'DAT', ownerChoGiaoId: '', loaiLoiChoGiaoIds: [], slTungLoi: {}, lyDoChoGiao: '',
  ghiChuLoiChoGiao: '',
  nguoiKiem: nhoTen.lay(KHOA_NGUOI_KIEM_OQC),
  guiKhKiemTra: false, ghiNhanTraVe: false, loaiLoiTraVeIds: [], slTungLoiTraVe: {}, soLanTraVe: '1', lyDoTraVe: '', slLoiTraVe: '', slKiemTraVe: '',
});
// SL lỗi / SL kiểm của lần ghi nhận trả về: không bắt buộc, số nguyên ≥ 0, SL lỗi ≤ SL kiểm (gương BE `docGhiNhanTraVe`
//   422 SL_TRA_VE_SAI / SL_LOI_VUOT_KIEM). Trả câu lỗi hoặc null.
const soNguyenTrong = (v) => String(v ?? '').trim() === '' || /^\d+$/.test(String(v).trim());
export const loiSlTraVe = (slLoi, slKiem) => {
  if (!soNguyenTrong(slLoi) || !soNguyenTrong(slKiem)) return 'SL lỗi / SL kiểm phải là số nguyên ≥ 0';
  const l = String(slLoi ?? '').trim(); const k = String(slKiem ?? '').trim();
  if (l !== '' && k !== '' && Number(l) > Number(k)) return 'SL lỗi không được lớn hơn SL kiểm';
  return null;
};
const soHoacNull = (v) => (String(v ?? '').trim() === '' ? null : Number(v));
// ─── SL TỪNG LỖI CHO GIAO (10/12/2026, người dùng: "có nhiều lỗi thì mỗi 1 lỗi là nhập số lượng lỗi" — Excel QCO tách mỗi lỗi
//   1 dòng Mục 2). Mỗi lỗi đã chọn có 1 ô SL; Không đạt + ≥ 2 lỗi ⇒ BẮT BUỘC đủ (gương BE 422 `THIEU_SL_TUNG_LOI`); 1 lỗi hoặc
//   gửi KH kiểm tra ⇒ không bắt buộc. SL lỗi cho giao = TỔNG các ô (≤ lô chờ OQC, BE 422 `SL_LOI_CHO_GIAO_VUOT`).
const slCuaLoi = (f, id) => String((f.slTungLoi || {})[id] ?? '').trim();
export const tongSlTungLoi = (f) => {
  const vs = (f.loaiLoiChoGiaoIds || []).map((id) => slCuaLoi(f, id)).filter((v) => v !== '');
  return vs.length ? vs.reduce((s, v) => s + Number(v), 0) : null;
};
export const loiSlTungLoi = (f) => {
  if (f.ketQua !== 'KHONG_DAT') return null;
  const ids = f.loaiLoiChoGiaoIds || [];
  if (ids.some((id) => !soNguyenTrong(slCuaLoi(f, id)))) return 'SL lỗi cho giao phải là số nguyên ≥ 0';
  if (!f.guiKhKiemTra && ids.length >= 2 && ids.some((id) => slCuaLoi(f, id) === '')) return 'Nhiều lỗi: nhập số lượng từng lỗi';
  return null;
};
// ─── SL TỪNG LỖI CỦA LẦN GHI NHẬN TRẢ VỀ (10/12/2026, người dùng: "với lỗi ghi nhận trả về, tách số lượng theo từng mã lỗi") —
//   không bắt buộc; SL lỗi = TỔNG các ô (≤ SL kiểm). Gương BE `docGhiNhanTraVe` (`slLoiTraVeTheoLoi`).
const slCuaLoiTraVe = (f, id) => String((f.slTungLoiTraVe || {})[id] ?? '').trim();
export const tongSlTungLoiTraVe = (f) => {
  const vs = (f.loaiLoiTraVeIds || []).map((id) => slCuaLoiTraVe(f, id)).filter((v) => v !== '');
  return vs.length ? vs.reduce((s, v) => s + Number(v), 0) : null;
};
export const loiGhiNhanSl = (f) => {
  if ((f.loaiLoiTraVeIds || []).some((id) => !soNguyenTrong(slCuaLoiTraVe(f, id)))) return 'SL lỗi phải là số nguyên ≥ 0';
  return loiSlTraVe(tongSlTungLoiTraVe(f) ?? '', f.slKiemTraVe);
};
// 1 NÚT "Xác nhận": không đạt BẮT BUỘC owner + ÍT NHẤT 1 LỖI CHO GIAO (Danh mục lỗi, chọn nhiều) + lý do (BE 422 NO_OWNER /
//   NO_LOI_CHO_GIAO / NO_LY_DO); không cho giao thì "Trả về KCS / Sửa". Gửi khách hàng kiểm tra ⇒ chỉ cần lỗi. Trả lý do nút đang
//   khóa (null = bấm được).
// ⚠ Gửi khách hàng kiểm tra (03/12/2026, người dùng: "check là phải cho xác nhận, coi như check cái đó là đạt luôn") ⇒ bỏ qua mọi
//   điều kiện Không đạt; BE ghi lượt ĐẠT.
export const lyDoKhoa = (f) => {
  if (!String(f.nguoiKiem || '').trim()) return 'Nhập người kiểm';
  const khongDat = f.ketQua === 'KHONG_DAT' && !f.guiKhKiemTra;
  if (khongDat && !f.ownerChoGiaoId) return 'Không đạt: chọn owner cho giao';
  if (khongDat && !(f.loaiLoiChoGiaoIds || []).length) return 'Không đạt: chọn lỗi cho giao';
  if (loiSlTungLoi(f)) return loiSlTungLoi(f);
  if (khongDat && !String(f.lyDoChoGiao || '').trim()) return 'Không đạt: nhập lý do cho giao';
  if (f.ghiNhanTraVe && !(f.loaiLoiTraVeIds || []).length) return 'Ghi nhận trả về: chọn lỗi OQC trả về';
  if (f.ghiNhanTraVe && !(Number(f.soLanTraVe) >= 1 && Number(f.soLanTraVe) <= 10)) return 'Ghi nhận trả về: số lần 1–10';
  if (f.ghiNhanTraVe && loiGhiNhanSl(f)) return `Ghi nhận trả về: ${loiGhiNhanSl(f)}`;
  return null;
};
// Body gửi BE: đạt thì bỏ owner / lỗi / lý do (các ô luôn hiện, lỡ chọn rồi đổi sang Đạt) và SL đạt = SL bốc mẫu ("Đạt" = đạt
//   HẾT mẫu, BE 422 `DAT_THIEU` nếu đạt < mẫu).
// `loaiLoiChoGiaoId` = lỗi ĐẦU gửi kèm cho BE bản trước (chỉ đọc 1 lỗi) — BE mới gộp + bỏ trùng với `loaiLoiChoGiaoIds`.
export const bodyOqc = (f, idNguoi) => ({
  ...f,
  loaiLoiChoGiaoId: (f.loaiLoiChoGiaoIds || [])[0] || '',
  nguoiKiem: String(f.nguoiKiem || '').trim(),
  nguoiKiemId: idNguoi(f.nguoiKiem),
  // SL TỪNG LỖI (10/12/2026) — chỉ gửi khi đang ở Không đạt, chỉ lỗi đã nhập SL; `slLoiChoGiao` = tổng (BE tự cộng lại).
  slTungLoi: undefined,
  slLoiTheoLoi: f.ketQua === 'KHONG_DAT'
    ? (f.loaiLoiChoGiaoIds || []).filter((id) => slCuaLoi(f, id) !== '').map((id) => ({ id, sl: Number(slCuaLoi(f, id)) }))
    : [],
  slLoiChoGiao: f.ketQua === 'KHONG_DAT' ? tongSlTungLoi(f) : null,
  ghiChuLoiChoGiao: f.ketQua === 'KHONG_DAT' ? String(f.ghiChuLoiChoGiao || '').trim() : '',
  ...(f.ketQua === 'DAT' && !f.guiKhKiemTra ? { ownerChoGiaoId: '', loaiLoiChoGiaoIds: [], lyDoChoGiao: '', soLuongDat: f.soLuongKiem } : {}),
  // Gửi KH kiểm tra = ĐẠT: giữ SL đạt nhập (mẫu lỗi vẫn ghi), trống ⇒ = mẫu; bỏ owner + lý do; lỗi chọn thì vẫn gửi.
  //   (Khung lỗi chỉ hiện khi chọn Không đạt ⇒ đang chọn Đạt thì bỏ lỗi còn sót từ lúc chọn Không đạt.)
  ...(f.guiKhKiemTra ? {
    ketQua: 'DAT', ownerChoGiaoId: '', lyDoChoGiao: '', soLuongDat: f.soLuongDat === '' ? f.soLuongKiem : f.soLuongDat,
    ...(f.ketQua === 'DAT' ? { loaiLoiChoGiaoIds: [] } : {}),
  } : {}),
  guiKhKiemTra: !!f.guiKhKiemTra,
  slTungLoiTraVe: undefined,
  ...(f.ghiNhanTraVe ? bodyGhiNhanTraVe(f)
    : { ghiNhanTraVe: false, loaiLoiTraVeIds: [], lyDoTraVe: '', slLoiTraVe: null, slKiemTraVe: null, slLoiTraVeTheoLoi: [] }),
});
// Phần "ghi nhận trả về" của body (form OQC + hộp "+ Ghi nhận" ở Đã hoàn thành): SL TỪNG LỖI (chỉ ô đã nhập) + SL lỗi = tổng.
export const bodyGhiNhanTraVe = (f) => ({
  loaiLoiTraVeIds: f.loaiLoiTraVeIds || [],
  soLanTraVe: Number(f.soLanTraVe) || 1,
  lyDoTraVe: f.lyDoTraVe || '',
  slLoiTraVeTheoLoi: (f.loaiLoiTraVeIds || []).filter((id) => slCuaLoiTraVe(f, id) !== '')
    .map((id) => ({ id, sl: Number(slCuaLoiTraVe(f, id)) })),
  slLoiTraVe: tongSlTungLoiTraVe(f),
  slKiemTraVe: soHoacNull(f.slKiemTraVe),
});
// Ô chọn lỗi (Danh mục lỗi đang dùng — `GET /quality/oqc/loai-loi`): nhãn "MÃ — Tên lỗi", tìm theo mã · tên · nhóm.
export const nhanLoi = (l) => (l ? `${l.ma_loi} — ${l.ten_loi}` : '');
export const timLoi = (l) => `${l.ma_loi || ''} ${l.ten_loi || ''} ${l.nhom_loi || ''}`;
const idLoi = (l) => l.id;
// Nhãn các lỗi đã chọn (dòng đã khóa sau xác nhận).
export const nhanDsLoi = (dsLoi, ids) => (ids || [])
  .map((id) => nhanLoi((dsLoi || []).find((l) => String(l.id) === String(id)))).filter(Boolean).join(' · ');
const O_SL_LOI = 'h-8 w-20 shrink-0 rounded-input border border-line bg-surface px-2 text-right text-sm tabular-nums focus:border-primary focus:outline-none';
// Ô SL cho TỪNG lỗi đã chọn (10/12/2026) — form lẻ (OqcPage) + modal nhiều tem. `onDoi(fn)` = sửa form; modal truyền `i` + `h`
//   (ô đầu mang `data-oqc-o` `${i}-slloi`, ô sau `${i}-slloi1`…; Enter ⇒ ô lỗi kế, ô cuối ⇒ Lý do).
// `traVe` (10/12/2026) ⇒ ô SL từng lỗi của GHI NHẬN TRẢ VỀ (`loaiLoiTraVeIds` / `slTungLoiTraVe`, không bắt buộc, không Enter-chain).
export function OSlTungLoi({ f, dsLoi, onDoi, i, h: hRef, traVe = false }) {
  const kIds = traVe ? 'loaiLoiTraVeIds' : 'loaiLoiChoGiaoIds';
  const kSl = traVe ? 'slTungLoiTraVe' : 'slTungLoi';
  const ids = f[kIds] || [];
  if (!ids.length) return null;
  const batBuoc = !traVe && ids.length >= 2 && !f.guiKhKiemTra;
  const tong = traVe ? tongSlTungLoiTraVe(f) : tongSlTungLoi(f);
  const h = traVe ? null : hRef;
  const phim = (e, j) => {
    if (!h) return;
    if (j < ids.length - 1 && e.key === 'Enter' && !e.nativeEvent?.isComposing) {
      e.preventDefault(); h.current.datConTro(`${i}-slloi${j + 1}`);
    } else if (j === ids.length - 1) h.current.phim(e, i, 'slloi');
  };
  return (
    <div className="space-y-1 rounded-control border border-line/70 bg-surface-muted/60 p-1.5">
      <div className="text-[11px] text-ink-soft">SL từng lỗi{batBuoc ? <span className="text-danger"> * (nhiều lỗi — bắt buộc)</span> : ' (tùy chọn)'}</div>
      {ids.map((id, j) => {
        const l = (dsLoi || []).find((x) => String(x.id) === String(id));
        return (
          <div key={id} className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-xs" title={nhanLoi(l)}>
              <b className="text-danger">{l ? l.ma_loi : '?'}</b> <span className="text-ink-soft">{l?.ten_loi || ''}</span>
            </span>
            <input type="number" min="0" inputMode="numeric" value={(f[kSl] || {})[id] ?? ''} placeholder="SL"
              data-oqc-o={h ? `${i}-slloi${j ? j : ''}` : undefined} onKeyDown={(e) => phim(e, j)}
              onChange={(e) => { const v = e.target.value; onDoi((x) => ({ ...x, [kSl]: { ...(x[kSl] || {}), [id]: v } })); }}
              className={O_SL_LOI} />
          </div>
        );
      })}
      {ids.length >= 2 && <div className="text-right text-[11px] text-ink-soft">Tổng <b className="text-ink">{fmtNum(tong ?? 0)}</b></div>}
    </div>
  );
}
// Nhãn lỗi + SL từng lỗi (dòng đã khóa sau xác nhận): "DL1 — Mặt in bị lỗ ×12 · DS4 — … ×10".
const nhanDsLoiSl = (dsLoi, f) => (f.loaiLoiChoGiaoIds || []).map((id) => {
  const n = nhanLoi((dsLoi || []).find((l) => String(l.id) === String(id)));
  const sl = slCuaLoi(f, id);
  return n ? `${n}${sl !== '' ? ` ×${fmtNum(sl)}` : ''}` : '';
}).filter(Boolean).join(' · ');
// LUẬT BỐC MẪU: "Đạt" = ĐẠT HẾT mẫu. Nhập SL đạt NHỎ HƠN mẫu ⇒ TỰ nhảy "Không đạt"; nhập lại bằng mẫu ⇒ về "Đạt".
export const apBocMau = (f, v) => ({ ...f, soLuongKiem: v, soLuongDat: f.ketQua === 'DAT' ? v : f.soLuongDat });
export const apSlDat = (f, v) => {
  const mau = f.soLuongKiem;
  let { ketQua } = f;
  if (v !== '' && mau !== '') ketQua = Number(v) < Number(mau) ? 'KHONG_DAT' : 'DAT';
  return { ...f, soLuongDat: v, ketQua };
};
export const apDat = (f) => ({ ...f, ketQua: 'DAT', soLuongDat: f.soLuongKiem });

// Kiểm 1 dòng (gương BE `recordOqc`). `trong` = chưa nhập SL bốc mẫu ⇒ dòng KHÔNG xác nhận lượt này (vẫn giữ tích ở trang).
export function danhGiaOqc(r, f) {
  if (String(f.soLuongKiem ?? '').trim() === '') return { trong: true, chu: 'Chưa nhập mẫu — không xác nhận lượt này' };
  const mau = Number(f.soLuongKiem);
  const lo = Number(r.con_src ?? r.con_oqc) || 0;
  if (!(mau > 0) || !Number.isInteger(mau)) return { ok: false, chu: 'SL bốc mẫu phải là số nguyên > 0' };
  if (lo && mau > lo) return { ok: false, chu: `Mẫu vượt lô chờ OQC (${fmtNum(lo)})` };
  if (f.soLuongDat !== '' && Number(f.soLuongDat) > mau) return { ok: false, chu: 'SL đạt vượt SL bốc mẫu' };
  if (f.ketQua === 'KHONG_DAT' && f.soLuongDat === '') return { ok: false, chu: 'Không đạt: nhập SL đạt trong mẫu' };
  if (f.ketQua === 'KHONG_DAT' && lo && tongSlTungLoi(f) > lo) return { ok: false, chu: `Tổng SL lỗi cho giao vượt lô chờ OQC (${fmtNum(lo)})` };
  const khoa = lyDoKhoa(f);
  if (khoa) return { ok: false, chu: khoa };
  return f.ketQua === 'DAT'
    ? { ok: true, chu: `Đạt → cả lô ${fmtNum(lo)} qua giao` }
    : { ok: true, khongDat: true, chu: `Không đạt (${fmtNum(mau - Number(f.soLuongDat))} lỗi) → cho giao ngoại lệ ${fmtNum(lo)}` };
}

export const loaiTem = (r) => (r.la_gia_cong ? 'gia công' : r.la_sua ? 'đã sửa' : r.la_tem_giao_truoc ? 'giao trước' : 'từ KCS');
const KQ_CHU = { OQC_DAT: 'Đạt — cả lô qua giao', CHO_GIAO_NGOAI_LE: 'Không đạt — cho giao ngoại lệ' };
const O_INPUT = 'h-9 w-full rounded-input border border-line bg-surface px-2 text-right text-sm tabular-nums focus:border-primary focus:outline-none disabled:opacity-50';
const TOI_DA_DONG = 100;

// 1 DÒNG của modal — bọc `memo` (01/12/2026, người dùng: "modal xác nhận nhiều tem bị lag"): gõ ở 1 dòng chỉ vẽ lại dòng đó
//   (bản đầu vẽ lại MỌI dòng + 1–3 ô chọn Combobox mỗi dòng ở từng phím, và cả mỗi giây theo đồng hồ của trang). Hàm đi qua REF
//   ổn định `h` (`doiForm` · `boDong` · `phim` · `sangSau`); `f` / `kq` là object của riêng dòng — đổi dòng khác không đổi tham chiếu.
// Ô đặt được con trỏ mang `data-oqc-o` = `${i}-0` (mẫu) · `${i}-1` (đạt) · `${i}-owner` · `${i}-loi` · `${i}-slloi` · `${i}-lydo` · `${i}-nk`.
const DongOqc = memo(function DongOqc({ r, i, f, kq, khoa, coBo, dangLuu, dsTen, users, dsLoi, h }) {
  const k = r._key;
  const dg = danhGiaOqc(r, f);
  const khongDat = f.ketQua === 'KHONG_DAT';
  return (
    <tr className={`border-t border-line/70 align-middle ${kq && !kq.ok ? 'bg-danger/5' : ''} ${kq?.ok ? 'bg-success/5' : ''}`}>
      <td className="px-2 py-1.5 text-right tabular-nums text-ink-soft">{i + 1}</td>
      <td className="px-2 py-1.5">
        <Badge tone={r.la_gia_cong ? 'success' : r.la_sua ? 'warning' : 'info'}>{r.ma_tem_display || r.ma_tem}</Badge>
        <div className="mt-0.5 text-[11px] text-ink-soft">{loaiTem(r)}</div>
      </td>
      <td className="px-2 py-1.5 leading-tight">
        <div className="text-ink">{[r.ma_don_hang, r.ma_hang].filter(Boolean).join(' · ') || '—'}</div>
        <div className="text-xs text-ink-soft">{r.ma_phan || r.phan_list || ''}</div>
      </td>
      <td className="px-2 py-1.5 leading-tight">
        <div className="text-ink">{r.mau_vai || '—'}</div>
        <div className="text-xs text-ink-soft">{[r.kich_vai, r.kich_phim].filter(Boolean).join(' · ')}</div>
      </td>
      <td className="px-2 py-1.5 text-right font-semibold tabular-nums text-primary">{fmtNum(r.con_src ?? r.con_oqc)}</td>
      <td className="px-1 py-1">
        <input type="number" min="1" inputMode="numeric" value={f.soLuongKiem} disabled={khoa} data-oqc-o={`${i}-0`}
          onKeyDown={(e) => h.current.phim(e, i, '0')}
          onChange={(e) => { const v = e.target.value; h.current.doiForm(k, (x) => apBocMau(x, v)); }} className={O_INPUT} />
      </td>
      <td className="px-1 py-1">
        <input type="number" min="0" inputMode="numeric" value={f.soLuongDat} disabled={khoa} data-oqc-o={`${i}-1`}
          onKeyDown={(e) => h.current.phim(e, i, '1')}
          onChange={(e) => { const v = e.target.value; h.current.doiForm(k, (x) => apSlDat(x, v)); }} className={O_INPUT} />
      </td>
      <td className="px-1 py-1">
        <div className="flex gap-1">
          <button type="button" disabled={khoa} onClick={() => h.current.doiForm(k, apDat)}
            className={`rounded-control border px-2 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
              !khongDat ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : 'border-line text-ink-soft'}`}>Đạt</button>
          <button type="button" disabled={khoa} onClick={() => h.current.doiForm(k, (x) => ({ ...x, ketQua: 'KHONG_DAT' }))}
            className={`whitespace-nowrap rounded-control border px-2 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
              khongDat ? 'border-rose-300 bg-rose-50 text-rose-700' : 'border-line text-ink-soft'}`}>Không đạt</button>
        </div>
      </td>
      <td className="px-1 py-1">
        {khoa ? <span className="px-1 text-xs text-ink">{f.nguoiKiem || '—'}</span> : (
          <div data-oqc-o={`${i}-nk`}>
            <SearchableSelect chapNhanTuDo options={dsTen || []} value={f.nguoiKiem || ''}
              getValue={tenNguoi} getLabel={tenNguoi} getSearch={timNguoi}
              onChange={(v) => { h.current.doiForm(k, (x) => ({ ...x, nguoiKiem: v })); if (v) h.current.sangSau(i, 'nk'); }}
              placeholder="Chọn / gõ tên…" />
          </div>
        )}
      </td>
      <td className="px-1 py-1">
        {!khongDat ? <span className="px-1 text-xs text-ink-soft">Chỉ khi Không đạt</span>
          : khoa ? (
            <div className="px-1 text-xs leading-snug text-ink">
              <div>{(users || []).find((u) => u.id === f.ownerChoGiaoId)?.ho_ten || '—'}</div>
              <div className="text-danger">{nhanDsLoiSl(dsLoi, f) || '—'}</div>
              <div className="text-ink-soft">{f.lyDoChoGiao || '—'}</div>
              {f.ghiChuLoiChoGiao && <div className="text-ink-soft italic">Ghi chú: {f.ghiChuLoiChoGiao}</div>}
            </div>
          ) : (
            <div className="space-y-1">
              <div data-oqc-o={`${i}-owner`}>
                <SearchableSelect value={f.ownerChoGiaoId}
                  onChange={(v) => { h.current.doiForm(k, (x) => ({ ...x, ownerChoGiaoId: v })); if (v) h.current.sangSau(i, 'owner'); }}
                  options={users || []} getValue={(u) => u.id} getLabel={(u) => u.ho_ten || u.ten_dang_nhap || ''}
                  getSearch={(u) => `${u.ho_ten || ''} ${u.ten_dang_nhap || ''}`} placeholder="Chọn owner…" />
              </div>
              {/* Chọn NHIỀU lỗi (02/12/2026): chọn xong ô trống lại để chọn tiếp; Enter ở ô trống / Tab ⇒ sang ô Lý do. */}
              <div data-oqc-o={`${i}-loi`}>
                <ChonNhieu gon value={f.loaiLoiChoGiaoIds || []}
                  onChange={(v) => h.current.doiForm(k, (x) => ({ ...x, loaiLoiChoGiaoIds: v }))}
                  onEnterTrong={() => h.current.sangSau(i, 'loi')}
                  options={dsLoi || []} getValue={idLoi} getLabel={nhanLoi} getSearch={timLoi}
                  placeholder="Chọn lỗi (nhiều)…" />
              </div>
              {/* SL TỪNG LỖI (10/12/2026) — mỗi lỗi đã chọn 1 ô; nhiều lỗi ⇒ bắt buộc. */}
              <OSlTungLoi f={f} dsLoi={dsLoi} i={i} h={h} onDoi={(fn) => h.current.doiForm(k, fn)} />
              <input type="text" value={f.lyDoChoGiao} placeholder="Vì sao cho giao…" data-oqc-o={`${i}-lydo`}
                onKeyDown={(e) => h.current.phim(e, i, 'lydo')}
                onChange={(e) => { const v = e.target.value; h.current.doiForm(k, (x) => ({ ...x, lyDoChoGiao: v })); }}
                className="h-9 w-full rounded-input border border-line bg-surface px-2 text-sm focus:border-primary focus:outline-none" />
              {/* Ghi chú lỗi cho giao (10/12/2026, tùy chọn ⇒ cột "Ghi chú" Excel QCO) — ngoài chuỗi Enter, Tab tới được. */}
              <input type="text" value={f.ghiChuLoiChoGiao || ''} placeholder="Ghi chú lỗi cho giao (tùy chọn)…" maxLength={500}
                onChange={(e) => { const v = e.target.value; h.current.doiForm(k, (x) => ({ ...x, ghiChuLoiChoGiao: v })); }}
                className="h-8 w-full rounded-input border border-line bg-surface px-2 text-xs focus:border-primary focus:outline-none" />
            </div>
          )}
      </td>
      <td className="px-2 py-1.5 text-xs">
        {kq ? <span className={kq.ok ? 'text-success' : 'text-danger'}>{kq.ok ? '✓ ' : '✗ '}{kq.chu}</span>
          : <span className={dg.trong ? 'text-ink-soft' : dg.ok ? (dg.khongDat ? 'text-amber-700 dark:text-amber-400' : 'text-success') : 'text-danger'}>{dg.chu}</span>}
      </td>
      <td className="px-1 py-1 text-right">
        {coBo && (
          <button type="button" disabled={dangLuu} onClick={() => h.current.boDong(k)} title="Bỏ dòng này"
            className="rounded p-1 text-ink-soft hover:bg-danger/10 hover:text-danger disabled:opacity-40">✕</button>
        )}
      </td>
    </tr>
  );
});

// ─── XÁC NHẬN OQC NHIỀU TEM (01/12/2026, người dùng: "cho xác nhận nhanh nhiều tem thì hiện 1 modal rộng gần toàn màn hình
//   rồi cho nhập thông tin từng tem giống kiểu của tích KCS hay in nhiều tem") ───────────────────────────────────────────
// Mỗi dòng = 1 dòng OQC (tem × nguồn): SL bốc mẫu · SL đạt · Kết quả · Người kiểm · Owner + Lỗi + Lý do cho giao (Không đạt).
//   Mỗi dòng đi ĐÚNG `recordOqc` (POST /quality/oqc/:temId — đủ guard khóa tem + ERP QO6), TUẦN TỰ, dòng lỗi không chặn dòng sau.
//   Dòng để trống SL bốc mẫu = chưa xác nhận lượt này ⇒ xác nhận được TỪNG PHẦN. Dòng xong hiện ✓ + khóa; hết dòng ⇒ trang đóng.
// 2 CHẾ ĐỘ, CÙNG 1 BẢNG (01/12/2026, người dùng: "modal Tích OQC các cột với layout bảng phải giống y hệt modal Xác nhận OQC"):
//   · Không `traMa` — XÁC NHẬN NHANH: `rows` = ẢNH CHỤP các dòng đã tích ở trang lúc mở; ✕ = `onBo` (trang bỏ tích).
//   · Có `traMa(code)` ⇒ { row } | { loi } — TÍCH OQC: mở bảng trống + DÒNG QUÉT ở cuối (đủ 12 số tự tra, mã khác Enter / ngừng gõ
//     0,5 s); tra được ⇒ thêm dòng, con trỏ vào Bốc mẫu; quét trùng ⇒ báo + nhảy về dòng đã có; ✕ = bỏ dòng khỏi bảng.
//     Người kiểm dòng mới = dòng trên (chưa có ⇒ tên nhớ trên máy).
//   Phím: Mẫu Enter → Đạt Enter → (Không đạt: Owner → Lỗi → Lý do Enter) → (thiếu người kiểm: Người kiểm) → Mẫu dòng dưới / ô quét.
//   ↓ ↑ ở ô số = đổi dòng cùng cột (dòng cuối ↓ ⇒ ô quét).
export default function OqcNhieuModal({
  open, rows, onClose, onXong, onBo, truocXacNhan, show, users, dsTen, idTheoTen, dsLoi, traMa, tieuDe = 'Xác nhận OQC',
}) {
  const cheDoQuet = typeof traMa === 'function';
  const [ds, setDs] = useState([]);
  const [forms, setForms] = useState({});
  const [ketQua, setKetQua] = useState({}); // _key → { ok, chu }
  const [dangLuu, setDangLuu] = useState(false);
  const [tienDo, setTienDo] = useState('');
  const [ma, setMa] = useState('');
  const [quetTT, setQuetTT] = useState({ tt: 'TRONG', chu: '' });
  const [muonFocus, setMuonFocus] = useState(null); // { sel, chon, n }

  const dsRef = useRef(ds); dsRef.current = ds;
  const formsRef = useRef(forms); formsRef.current = forms;
  const maRef = useRef(ma); maRef.current = ma;
  const henTra = useRef(null);
  const dangTra = useRef(null);
  const lucGoMa = useRef(0);
  const datConTro = (sel, chon = true) => setMuonFocus((m) => ({ sel, chon, n: (m?.n || 0) + 1 }));

  // Mở modal ⇒ dựng bảng: xác nhận nhanh = các dòng đã tích (giữ số đã gõ của dòng còn ở lại); tích OQC = bảng trống + ô quét.
  useEffect(() => {
    if (!open) return undefined;
    setDs(rows || []);
    setForms((cu) => Object.fromEntries((rows || []).map((r) => [r._key, cu[r._key] || FORM_MOI()])));
    setKetQua((cu) => Object.fromEntries(Object.entries(cu).filter(([k]) => (rows || []).some((r) => r._key === k))));
    if (cheDoQuet) { setMa(''); setQuetTT({ tt: 'TRONG', chu: '' }); }
    // Con trỏ lúc mở: tích OQC ⇒ ô quét · xác nhận nhanh ⇒ Bốc mẫu dòng 1 (Headless UI tự đặt focus lúc mở ⇒ đợi vài nhịp).
    const dich = cheDoQuet ? 'quet' : ((rows || []).length ? '0-0' : null);
    if (!dich) return undefined;
    const hen = [80, 250].map((ms) => setTimeout(() => datConTro(dich), ms));
    return () => hen.forEach(clearTimeout);
  }, [open, rows, cheDoQuet]);
  useEffect(() => () => clearTimeout(henTra.current), []);

  // Đặt con trỏ SAU lần vẽ kế (dòng mới vừa thêm chưa có trong DOM lúc gọi). Ô chọn vừa đóng danh sách thì Headless UI còn khóa
  //   (`inert`) các ô khác vài nhịp ⇒ THỬ LẠI tới ~0,3 s.
  useEffect(() => {
    if (!muonFocus) return undefined;
    let lan = 0; let hen = null;
    const dat = () => {
      const el = document.querySelector(`[data-oqc-o="${muonFocus.sel}"]`);
      const o = el && (el.tagName === 'INPUT' ? el : el.querySelector('input'));
      if (o) o.focus();
      if ((!o || document.activeElement !== o) && lan < 20) { lan += 1; hen = setTimeout(dat, 16); return; }
      if (o && muonFocus.chon && o.select) o.select();
    };
    dat();
    return () => clearTimeout(hen);
  }, [muonFocus]);

  const idNguoi = (ten) => idTheoTen?.get(String(ten || '').trim()) || null;
  const daXong = (k) => !!ketQua[k]?.ok;
  // Sửa dòng ⇒ bỏ câu lỗi lần lưu trước của dòng đó (hiện lại kiểm tra trực tiếp).
  const doiForm = (k, fn) => {
    setForms((f) => ({ ...f, [k]: fn(f[k] || FORM_MOI()) }));
    setKetQua((kq) => (kq[k] && !kq[k].ok ? Object.fromEntries(Object.entries(kq).filter(([x]) => x !== k)) : kq));
  };
  const boDong = (k) => {
    if (!cheDoQuet) { onBo?.(k); return; }
    setDs((cu) => cu.filter((r) => r._key !== k));
    setForms((f) => Object.fromEntries(Object.entries(f).filter(([x]) => x !== k)));
    setKetQua((kq) => Object.fromEntries(Object.entries(kq).filter(([x]) => x !== k)));
  };

  // ─── ĐI Ô ───
  // Ô kế của dòng i: dòng dưới (Bốc mẫu) · hết dòng ⇒ ô quét (tích OQC).
  const dongKe = (i) => {
    if (i + 1 < dsRef.current.length) datConTro(`${i + 1}-0`);
    else if (cheDoQuet) datConTro('quet');
  };
  // Sau ô `tu` của dòng i: Đạt ⇒ (Không đạt: Owner) ⇒ Lỗi ⇒ SL lỗi ⇒ Lý do ⇒ (thiếu người kiểm: Người kiểm) ⇒ dòng kế.
  const sangSau = (i, tu) => {
    const r = dsRef.current[i];
    if (!r) return;
    const f = formsRef.current[r._key] || FORM_MOI();
    const khongDat = f.ketQua === 'KHONG_DAT';
    // Ô SL từng lỗi chỉ có khi đã chọn lỗi.
    const coLoi = (f.loaiLoiChoGiaoIds || []).length > 0;
    const thuTu = ['1', ...(khongDat ? ['owner', 'loi', ...(coLoi ? ['slloi'] : []), 'lydo'] : []), 'nk'];
    const j = thuTu.indexOf(tu);
    for (let x = j + 1; x < thuTu.length; x += 1) {
      const o = thuTu[x];
      if (o === 'nk' && String(f.nguoiKiem || '').trim()) continue; // đã có người kiểm (kế thừa) ⇒ bỏ qua
      setTimeout(() => datConTro(`${i}-${o}`), o === 'lydo' || o === 'nk' ? 60 : 0);
      return;
    }
    setTimeout(() => dongKe(i), tu === 'nk' ? 60 : 0);
  };
  const phim = (e, i, o) => {
    if (e.nativeEvent?.isComposing) return;
    // Enter / mũi tên của đầu đọc tới sát sau mã quét mà con trỏ đã sang ô nhập ⇒ bỏ (không thì nhảy mất ô Bốc mẫu).
    if (Date.now() - lucGoMa.current < 250 && ['Enter', 'ArrowDown', 'ArrowUp'].includes(e.key)) { e.preventDefault(); return; }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (o === '0') datConTro(`${i}-1`); else sangSau(i, o === 'lydo' || o === 'slloi' ? o : '1');
    } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && o !== 'lydo') {
      e.preventDefault();
      const j = e.key === 'ArrowDown' ? i + 1 : i - 1;
      if (j >= 0 && j < dsRef.current.length) datConTro(`${j}-${o}`);
      else if (j >= dsRef.current.length && cheDoQuet) datConTro('quet');
    }
  };

  // ─── QUÉT (tích OQC) ───
  const tra = async (giaTri) => {
    clearTimeout(henTra.current);
    const code = String(giaTri ?? maRef.current ?? '').trim();
    if (!code || dangTra.current === code) return;
    dangTra.current = code;
    setQuetTT({ tt: 'TRA', chu: 'Đang tra…' });
    let kq;
    try { kq = await traMa(code); } catch (e) { kq = { loi: e.message || 'Không tra được mã' }; }
    dangTra.current = null;
    if (String(maRef.current || '').trim() !== code) return; // người dùng đã gõ mã khác trong lúc chờ
    if (!kq?.row) { setQuetTT({ tt: 'LOI', chu: kq?.loi || 'Không tìm thấy tem' }); datConTro('quet'); return; }
    const cu = dsRef.current;
    const trung = cu.findIndex((r) => r._key === kq.row._key);
    if (trung >= 0) {
      setMa(''); setQuetTT({ tt: 'LOI', chu: `Tem ${kq.row.ma_tem_display || kq.row.ma_tem} đã có ở dòng ${trung + 1}` });
      datConTro(`${trung}-0`);
      return;
    }
    if (cu.length >= TOI_DA_DONG) { setQuetTT({ tt: 'LOI', chu: `Tối đa ${TOI_DA_DONG} dòng một lượt` }); return; }
    // Người kiểm kế thừa dòng trên cùng (chưa có ⇒ tên nhớ trên máy — FORM_MOI).
    const tren = [...cu].reverse().map((r) => formsRef.current[r._key]).find((f) => f && String(f.nguoiKiem || '').trim());
    const fMoi = { ...FORM_MOI(), ...(tren ? { nguoiKiem: tren.nguoiKiem } : {}) };
    setForms((f) => ({ ...f, [kq.row._key]: fMoi }));
    setDs((d) => [...d, kq.row]);
    setMa(''); setQuetTT({ tt: 'TRONG', chu: '' });
    datConTro(`${cu.length}-0`);
  };
  // Gõ ở ô quét: ĐỦ 12 SỐ (mã ERP — đầu đọc / dán) ⇒ tra NGAY; còn lại (≥ 4 ký tự) ⇒ ngừng gõ 0,5 s mới tra.
  const doiMa = (v) => {
    lucGoMa.current = Date.now();
    clearTimeout(henTra.current);
    setMa(v);
    if (quetTT.tt === 'LOI') setQuetTT({ tt: 'TRONG', chu: '' });
    const m = v.trim();
    if (/^\d{12}$/.test(m)) { tra(m); return; }
    if (m.length >= 4) henTra.current = setTimeout(() => tra(), 500);
  };
  const phimQuet = (e) => {
    lucGoMa.current = Date.now();
    if (e.key === 'Enter') { e.preventDefault(); tra(); } else if (e.key === 'ArrowUp' && dsRef.current.length) {
      e.preventDefault(); datConTro(`${dsRef.current.length - 1}-0`);
    }
  };

  // Hàm cho dòng `memo` đọc qua REF — tham chiếu ổn định, dòng không vẽ lại vì hàm mới mỗi lần vẽ.
  const h = useRef({});
  h.current = { doiForm, boDong, phim, sangSau, datConTro };

  const danhGia = useMemo(() => Object.fromEntries(ds.map((r) => [r._key, danhGiaOqc(r, forms[r._key] || FORM_MOI())])), [ds, forms]);
  const conLai = ds.filter((r) => !daXong(r._key));
  const dsGui = conLai.filter((r) => !danhGia[r._key]?.trong);
  const soSai = dsGui.filter((r) => !danhGia[r._key]?.ok).length;
  const soTrong = conLai.length - dsGui.length;

  // Chép dòng ĐẦU (chưa xong) xuống mọi dòng chưa xong: mẫu · đạt · kết quả · người kiểm · owner · lỗi · lý do.
  const dau = conLai[0];
  const fDau = dau ? (forms[dau._key] || FORM_MOI()) : null;
  const chepDongDau = () => {
    if (!fDau) return;
    setForms((f) => ({ ...f, ...Object.fromEntries(conLai.map((r) => [r._key, { ...fDau }])) }));
    setKetQua((kq) => Object.fromEntries(Object.entries(kq).filter(([, v]) => v.ok)));
  };
  const datHet = () => setForms((f) => ({
    ...f,
    ...Object.fromEntries(conLai.filter((r) => String(f[r._key]?.soLuongKiem ?? '') !== '').map((r) => [r._key, apDat(f[r._key])])),
  }));

  const luu = async () => {
    if (!dsGui.length) { show('Chưa dòng nào nhập SL bốc mẫu', 'error'); return; }
    if (soSai) { show(`Còn ${soSai} dòng nhập chưa đúng — sửa trước khi xác nhận`, 'error'); return; }
    if (truocXacNhan && !(await truocXacNhan(dsGui))) return; // tem quá SLA ⇒ nhập lý do nghẽn
    setDangLuu(true);
    const kq = {}; const okKeys = []; const loi = [];
    for (let i = 0; i < dsGui.length; i += 1) {
      const r = dsGui[i];
      const f = forms[r._key] || FORM_MOI();
      setTienDo(`Đang xác nhận ${i + 1}/${dsGui.length} · ${r.ma_tem_display || r.ma_tem}`);
      try {
        // eslint-disable-next-line no-await-in-loop
        const res = await recordOqc(r.tem_id, { ...bodyOqc(f, idNguoi), nguon: r.nguon });
        nhoTen.dat(KHOA_NGUOI_KIEM_OQC, f.nguoiKiem);
        kq[r._key] = { ok: true, chu: KQ_CHU[res.data?.next] || 'Đã xác nhận' };
        okKeys.push(r._key);
      } catch (e) {
        kq[r._key] = { ok: false, chu: e.message || 'Lưu lỗi' };
        loi.push(r.ma_tem_display || r.ma_tem);
      }
    }
    setKetQua((cu) => ({ ...cu, ...kq }));
    setTienDo('');
    setDangLuu(false);
    onXong?.(okKeys, loi, conLai.length - okKeys.length);
  };

  if (!open) return null;
  const tongCho = conLai.reduce((s, r) => s + (Number(r.con_src ?? r.con_oqc) || 0), 0);
  return (
    <Modal open={open} onClose={() => (dangLuu ? null : onClose())} size="full" lapDay
      title={`${tieuDe} — ${ds.length} dòng`}
      footer={(
        <>
          {tienDo && <span className="mr-auto text-sm text-ink-soft">{tienDo}</span>}
          {!tienDo && soSai > 0 && <span className="mr-auto text-sm text-danger">{soSai} dòng nhập chưa đúng</span>}
          {!tienDo && !soSai && soTrong > 0 && <span className="mr-auto text-sm text-ink-soft">{soTrong} dòng chưa nhập mẫu — {cheDoQuet ? 'chưa xác nhận' : 'giữ tích, chưa xác nhận'}</span>}
          <Button chiXemOk variant="ghost" onClick={onClose} disabled={dangLuu}>Đóng</Button>
          <Button onClick={luu} loading={dangLuu} disabled={!dsGui.length || soSai > 0}>Xác nhận OQC ({dsGui.length})</Button>
        </>
      )}>
      <div className="flex h-full min-h-0 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Button variant="secondary" icon="copy" onClick={chepDongDau} disabled={dangLuu || conLai.length < 2 || !fDau}>
            Chép dòng 1 cho mọi dòng
          </Button>
          <Button variant="secondary" icon="check" onClick={datHet} disabled={dangLuu || !conLai.length}>Đạt hết (dòng đã nhập mẫu)</Button>
          <span className="text-ink-soft">Chờ OQC <b className="text-ink">{fmtNum(tongCho)}</b> pcs · sẽ xác nhận <b className="text-ink">{dsGui.length}</b> dòng</span>
          <span className="text-xs text-ink-soft">
            {cheDoQuet && <>Quét mã tem ở <b>dòng cuối</b> để thêm tem. </>}
            Kiểm <b>bốc mẫu</b>: <b>Đạt</b> (đạt hết mẫu) → cả lô của tem qua giao · SL đạt nhỏ hơn mẫu tự chuyển <b>Không đạt</b> → bắt buộc owner + lỗi + lý do cho giao.
            Dòng <b>để trống SL bốc mẫu</b> chưa xác nhận lượt này. Enter: Mẫu → Đạt → (không đạt: Owner → Lỗi → Lý do) → {cheDoQuet ? 'ô quét' : 'dòng dưới'}.
          </span>
        </div>
        <div className="min-h-0 flex-1 overflow-auto rounded-card border border-line">
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10 bg-surface-muted text-left text-[11px] uppercase tracking-wide text-ink-soft">
              <tr>
                <th className="px-2 py-2 text-right">STT</th>
                <th className="px-2 py-2">Tem</th>
                <th className="px-2 py-2">Đơn hàng · Mã hàng · Code phần</th>
                <th className="px-2 py-2">Màu · Kích vải · Kích phim</th>
                <th className="px-2 py-2 text-right">Chờ OQC</th>
                <th className="px-2 py-2" style={{ minWidth: 76 }}>Bốc mẫu <span className="text-danger">*</span></th>
                <th className="px-2 py-2" style={{ minWidth: 76 }}>Đạt</th>
                <th className="px-2 py-2">Kết quả</th>
                <th className="px-2 py-2" style={{ minWidth: 180 }}>Người kiểm <span className="text-danger">*</span></th>
                {/* Owner · Lỗi · Lý do XẾP DỌC trong 1 cột (chỉ khi Không đạt) — 3 cột riêng làm bảng tràn ngang, bóp ô số. */}
                <th className="px-2 py-2" style={{ minWidth: 240 }}>Cho giao ngoại lệ (owner · lỗi · lý do)</th>
                <th className="px-2 py-2" style={{ minWidth: 140 }}>Kiểm tra</th>
                <th className="px-1 py-2" aria-label="Bỏ dòng" />
              </tr>
            </thead>
            <tbody>
              {ds.map((r, i) => (
                <DongOqc key={r._key} r={r} i={i} f={forms[r._key] || FORM_MOI()} kq={ketQua[r._key]}
                  khoa={dangLuu || daXong(r._key)} coBo={!daXong(r._key) && (cheDoQuet || !!onBo)} dangLuu={dangLuu}
                  dsTen={dsTen} users={users} dsLoi={dsLoi} h={h} />
              ))}
              {cheDoQuet && (
                // DÒNG QUÉT — luôn ở cuối bảng.
                <tr className="border-t border-line/70 bg-primary-wash/40 align-middle">
                  <td className="px-2 py-1.5 text-right tabular-nums text-ink-soft">{ds.length + 1}</td>
                  <td className="px-1 py-1" colSpan={2}>
                    <input value={ma} data-oqc-o="quet" placeholder="Quét / gõ mã tem…" disabled={dangLuu} autoComplete="off"
                      onChange={(e) => doiMa(e.target.value)} onKeyDown={phimQuet}
                      className="h-9 w-full min-w-[150px] rounded-input border border-primary/50 bg-surface px-2 font-mono text-sm focus:border-primary focus:outline-none disabled:opacity-50" />
                  </td>
                  <td className={`px-2 py-1.5 text-xs ${quetTT.tt === 'LOI' ? 'text-danger' : 'text-ink-soft'}`} colSpan={9}>
                    {quetTT.chu || 'Quét mã tem để thêm dòng — mã 12 số tự tra, mã khác bấm Enter.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Modal>
  );
}
