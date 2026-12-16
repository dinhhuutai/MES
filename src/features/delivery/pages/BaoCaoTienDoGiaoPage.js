import { useCallback, useEffect, useMemo, useState } from 'react';
import Toolbar from '../../../components/common/Toolbar';
import DateRangePicker from '../../../components/common/DateRangePicker';
import Button from '../../../components/common/Button';
import Spinner from '../../../components/common/Spinner';
import DataTable from '../../../components/common/DataTable';
import Toast from '../../../components/common/Toast';
import useToast from '../../../hooks/useToast';
import useSocketReload from '../../../hooks/useSocketReload';
import { fmtNum, ngayLocalISO } from '../../../utils/format';
import { chuanTim } from '../../../utils/timKiem';
import { getBaoCaoTienDoGiao } from '../../../services/deliveryService';
import { KET_QUA, KY, gomKy, kyCua, lyDoChuaXong, ngayVN, tiLe } from '../utils/tienDoGiao';
import exportTienDoGiao from '../utils/exportTienDoGiao';

// ─────────────────────────────────────────────────────────────────────────────
// BÁO CÁO TIẾN ĐỘ GIAO (16/12/2026 — module Giao hàng, trên Báo cáo doanh thu). Đo đợt vải giao ĐÚNG HẠN / TRỄ (hạn giao so
//   với ngày in phiếu giao CUỐI) + QUÁ HẠN CHƯA GIAO, gom theo ngày / tuần / tháng. Luật chấm ở BE `delivery/baoCaoTienDoGiao.js`,
//   gom kỳ ở `utils/tienDoGiao.js`. Bấm 1 dòng kỳ ⇒ bảng chi tiết chỉ còn kỳ đó.
// ─────────────────────────────────────────────────────────────────────────────

const homNay = () => ngayLocalISO(new Date());
const dauThang = () => `${homNay().slice(0, 8)}01`;
const TRUONG_TIM = (r) => [r.ten_khach_hang, r.ma_don_hang, r.so_po, r.ma_hang, r.ma_phan, r.mau_vai, r.ma_phieu].join(' ');
const phanTram = (v) => (v == null ? '—' : `${v.toFixed(1)}%`);
const LOC_KQ = [{ v: '', label: 'Tất cả' }, ...Object.entries(KET_QUA).map(([v, x]) => ({ v, label: x.ten }))];

function The({ nhan, so, phu, mau }) {
  return (
    <div className={`rounded-card border border-line px-4 py-3 ${mau || 'bg-surface'}`}>
      <div className="text-xs text-ink-soft">{nhan}</div>
      <div className="mt-1 text-2xl font-bold tabular-nums">{so}</div>
      {phu && <div className="mt-0.5 text-xs text-ink-soft">{phu}</div>}
    </div>
  );
}

