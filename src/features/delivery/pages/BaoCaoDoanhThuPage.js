import { useCallback, useEffect, useMemo, useState } from 'react';
import Toolbar from '../../../components/common/Toolbar';
import DateRangePicker from '../../../components/common/DateRangePicker';
import Button from '../../../components/common/Button';
import Spinner from '../../../components/common/Spinner';
import Toast from '../../../components/common/Toast';
import useToast from '../../../hooks/useToast';
import useSocketReload from '../../../hooks/useSocketReload';
import { fmtNum, ngayLocalISO } from '../../../utils/format';
import { chuanTim } from '../../../utils/timKiem';
import { getBaoCaoDoanhThu } from '../../../services/deliveryService';
import { CHE_DO_DT, COT_DT, COT_VANG, hangNhom, tongDoanhThu } from '../utils/baoCaoDoanhThu';
import exportBaoCaoDoanhThu from '../utils/exportBaoCaoDoanhThu';

// ─────────────────────────────────────────────────────────────────────────────
// BÁO CÁO DOANH THU (16/12/2026 — trang thứ 2 của module Giao hàng), khuôn tờ "BÁO CÁO DOANH THU" của ERP. Luật cột / chế độ ở
//   `utils/baoCaoDoanhThu.js`; số ở BE `delivery.repository.baoCaoDoanhThu`.
//   Nút trượt CHƯA GIAO (tem GN đã tích còn giao — lọc NGÀY TÍCH, mặc định mọi ngày) · ĐÃ GIAO (phiếu đã giao — lọc NGÀY GIAO,
//   mặc định đầu tháng → hôm nay). Bảng + Excel cùng bộ cột, có dòng tổng.
// ─────────────────────────────────────────────────────────────────────────────

const homNay = () => ngayLocalISO(new Date());
const dauThang = () => `${homNay().slice(0, 8)}01`;
const TRUONG_TIM = (r) => [r.ten_khach_hang, r.ma_don_hang, r.so_po, r.ma_hang, r.ma_phan, r.mau_vai, r.kich_vai, r.kich_phim,
  r.mau_in, r.tinh_chat_in, r.ddh_id].join(' ');
const hienSo = (v) => (v == null ? '' : fmtNum(v));

