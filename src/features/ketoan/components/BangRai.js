import { useCallback, useEffect, useMemo, useState } from 'react';
import Button from '../../../components/common/Button';
import Spinner from '../../../components/common/Spinner';
import useSocketReload from '../../../hooks/useSocketReload';
import usePermissions from '../../../hooks/usePermissions';
import useChiXem from '../../../hooks/useChiXem';
import { getKhoanThuChiTiet, raiNo } from '../../../services/congNoService';
import NutHaiCheDo from './NutHaiCheDo';
import { KHONG_DON, LOAI_THU, docTien, ngay, tenDon, tien, treHan } from '../utils/nhanNo';

// RẢI 1 KHOẢN THU: mỗi ô nhập = 1 đơn trong 1 hóa đơn, nên rải theo đơn xong là nợ theo hóa đơn đúng theo.
//   Khớp chắc chắn ⇒ điền sẵn số, kế toán bấm Xác nhận mới tính. Máy chủ kiểm lại toàn bộ (`congno/raiNo.rai`).
const khoa = (d) => `${d.hoa_don_id}|${d.don_erp}`;
const thanhO = (ds) => Object.fromEntries(ds.map((x) => [khoa(x), x.so_tien]));
const cong = (ds, k) => ds.reduce((a, d) => a + d[k], 0);
const O = 'px-2 py-1.5 lg:px-3';
const SO = `${O} text-right tabular-nums whitespace-nowrap`;

function ThongBao({ khop, khoan }) {
  if (khop.loai === 'CHAC') {
    return <div className="mb-2 rounded-control bg-emerald-50 px-3 py-2 text-sm text-emerald-800">Đúng số hóa đơn {khop.hoa_don.map((h) => h.so).join(', ')} và đúng tiền. Đã điền sẵn, kiểm lại rồi bấm Xác nhận rải.</div>;
  }
  if (khop.loai === 'LECH') {
    return <div className="mb-2 rounded-control bg-amber-50 px-3 py-2 text-sm text-amber-800">Hóa đơn {khop.hoa_don.map((h) => h.so).join(', ')} còn nợ {tien(khop.no)}, khoản này {tien(khoan.chua_rai)}. Chọn đơn để rải.</div>;
  }
  if (khop.loai === 'KHOA') {
    return <div className="mb-2 rounded-control bg-rose-50 px-3 py-2 text-sm text-rose-700">Khách {khoan.khach} chưa chốt số dư đầu nên chưa rải được.</div>;
  }
  return null;
}

