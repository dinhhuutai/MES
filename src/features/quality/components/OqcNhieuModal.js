import { memo, useEffect, useMemo, useRef, useState } from 'react';
import Modal from '../../../components/common/Modal';
import Button from '../../../components/common/Button';
import Badge from '../../../components/common/Badge';
import SearchableSelect from '../../../components/common/SearchableSelect';
import { recordOqc } from '../../../services/qualityService';
import { fmtNum } from '../../../utils/format';
import { tenNguoi, timNguoi, nhoTen } from '../../../hooks/useDsNguoi';

// ─── LUẬT FORM OQC — nguồn duy nhất cho form lẻ (OqcPage) và modal nhiều tem bên dưới ───────────────────────────────
// NGƯỜI KIỂM bắt buộc, điền sẵn tên vừa nhập trên máy này (quét liên tục khỏi gõ lại).
export const KHOA_NGUOI_KIEM_OQC = 'oqc.nguoiKiem';
export const FORM_MOI = () => ({
  soLuongKiem: '', soLuongDat: '', ketQua: 'DAT', ownerChoGiaoId: '', loaiLoiChoGiaoId: '', lyDoChoGiao: '',
  nguoiKiem: nhoTen.lay(KHOA_NGUOI_KIEM_OQC),
});
// 1 NÚT "Xác nhận": không đạt BẮT BUỘC owner + LỖI CHO GIAO (Danh mục lỗi, 01/12/2026) + lý do (BE 422 NO_OWNER /
//   NO_LOI_CHO_GIAO / NO_LY_DO); không cho giao thì "Trả về KCS / Sửa". Trả lý do nút đang khóa (null = bấm được).
export const lyDoKhoa = (f) => {
  if (!String(f.nguoiKiem || '').trim()) return 'Nhập người kiểm';
  if (f.ketQua === 'KHONG_DAT' && !f.ownerChoGiaoId) return 'Không đạt: chọn owner cho giao';
  if (f.ketQua === 'KHONG_DAT' && !f.loaiLoiChoGiaoId) return 'Không đạt: chọn lỗi cho giao';
  if (f.ketQua === 'KHONG_DAT' && !String(f.lyDoChoGiao || '').trim()) return 'Không đạt: nhập lý do cho giao';
  return null;
};
// Body gửi BE: đạt thì bỏ owner / lỗi / lý do (các ô luôn hiện, lỡ chọn rồi đổi sang Đạt) và SL đạt = SL bốc mẫu ("Đạt" = đạt
//   HẾT mẫu, BE 422 `DAT_THIEU` nếu đạt < mẫu).
export const bodyOqc = (f, idNguoi) => ({
  ...f,
  nguoiKiem: String(f.nguoiKiem || '').trim(),
  nguoiKiemId: idNguoi(f.nguoiKiem),
  ...(f.ketQua === 'DAT' ? { ownerChoGiaoId: '', loaiLoiChoGiaoId: '', lyDoChoGiao: '', soLuongDat: f.soLuongKiem } : {}),
});
// Ô chọn lỗi (Danh mục lỗi đang dùng — `GET /quality/oqc/loai-loi`): nhãn "MÃ — Tên lỗi", tìm theo mã · tên · nhóm.
export const nhanLoi = (l) => (l ? `${l.ma_loi} — ${l.ten_loi}` : '');
export const timLoi = (l) => `${l.ma_loi || ''} ${l.ten_loi || ''} ${l.nhom_loi || ''}`;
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
  const khoa = lyDoKhoa(f);
  if (khoa) return { ok: false, chu: khoa };
  return f.ketQua === 'DAT'
    ? { ok: true, chu: `Đạt → cả lô ${fmtNum(lo)} qua giao` }
    : { ok: true, khongDat: true, chu: `Không đạt (${fmtNum(mau - Number(f.soLuongDat))} lỗi) → cho giao ngoại lệ ${fmtNum(lo)}` };
}

// ─── BẢNG "TÍCH TEM" OQC (01/12/2026, người dùng: "thêm nút tích OQC rồi hiện modal có thao tác nhanh như bên KCS") ───
// Bảng quét không có nút Đạt / Không đạt: KẾT QUẢ SUY TỪ SỐ — ô Đạt để trống = đạt HẾT mẫu; nhập đạt < mẫu ⇒ Không đạt
//   (cùng luật bốc mẫu của form). `formTuTich` dựng form đầy đủ để dùng lại `danhGiaOqc` / `bodyOqc`.
export const ketQuaTuSo = (f) => {
  const mau = String(f.soLuongKiem ?? '').trim(); const dat = String(f.soLuongDat ?? '').trim();
  return mau !== '' && dat !== '' && Number(dat) < Number(mau) ? 'KHONG_DAT' : 'DAT';
};
export const laKhongDatTich = (f) => ketQuaTuSo(f) === 'KHONG_DAT';
export const formTuTich = (f) => {
  const ketQua = ketQuaTuSo(f);
  const dat = String(f.soLuongDat ?? '').trim();
  return { ...f, ketQua, soLuongDat: dat === '' ? f.soLuongKiem : f.soLuongDat };
};
// Kiểm 1 dòng bảng tích (mọi dòng đã quét đều vào lượt ⇒ thiếu mẫu là LỖI, không phải "bỏ qua" như modal nhiều tem).
//   Trả { ok, chu, motPhan } — `motPhan` = tô vàng (Không đạt → giao ngoại lệ).
export function danhGiaTichOqc(r, f) {
  if (String(f.soLuongKiem ?? '').trim() === '') return { ok: false, chu: 'Nhập SL bốc mẫu' };
  const dg = danhGiaOqc(r, formTuTich(f));
  return dg.ok ? { ok: true, chu: dg.chu, motPhan: !!dg.khongDat } : { ok: false, chu: dg.chu };
}
export const FORM_TICH_MOI = () => ({
  soLuongKiem: '', soLuongDat: '', ownerChoGiaoId: '', loaiLoiChoGiaoId: '', lyDoChoGiao: '', nguoiKiem: '',
});