export default function BaoCaoDoanhThuPage() {
  const { toast, show } = useToast();
  const [cheDo, setCheDo] = useState('CHUA_GIAO');
  // Mỗi chế độ giữ khoảng ngày riêng: chưa giao = mọi ngày tích · đã giao = tháng này.
  const [khoang, setKhoang] = useState(() => ({ CHUA_GIAO: { from: '', to: '' }, DA_GIAO: { from: dauThang(), to: homNay() } }));
  const range = khoang[cheDo];
  const [data, setData] = useState(null);
  // Mở trang là tải ngay ⇒ bắt đầu ở trạng thái đang tải (bông hoa hiện từ khung hình đầu, không chớp bảng trống).
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const load = useCallback(async (ngam = false) => {
    if (cheDo === 'DA_GIAO' && (!range.from || !range.to)) { setData({ che_do: cheDo, items: [] }); setLoading(false); return; }
    if (!ngam) setLoading(true);
    try {
      const res = await getBaoCaoDoanhThu({ cheDo, tuNgay: range.from || undefined, denNgay: range.to || undefined });
      setData(res.data || { che_do: cheDo, items: [] });
    } catch (e) {
      show(e.message || 'Lỗi tải báo cáo doanh thu', 'error');
    } finally {
      if (!ngam) setLoading(false);
    }
  }, [cheDo, range.from, range.to, show]);
  useEffect(() => { load(); }, [load]);
  useSocketReload(['delivery:updated'], () => load(true), 1500);

  const rows = useMemo(() => {
    const ds = data && data.che_do === cheDo ? data.items || [] : [];
    const tu = chuanTim(search);
    return tu ? ds.filter((r) => chuanTim(TRUONG_TIM(r)).includes(tu)) : ds;
  }, [data, cheDo, search]);
  const tong = useMemo(() => tongDoanhThu(rows, cheDo), [rows, cheDo]);
  const thieuGia = useMemo(() => rows.filter((r) => r.doanh_thu == null).length, [rows]);
  const tongSl = useMemo(() => rows.reduce((s, r) => s + (Number(r.so_luong) || 0), 0), [rows]);
  const tongDt = useMemo(() => rows.reduce((s, r) => s + (Number(r.doanh_thu) || 0), 0), [rows]);
  const nhom = useMemo(() => hangNhom(), []);

  const doiKhoang = (v) => setKhoang((k) => ({ ...k, [cheDo]: v || { from: '', to: '' } }));
  const doExcel = async () => {
    try {
      await exportBaoCaoDoanhThu(rows, { cheDo, tuNgay: range.from || '', denNgay: range.to || '' });
    } catch (e) { show(e.message || 'Xuất Excel thất bại', 'error'); }
  };

  const vang = (k) => (COT_VANG.has(k) ? 'bg-yellow-100 dark:bg-yellow-900/30' : '');

  return (
    <div>
      <Toolbar title="Báo cáo doanh thu" search={search} onSearch={setSearch}
        searchPlaceholder="Tìm khách, đơn, mã hàng, code phần, màu, kích, DDHID...">
        <div className="flex h-10 items-center gap-1 rounded-control border border-line bg-surface-muted p-1">
          {CHE_DO_DT.map((c) => (
            <button key={c.v} type="button" onClick={() => setCheDo(c.v)}
              className={`h-8 whitespace-nowrap rounded-[10px] px-3 text-xs font-medium transition-colors ${
                cheDo === c.v ? 'bg-surface text-primary shadow-sm ring-1 ring-line' : 'text-ink-soft hover:text-ink'}`}>
              {c.label}
            </button>
          ))}
        </div>
        <div className="w-60">
          <DateRangePicker value={range} onChange={doiKhoang}
            placeholder={cheDo === 'DA_GIAO' ? 'Chọn ngày giao' : 'Ngày tích (mọi ngày)'} />
        </div>
        {cheDo === 'CHUA_GIAO' && (range.from || range.to) && (
          <Button chiXemOk variant="ghost" onClick={() => doiKhoang({ from: '', to: '' })}>Mọi ngày</Button>
        )}
        <Button chiXemOk variant="secondary" icon="download" onClick={doExcel} disabled={!rows.length}>Excel</Button>
      </Toolbar>

      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full bg-surface-muted px-3 py-1 text-ink">Phần in <b>{fmtNum(rows.length)}</b></span>
        <span className="rounded-full bg-primary-wash px-3 py-1 text-primary">
          {cheDo === 'DA_GIAO' ? 'SL đã giao' : 'SL chưa giao'} <b>{fmtNum(tongSl)}</b> pcs
        </span>
        <span className="rounded-full bg-emerald-50 px-3 py-1 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
          {cheDo === 'DA_GIAO' ? 'Doanh thu' : 'Doanh thu tạm tính'} <b>{fmtNum(Math.round(tongDt))}</b> đ
        </span>
        {thieuGia > 0 && (
          <span className="rounded-full bg-amber-50 px-3 py-1 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
            <b>{fmtNum(thieuGia)}</b> phần in chưa có đơn giá
          </span>
        )}
        {loading && data && data.che_do === cheDo && (
          <span className="inline-flex items-center gap-1.5 px-1 text-ink-soft"><Spinner size={16} /> Đang tải…</span>
        )}
      </div>

      {loading && !(data && data.che_do === cheDo) ? (
        <div className="flex flex-col items-center justify-center gap-3 py-20 text-sm text-ink-soft">
          <Spinner size={40} />
          Đang tải báo cáo doanh thu…
        </div>
      ) : (
        <div className={`max-h-[calc(100vh-14rem)] overflow-auto rounded-card border border-line bg-surface transition-opacity ${loading ? 'opacity-60' : ''}`}>
          <table className="w-max min-w-full border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-surface-muted text-ink">
              <tr>
                {nhom.map((h) => (
                  <th key={h.k} colSpan={h.span} rowSpan={h.nhom ? 1 : 2}
                    className={`border border-line px-2 py-1.5 text-center font-semibold ${h.ten === 'Đối chiếu xuất HĐ' ? 'bg-yellow-100 dark:bg-yellow-900/30' : vang(h.k)}`}>
                    {h.ten}
                  </th>
                ))}
              </tr>
              <tr>
                {COT_DT.filter((c) => c.nhom).map((c) => (
                  <th key={c.k} className={`whitespace-nowrap border border-line px-2 py-1.5 text-center font-medium ${vang(c.k)}`}>{c.ten}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.phan_in_id} className="border-b border-line/60 hover:bg-primary-wash/40"
                  title={`${r.ma_phan || ''}${r.don_gia == null ? ' · chưa có đơn giá' : ` · đơn giá ${fmtNum(r.don_gia)}`} · ${fmtNum(r.so_tem)} tem`}>
                  {COT_DT.map((c) => {
                    const v = c.val(r, cheDo);
                    return (
                      <td key={c.k} className={`whitespace-nowrap border-x border-line/60 px-2 py-1.5 ${c.so ? 'text-right tabular-nums' : ''}`}>
                        {c.so ? hienSo(v) : (v == null || v === '' ? '' : String(v))}
                      </td>
                    );
                  })}
                </tr>
              ))}
              {!rows.length && (
                <tr><td colSpan={COT_DT.length} className="py-12 text-center text-ink-soft">
                  {search ? 'Không có dòng nào khớp ô tìm'
                    : cheDo === 'DA_GIAO' ? 'Không có phiếu giao nào trong khoảng ngày này' : 'Không có tem nào đã tích mà chưa giao'}
                </td></tr>
              )}
            </tbody>
            {rows.length > 0 && (
              <tfoot className="sticky bottom-0 bg-surface-muted font-bold text-ink">
                <tr>
                  {COT_DT.map((c, i) => (
                    <td key={c.k} className="whitespace-nowrap border border-line px-2 py-2 text-right tabular-nums">
                      {i === 0 ? <span className="float-left">Tổng</span> : null}
                      {c.so ? (tong[c.k] == null ? '' : (tong[c.k] ? fmtNum(tong[c.k]) : '-')) : ''}
                    </td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
      <Toast toast={toast} />
    </div>
  );
}