export default function BangRai({ id, show, onXong }) {
  const { can } = usePermissions();
  const chiXem = useChiXem();
  const [ct, setCt] = useState(null);
  const [o, setO] = useState({});
  const [gom, setGom] = useState('DON');
  const [luu, setLuu] = useState(false);

  // `giu` = giữ số đang gõ (tải lại ngầm), bỏ ô của đơn không còn nợ.
  const tai = useCallback(async (giu = false) => {
    try {
      const { data } = await getKhoanThuChiTiet(id);
      setCt(data);
      const con = new Set(data.dong.map(khoa));
      setO((cu) => (giu ? Object.fromEntries(Object.entries(cu).filter(([k]) => con.has(k))) : thanhO(data.goi_y)));
    } catch (e) { show(e.message || 'Lỗi tải khoản thu', 'error'); }
  }, [id, show]);
  useEffect(() => { setCt(null); setO({}); tai(); }, [tai]);
  useSocketReload(['finance:updated'], () => { if (!luu) tai(true); }, 500);

  const nhom = useMemo(() => {
    if (!ct) return [];
    const laDon = gom === 'DON';
    const m = new Map();
    [...ct.dong].sort((a, b) => (laDon ? (a.don_erp === '-') - (b.don_erp === '-') || a.don_erp.localeCompare(b.don_erp) : 0)
      || a.ngay.localeCompare(b.ngay) || a.so.localeCompare(b.so) || a.don_erp.localeCompare(b.don_erp))
      .forEach((d) => { const k = laDon ? d.don_erp : d.hoa_don_id; if (!m.has(k)) m.set(k, []); m.get(k).push(d); });
    return [...m.entries()];
  }, [ct, gom]);

  if (!ct) return <div className="flex justify-center py-20"><Spinner size={36} /></div>;
  const { khoan, khop } = ct;
  const khoaRai = khop.loai === 'KHOA' || !can('FINANCE_MANAGE') || chiXem;
  const conNo = new Map(ct.dong.map((d) => [khoa(d), d.con]));
  const lanNay = Object.values(o).reduce((a, v) => a + v, 0);
  const conLai = khoan.chua_rai - lanNay;
  const vuot = (k) => o[k] > conNo.get(k);
  const sai = conLai < -0.004 || Object.keys(o).some(vuot);

  const dat = (k, v) => setO((cu) => {
    const moi = { ...cu };
    const no = conNo.get(k);
    // Nợ lẻ xu (quy đổi ngoại tệ) hiện làm tròn ⇒ gõ đúng số đang thấy là trả hết.
    if (v > 0) moi[k] = v === Math.round(no) ? no : v; else delete moi[k];
    return moi;
  });
  const traHet = (ds) => setO((cu) => {
    const moi = { ...cu };
    ds.forEach((d) => delete moi[khoa(d)]);
    let con = khoan.chua_rai - Object.values(moi).reduce((a, v) => a + v, 0);
    ds.forEach((d) => { const v = Math.round(Math.min(con, d.con) * 100) / 100; if (v > 0) { moi[khoa(d)] = v; con -= v; } });
    return moi;
  });
  const xacNhan = async () => {
    setLuu(true);
    try {
      const { data } = await raiNo(khoan.id, khoan.chua_rai, ct.dong.filter((d) => o[khoa(d)]).map((d) => [d.hoa_don_id, d.don_erp, o[khoa(d)]]));
      show(`Đã rải ${tien(lanNay)} của ${khoan.khach}${data.closed.length ? `. CLOSED FINANCE: ${data.closed.length} đơn` : ''}`);
      await onXong(conLai < 0.005);
      if (conLai >= 0.005) await tai();
    } catch (e) {
      show(e.message || 'Không rải được', 'error');
      if (e.errorCode !== 'NETWORK_ERROR') await tai(true);
    } finally { setLuu(false); }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 text-sm">
          <b className="text-ink">{khoan.khach} · {khoan.so_ct}</b> <span className="text-ink-soft">{ngay(khoan.ngay_ct)} · {LOAI_THU[khoan.loai] || khoan.loai}</span>
          <div className="break-words text-ink-soft">{khoan.dien_giai}</div>
        </div>
        <NutHaiCheDo ds={[{ v: 'DON', label: 'Theo đơn hàng' }, { v: 'HD', label: 'Theo hóa đơn' }]} value={gom} onChange={setGom} />
      </div>
      <ThongBao khop={khop} khoan={khoan} />
      <div className="min-h-[16rem] flex-1 overflow-auto rounded-control border border-line">
        <table className="w-full border-collapse text-[13px]">
          <thead className="sticky top-0 z-10 bg-surface-muted text-[11px] font-semibold uppercase text-ink-soft">
            <tr>
              <th className={`${O} text-left`}>{gom === 'DON' ? 'Đơn hàng / hóa đơn' : 'Hóa đơn / đơn hàng'}</th>
              <th className={`${O} text-left`}>Hạn thu</th><th className={SO}>Phải thu</th><th className={SO}>Đã thu</th><th className={SO}>Còn nợ</th><th className={SO}>Rải lần này</th>
            </tr>
          </thead>
          <tbody>
            {nhom.flatMap(([k, ds]) => [
              <tr key={k} className="border-t border-line bg-surface-muted/50 font-semibold text-ink">
                <td className={O} colSpan={2}>
                  {gom === 'DON' ? tenDon(k) : ds[0].so} <span className="text-xs font-normal text-ink-soft">{gom === 'DON' ? ds[0].po : `${ngay(ds[0].ngay)} · ${ds[0].don_vi || ''}`}</span>
                </td>
                <td className={SO}>{tien(cong(ds, 'phai'))}</td><td className={SO}>{tien(cong(ds, 'phai') - cong(ds, 'con'))}</td><td className={SO}>{tien(cong(ds, 'con'))}</td>
                <td className={SO}>
                  <button type="button" disabled={khoaRai} onClick={() => traHet(ds)}
                    className="rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-primary hover:border-primary disabled:opacity-40">Trả hết</button>
                </td>
              </tr>,
              ...ds.map((d) => {
                const kd = khoa(d);
                return (
                  <tr key={kd} className="border-t border-line/50">
                    <td className={`${O} pl-5 lg:pl-7`}>
                      {gom === 'DON' ? <>HĐ {d.so} <span className="text-xs text-ink-soft">{ngay(d.ngay)} · {d.don_vi}</span></>
                        : <>{tenDon(d.don_erp)} <span className="text-xs text-ink-soft">{d.po}</span></>}
                    </td>
                    <td className={`${O} whitespace-nowrap ${treHan(d.han) ? 'font-semibold text-danger' : ''}`}>{d.han ? ngay(d.han) : <span className="text-ink-soft">Chưa khai</span>}</td>
                    <td className={SO}>{tien(d.phai)}</td><td className={SO}>{tien(d.phai - d.con)}</td><td className={SO}>{tien(d.con)}</td>
                    <td className={SO}>
                      <input inputMode="numeric" disabled={khoaRai} value={o[kd] ? tien(o[kd]) : ''} placeholder="0" onChange={(e) => dat(kd, docTien(e.target.value))}
                        aria-label={`Rải cho ${d.don_erp === '-' ? KHONG_DON : d.don_erp}, hóa đơn ${d.so}`}
                        className={`h-9 w-32 rounded-input border px-2 text-right text-base tabular-nums outline-none focus:ring-4 disabled:bg-surface-muted md:text-sm ${
                          vuot(kd) ? 'border-danger text-danger focus:ring-danger/10' : 'border-line focus:border-primary focus:ring-primary/10'}`} />
                    </td>
                  </tr>
                );
              }),
            ])}
            {!nhom.length && <tr><td colSpan={6} className="py-12 text-center text-ink-soft">Khách này không còn đơn nợ</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        <span>Chưa rải <b className="tabular-nums">{tien(khoan.chua_rai)}</b></span>
        <span>Lần này <b className="tabular-nums text-primary">{tien(lanNay)}</b></span>
        <span>Còn lại <b className={`tabular-nums ${conLai < -0.004 ? 'text-danger' : ''}`}>{conLai < -0.004 ? `Vượt ${tien(-conLai)}` : tien(conLai)}</b></span>
        {can('FINANCE_MANAGE') && (
          <span className="flex flex-wrap gap-2 sm:ml-auto">
            <Button variant="secondary" disabled={khoaRai} onClick={() => setO(thanhO(ct.cu_truoc))}>Điền cũ trước</Button>
            <Button variant="ghost" disabled={!lanNay} onClick={() => setO({})}>Xóa số</Button>
            <Button icon="check" loading={luu} disabled={khoaRai || sai || !lanNay} onClick={xacNhan}>Xác nhận rải</Button>
          </span>
        )}
      </div>
    </div>
  );
}