export const loaiTem = (r) => (r.la_gia_cong ? 'gia công' : r.la_sua ? 'đã sửa' : r.la_tem_giao_truoc ? 'giao trước' : 'từ KCS');
const KQ_CHU = { OQC_DAT: 'Đạt — cả lô qua giao', CHO_GIAO_NGOAI_LE: 'Không đạt — cho giao ngoại lệ' };
const O_INPUT = 'h-9 w-full rounded-input border border-line bg-surface px-2 text-right text-sm tabular-nums focus:border-primary focus:outline-none disabled:opacity-50';

// Enter / ↓ / ↑ trong 2 ô số: Enter đi Mẫu → Đạt → Mẫu dòng dưới; ↓ ↑ đổi dòng cùng cột (không tăng giảm số).
const diChuyen = (e, i, j) => {
  let toi = null;
  if (e.key === 'Enter') toi = j === 0 ? `${i}-1` : `${i + 1}-0`;
  else if (e.key === 'ArrowDown') toi = `${i + 1}-${j}`;
  else if (e.key === 'ArrowUp') toi = `${i - 1}-${j}`;
  if (!toi) return;
  e.preventDefault();
  const el = document.querySelector(`[data-oqc-o="${toi}"]`);
  if (el) { el.focus(); el.select?.(); }
};