const COT = [
  { key: 'ket_qua', header: 'Kết quả', render: (r) => (
    <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${KET_QUA[r.ket_qua]?.mau || ''}`}>
      {KET_QUA[r.ket_qua]?.ten || r.ket_qua}
    </span>
  ) },
  { key: 'han_giao', header: 'Hạn giao', render: (r) => ngayVN(r.han_giao) || '—' },
  { key: 'ngay_giao_cuoi', header: 'Phiếu giao cuối', render: (r) => ngayVN(r.ngay_giao_cuoi) || '—' },
  { key: 'so_ngay_tre', header: 'Trễ (ngày)', className: 'text-right tabular-nums',
    render: (r) => (r.so_ngay_tre ? <b className="text-red-600">{r.so_ngay_tre}</b> : '') },
  { key: 'khach', header: 'Khách hàng', render: (r) => r.ten_khach_hang },
  { key: 'don', header: 'Đơn / PO', render: (r) => (
    <div className="leading-tight">{r.ma_don_hang}{r.so_po && <div className="text-xs text-ink-soft">{r.so_po}</div>}</div>
  ) },
  { key: 'ma_phan', header: 'Code phần', render: (r) => (
    <div className="leading-tight"><b>{r.ma_phan}</b><div className="text-xs text-ink-soft">{[r.mau_vai, r.kich_vai].filter(Boolean).join(' · ')}</div></div>
  ) },
  { key: 'sl', header: 'SL vải / đã giao', className: 'text-right tabular-nums',
    render: (r) => `${fmtNum(Number(r.sl_vai) || 0)} / ${fmtNum(r.sl_giao)}` },
  { key: 'phieu', header: 'Phiếu giao', render: (r) => (
    r.so_phieu ? <span title={r.ma_phieu}>{r.so_phieu > 1 ? `${r.so_phieu} phiếu` : r.ma_phieu}</span> : '—'
  ) },
  { key: 'ghi_chu', header: 'Ghi chú', render: (r) => <span className="text-xs text-ink-soft">{lyDoChuaXong(r)}</span> },
];

export default function BaoCaoTienDoGiaoPage() {
  const { toast, show } = useToast();
  const [range, setRange] = useState(() => ({ from: dauThang(), to: homNay() }));
  const [ky, setKy] = useState('NGAY');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [locKq, setLocKq] = useState('');
  const [chonKy, setChonKy] = useState(''); // khóa kỳ đang chọn ở bảng tổng hợp ('' = mọi kỳ)
  // Phiếu do script dọn tồn tạo (`[HỆ THỐNG …`) không phải giao thật ⇒ mặc định bỏ (như Danh sách finish).
  const [gomHeThong, setGomHeThong] = useState(false);

  const load = useCallback(async (ngam = false) => {
    if (!range.from || !range.to) { setData({ items: [] }); setLoading(false); return; }
    if (!ngam) setLoading(true);
    try {
      const res = await getBaoCaoTienDoGiao({ tuNgay: range.from, denNgay: range.to, gomHeThong: gomHeThong ? '1' : undefined });
      setData(res.data || { items: [] });
    } catch (e) {
      show(e.message || 'Lỗi tải báo cáo tiến độ giao', 'error');
    } finally {
      if (!ngam) setLoading(false);
    }
  }, [range.from, range.to, gomHeThong, show]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { setChonKy(''); }, [ky, range.from, range.to]);
  useSocketReload(['delivery:updated'], () => load(true), 3000);

  // Ô tìm lọc cả tổng hợp lẫn chi tiết (vd tìm 1 khách ⇒ tỉ lệ của khách đó).
  const items = useMemo(() => {
    const ds = data?.items || [];
    const tu = chuanTim(search);
    return tu ? ds.filter((r) => chuanTim(TRUONG_TIM(r)).includes(tu)) : ds;
  }, [data, search]);
  const { tong, ky: dsKy } = useMemo(() => gomKy(items, ky), [items, ky]);
  const chiTiet = useMemo(() => items.filter((r) => (!locKq || r.ket_qua === locKq)
    && (!chonKy || kyCua(r.ngay_tinh, ky).k === chonKy)), [items, locKq, chonKy, ky]);
  const demKq = useMemo(() => {
    const d = { '': 0 };
    items.forEach((r) => { if (!chonKy || kyCua(r.ngay_tinh, ky).k === chonKy) { d[r.ket_qua] = (d[r.ket_qua] || 0) + 1; d[''] += 1; } });
    return d;
  }, [items, chonKy, ky]);

  const doExcel = async () => {
    try { await exportTienDoGiao(items, { ky, tuNgay: range.from, denNgay: range.to }); } catch (e) { show(e.message || 'Xuất Excel thất bại', 'error'); }
  };
  const tl = tiLe(tong);
  const nhanKy = KY.find((x) => x.v === ky)?.label || '';

  return (
    <div>
      <Toolbar title="Báo cáo tiến độ giao" search={search} onSearch={setSearch}
        searchPlaceholder="Tìm khách, đơn, PO, mã hàng, code phần, mã phiếu...">
        <div className="flex h-10 items-center gap-1 rounded-control border border-line bg-surface-muted p-1">
          {KY.map((c) => (
            <button key={c.v} type="button" onClick={() => setKy(c.v)}
              className={`h-8 whitespace-nowrap rounded-[10px] px-3 text-xs font-medium transition-colors ${
                ky === c.v ? 'bg-surface text-primary shadow-sm ring-1 ring-line' : 'text-ink-soft hover:text-ink'}`}>
              {c.label}
            </button>
          ))}
        </div>
        <div className="w-60">
          <DateRangePicker value={range} onChange={(v) => setRange(v || { from: '', to: '' })} placeholder="Chọn khoảng ngày" />
        </div>
        <label className="flex h-10 cursor-pointer select-none items-center gap-2 whitespace-nowrap text-xs text-ink-soft"
          title="Phiếu giao do script hệ thống dọn tồn tạo — mặc định không tính">
          <input type="checkbox" checked={gomHeThong} onChange={(e) => setGomHeThong(e.target.checked)} />
          Gồm phiếu hệ thống
        </label>
        <Button chiXemOk variant="secondary" icon="download" onClick={doExcel} disabled={!items.length}>Excel</Button>
      </Toolbar>

      <p className="mb-3 text-xs text-ink-soft">
        1 dòng = 1 đợt vải. <b>Đúng hạn / Trễ</b>: đợt đã giao xong, so hạn giao với ngày in phiếu giao cuối (gom theo ngày phiếu).
        {' '}<b>Quá hạn chưa giao</b>: quá hạn mà chưa giao xong (gom theo hạn giao). Tỉ lệ = Đúng / (Đúng + Trễ + Quá hạn).
        {!gomHeThong && ' Không tính phiếu giao do hệ thống dọn tồn tạo.'}
      </p>

      {loading && !data ? (
        <div className="flex flex-col items-center justify-center gap-3 py-20 text-sm text-ink-soft">
          <Spinner size={40} /> Đang tải báo cáo tiến độ giao…
        </div>
      ) : (
        <div className={`transition-opacity ${loading ? 'opacity-60' : ''}`}>
          <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
            <The nhan="Tỉ lệ đúng hạn" so={phanTram(tl)} mau="bg-primary-wash text-primary"
              phu={`${fmtNum(tong.DUNG)} / ${fmtNum(tong.DUNG + tong.TRE + tong.QUA_HAN)} đợt`} />
            <The nhan="Đã giao xong" so={fmtNum(tong.DUNG + tong.TRE)} phu={tong.KHONG_HAN ? `+ ${fmtNum(tong.KHONG_HAN)} không có hạn` : null} />
            <The nhan="Đúng hạn" so={fmtNum(tong.DUNG)} mau="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" />
            <The nhan="Trễ" so={fmtNum(tong.TRE)} mau="bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300"
              phu={tong.TRE ? `TB ${(tong.tongTre / tong.TRE).toFixed(1)} ngày` : null} />
            <The nhan="Quá hạn chưa giao" so={fmtNum(tong.QUA_HAN)} mau="bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300" />
          </div>

          <div className="mb-4 max-h-80 overflow-auto rounded-card border border-line bg-surface">
            <table className="w-full border-collapse text-sm">
              <thead className="sticky top-0 bg-surface-muted text-ink">
                <tr>
                  {[nhanKy, 'Giao xong', 'Đúng hạn', 'Trễ', 'Trễ TB (ngày)', 'Quá hạn chưa giao', 'Tỉ lệ đúng hạn'].map((h, i) => (
                    <th key={h} className={`border-b border-line px-3 py-2 font-semibold ${i ? 'text-right' : 'text-left'}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {dsKy.map((g) => {
                  const t = tiLe(g);
                  const chon = chonKy === g.k;
                  return (
                    <tr key={g.k} onClick={() => setChonKy(chon ? '' : g.k)} title="Bấm để xem chi tiết kỳ này"
                      className={`cursor-pointer border-b border-line/60 tabular-nums ${chon ? 'bg-primary-wash' : 'hover:bg-primary-wash/40'}`}>
                      <td className="px-3 py-1.5 font-medium">{g.nhan}</td>
                      <td className="px-3 py-1.5 text-right">{fmtNum(g.DUNG + g.TRE)}</td>
                      <td className="px-3 py-1.5 text-right text-emerald-700 dark:text-emerald-300">{fmtNum(g.DUNG)}</td>
                      <td className="px-3 py-1.5 text-right text-red-600">{fmtNum(g.TRE)}</td>
                      <td className="px-3 py-1.5 text-right">{g.TRE ? (g.tongTre / g.TRE).toFixed(1) : ''}</td>
                      <td className="px-3 py-1.5 text-right text-amber-700 dark:text-amber-300">{fmtNum(g.QUA_HAN)}</td>
                      <td className="px-3 py-1.5 text-right font-semibold">
                        {t == null ? '—' : (
                          <span className="inline-flex items-center gap-2">
                            <span className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-surface-muted sm:inline-block">
                              <span className="block h-full bg-primary" style={{ width: `${t}%` }} />
                            </span>
                            {phanTram(t)}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {!dsKy.length && (
                  <tr><td colSpan={7} className="py-10 text-center text-ink-soft">Không có đợt vải nào trong khoảng ngày này</td></tr>
                )}
              </tbody>
              {dsKy.length > 1 && (
                <tfoot className="sticky bottom-0 bg-surface-muted font-bold tabular-nums">
                  <tr>
                    <td className="px-3 py-2">Tổng</td>
                    <td className="px-3 py-2 text-right">{fmtNum(tong.DUNG + tong.TRE)}</td>
                    <td className="px-3 py-2 text-right">{fmtNum(tong.DUNG)}</td>
                    <td className="px-3 py-2 text-right">{fmtNum(tong.TRE)}</td>
                    <td className="px-3 py-2 text-right">{tong.TRE ? (tong.tongTre / tong.TRE).toFixed(1) : ''}</td>
                    <td className="px-3 py-2 text-right">{fmtNum(tong.QUA_HAN)}</td>
                    <td className="px-3 py-2 text-right">{phanTram(tl)}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-ink">
              Chi tiết{chonKy ? ` · ${dsKy.find((g) => g.k === chonKy)?.nhan || ''}` : ''}
            </span>
            {chonKy && <Button chiXemOk variant="ghost" onClick={() => setChonKy('')}>Mọi kỳ</Button>}
            <div className="ml-auto flex flex-wrap gap-1">
              {LOC_KQ.map((c) => (
                <button key={c.v} type="button" onClick={() => setLocKq(c.v)}
                  className={`rounded-full px-3 py-1 text-xs font-medium ${locKq === c.v ? 'bg-primary text-white' : 'bg-surface-muted text-ink-soft hover:text-ink'}`}>
                  {c.label} ({fmtNum(demKq[c.v] || 0)})
                </button>
              ))}
            </div>
          </div>
          <DataTable columns={COT} rows={chiTiet} rowKey="dot_id" pageSize={50} loading={loading}
            emptyText="Không có đợt vải nào" />
        </div>
      )}
      <Toast toast={toast} />
    </div>
  );
}