// 1 DÒNG của modal — bọc `memo` (01/12/2026, người dùng: "modal xác nhận nhiều tem bị lag"): gõ ở 1 dòng chỉ vẽ lại dòng đó
//   (bản đầu vẽ lại MỌI dòng + 1–3 ô chọn Combobox mỗi dòng ở từng phím, và cả mỗi giây theo đồng hồ của trang). Hàm sửa form đi
//   qua REF ổn định `h` (`h.current.doiForm` / `onBo`); `f` / `kq` là object của riêng dòng — đổi dòng khác không đổi tham chiếu.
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
          autoFocus={i === 0} onKeyDown={(e) => diChuyen(e, i, 0)}
          onChange={(e) => { const v = e.target.value; h.current.doiForm(k, (x) => apBocMau(x, v)); }} className={O_INPUT} />
      </td>
      <td className="px-1 py-1">
        <input type="number" min="0" inputMode="numeric" value={f.soLuongDat} disabled={khoa} data-oqc-o={`${i}-1`}
          onKeyDown={(e) => diChuyen(e, i, 1)}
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
          <SearchableSelect chapNhanTuDo options={dsTen || []} value={f.nguoiKiem || ''}
            getValue={tenNguoi} getLabel={tenNguoi} getSearch={timNguoi}
            onChange={(v) => h.current.doiForm(k, (x) => ({ ...x, nguoiKiem: v }))} placeholder="Chọn / gõ tên…" />
        )}
      </td>
      <td className="px-1 py-1">
        {!khongDat ? <span className="px-1 text-xs text-ink-soft">Chỉ khi Không đạt</span>
          : khoa ? (
            <div className="px-1 text-xs leading-snug text-ink">
              <div>{(users || []).find((u) => u.id === f.ownerChoGiaoId)?.ho_ten || '—'}</div>
              <div className="text-danger">{nhanLoi((dsLoi || []).find((l) => l.id === f.loaiLoiChoGiaoId)) || '—'}</div>
              <div className="text-ink-soft">{f.lyDoChoGiao || '—'}</div>
            </div>
          ) : (
            <div className="space-y-1">
              <SearchableSelect value={f.ownerChoGiaoId}
                onChange={(v) => h.current.doiForm(k, (x) => ({ ...x, ownerChoGiaoId: v }))}
                options={users || []} getValue={(u) => u.id} getLabel={(u) => u.ho_ten || u.ten_dang_nhap || ''}
                getSearch={(u) => `${u.ho_ten || ''} ${u.ten_dang_nhap || ''}`} placeholder="Chọn owner…" />
              <SearchableSelect value={f.loaiLoiChoGiaoId} moNgay
                onChange={(v) => h.current.doiForm(k, (x) => ({ ...x, loaiLoiChoGiaoId: v }))}
                options={dsLoi || []} getValue={(l) => l.id} getLabel={nhanLoi} getSearch={timLoi}
                placeholder="Chọn lỗi…" />
              <input type="text" value={f.lyDoChoGiao} placeholder="Vì sao cho giao…"
                onChange={(e) => { const v = e.target.value; h.current.doiForm(k, (x) => ({ ...x, lyDoChoGiao: v })); }}
                className="h-9 w-full rounded-input border border-line bg-surface px-2 text-sm focus:border-primary focus:outline-none" />
            </div>
          )}
      </td>
      <td className="px-2 py-1.5 text-xs">
        {kq ? <span className={kq.ok ? 'text-success' : 'text-danger'}>{kq.ok ? '✓ ' : '✗ '}{kq.chu}</span>
          : <span className={dg.trong ? 'text-ink-soft' : dg.ok ? (dg.khongDat ? 'text-amber-700 dark:text-amber-400' : 'text-success') : 'text-danger'}>{dg.chu}</span>}
      </td>
      <td className="px-1 py-1 text-right">
        {coBo && (
          <button type="button" disabled={dangLuu} onClick={() => h.current.onBo(k)} title="Bỏ tích dòng này"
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
//   Dòng để trống SL bốc mẫu = chưa xác nhận lượt này (vẫn giữ tích ở trang) ⇒ xác nhận được TỪNG PHẦN.
//   `rows` = ẢNH CHỤP lúc mở (trang tải lại ngầm không làm mất số đã gõ / kết quả từng dòng).
export default function OqcNhieuModal({ open, rows, onClose, onXong, onBo, truocXacNhan, show, users, dsTen, idTheoTen, dsLoi }) {
  const [forms, setForms] = useState({});
  const [ketQua, setKetQua] = useState({}); // _key → { ok, chu }
  const [dangLuu, setDangLuu] = useState(false);
  const [tienDo, setTienDo] = useState('');

  // Mở modal ⇒ điền sẵn dòng mới; giữ số đã gõ của dòng còn ở lại.
  useEffect(() => {
    if (!open) return;
    setForms((cu) => Object.fromEntries((rows || []).map((r) => [r._key, cu[r._key] || FORM_MOI()])));
    setKetQua((cu) => Object.fromEntries(Object.entries(cu).filter(([k]) => (rows || []).some((r) => r._key === k))));
  }, [open, rows]);

  const idNguoi = (ten) => idTheoTen?.get(String(ten || '').trim()) || null;
  const daXong = (k) => !!ketQua[k]?.ok;
  // Sửa dòng ⇒ bỏ câu lỗi lần lưu trước của dòng đó (hiện lại kiểm tra trực tiếp).
  const doiForm = (k, fn) => {
    setForms((f) => ({ ...f, [k]: fn(f[k] || FORM_MOI()) }));
    setKetQua((kq) => (kq[k] && !kq[k].ok ? Object.fromEntries(Object.entries(kq).filter(([x]) => x !== k)) : kq));
  };

  // Hàm cho dòng `memo` đọc qua REF — tham chiếu ổn định, dòng không vẽ lại vì hàm mới mỗi lần vẽ.
  const h = useRef({});
  h.current = { doiForm, onBo };

  const danhGia = useMemo(() => Object.fromEntries((rows || []).map((r) => [r._key, danhGiaOqc(r, forms[r._key] || FORM_MOI())])), [rows, forms]);
  const conLai = (rows || []).filter((r) => !daXong(r._key));
  const dsGui = conLai.filter((r) => !danhGia[r._key]?.trong);
  const soSai = dsGui.filter((r) => !danhGia[r._key]?.ok).length;
  const soTrong = conLai.length - dsGui.length;

  // Chép dòng ĐẦU (chưa xong) xuống mọi dòng chưa xong: mẫu · đạt · kết quả · người kiểm · owner · lý do.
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
      title={`Xác nhận OQC — ${rows.length} dòng`}
      footer={(
        <>
          {tienDo && <span className="mr-auto text-sm text-ink-soft">{tienDo}</span>}
          {!tienDo && soSai > 0 && <span className="mr-auto text-sm text-danger">{soSai} dòng nhập chưa đúng</span>}
          {!tienDo && !soSai && soTrong > 0 && <span className="mr-auto text-sm text-ink-soft">{soTrong} dòng chưa nhập mẫu — giữ tích, chưa xác nhận</span>}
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
            Kiểm <b>bốc mẫu</b>: <b>Đạt</b> (đạt hết mẫu) → cả lô của tem qua giao · SL đạt nhỏ hơn mẫu tự chuyển <b>Không đạt</b> → bắt buộc owner + lỗi + lý do cho giao.
            Dòng <b>để trống SL bốc mẫu</b> chưa xác nhận lượt này. Enter: Mẫu → Đạt → dòng dưới.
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
              {rows.map((r, i) => (
                <DongOqc key={r._key} r={r} i={i} f={forms[r._key] || FORM_MOI()} kq={ketQua[r._key]}
                  khoa={dangLuu || daXong(r._key)} coBo={!daXong(r._key) && !!onBo} dangLuu={dangLuu}
                  dsTen={dsTen} users={users} dsLoi={dsLoi} h={h} />
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Modal>
  );
}
