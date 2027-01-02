import { useCallback, useEffect, useRef, useState } from 'react';
import Toolbar from '../../../components/common/Toolbar';
import ChipTabs from '../../../components/common/ChipTabs';
import Badge from '../../../components/common/Badge';
import Button from '../../../components/common/Button';
import DataTable from '../../../components/common/DataTable';
import DateRangePicker from '../../../components/common/DateRangePicker';
import Pagination from '../../../components/common/Pagination';
import SidePanel from '../../../components/common/SidePanel';
import Spinner from '../../../components/common/Spinner';
import Toast from '../../../components/common/Toast';
import useToast from '../../../hooks/useToast';
import useSocketReload from '../../../hooks/useSocketReload';
import { fmtDateTime } from '../../../utils/format';
import taiHetTrang, { LIMIT_TAI_LON } from '../../../utils/taiHetTrang';
import { getClosed, getClosedChiTiet } from '../../../services/congNoService';
import xuatExcel from '../../ketoan/utils/xuatExcel';
import { TT_NO, homNay, ngay } from '../../ketoan/utils/nhanNo';

// CLOSED FINANCE (mig 145) — cho mọi phòng xem đơn nào đã thu đủ tiền + DONE DELIVERY. KHÔNG có số tiền (số tiền ở module Kế toán).
//   Trạng thái do máy chủ tự tính (`congno/closed.js`), trang này chỉ xem.
const LIMIT = 50;
const TABS = [{ v: 'CLOSED', label: 'CLOSED FINANCE' }, { v: 'CHO', label: 'Thu đủ, chờ giao xong' }, { v: 'CON_NO', label: 'Còn nợ' },
  { v: 'CHUA_CHOT', label: 'Chưa chốt số dư đầu' }, { v: 'CHUA_HD', label: 'Chưa có hóa đơn' }, { v: '', label: 'Tất cả' }];

function ChiTiet({ don, onClose, show }) {
  const [ct, setCt] = useState(null);
  const id = don && don.id;
  useEffect(() => {
    if (!id) return undefined;
    let con = true;
    setCt(null);
    getClosedChiTiet(id).then((r) => con && setCt(r.data)).catch((e) => { if (con) { show(e.message || 'Lỗi tải chi tiết', 'error'); setCt({ chua_done: [], lich_su: [] }); } });
    return () => { con = false; };
  }, [id, show]);
  if (!don) return null;
  return (
    <SidePanel open onClose={onClose} width="max-w-xl" title={don.id} subtitle={[don.khach, don.po].filter(Boolean).join(' · ')}>
      {!ct ? <div className="flex justify-center py-16"><Spinner size={36} /></div> : (
        <div className="space-y-5 text-sm">
          <Badge tone={TT_NO[don.tt].tone}>{TT_NO[don.tt].nhan}</Badge>
          <section>
            <h3 className="mb-1.5 font-semibold text-ink">Phần in chưa DONE DELIVERY{don.co_mes ? ` (${ct.chua_done.length})` : ''}</h3>
            {!don.co_mes && <p className="text-ink-soft">Đơn này không có trên MES</p>}
            {don.co_mes && !ct.chua_done.length && <p className="text-ink-soft">Đã giao xong hết</p>}
            {ct.chua_done.map((p) => (
              <div key={p.phan_in_id} className="border-t border-line/60 py-2">
                <b className="text-ink">{p.ma_phan}</b> <span className="text-ink-soft">{[p.ma_hang, p.mau_vai, p.kich_vai].filter(Boolean).join(' · ')}</span>
                {p.ghi_chu && <div className="text-xs text-ink-soft">{p.ghi_chu}</div>}
              </div>
            ))}
          </section>
          {ct.lich_su.length > 0 && (
            <section>
              <h3 className="mb-1.5 font-semibold text-ink">Lịch sử</h3>
              {ct.lich_su.map((l) => (
                <div key={`${l.thoi_gian}${l.hanh_dong}`} className="border-t border-line/60 py-2">
                  <Badge tone={l.hanh_dong === 'CLOSED_FINANCE' ? 'success' : 'warning'}>{l.hanh_dong === 'CLOSED_FINANCE' ? 'CLOSED FINANCE' : 'Mở lại'}</Badge>
                  <span className="ml-2 text-ink-soft">{fmtDateTime(l.thoi_gian)} · {l.ly_do}{l.nguoi ? ` · ${l.nguoi}` : ''}</span>
                </div>
              ))}
            </section>
          )}
        </div>
      )}
    </SidePanel>
  );
}

export default function ClosedFinancePage() {
  const { toast, show } = useToast();
  const [tt, setTt] = useState('CLOSED');
  const [range, setRange] = useState({ from: '', to: '' });
  const [tim, setTim] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [xem, setXem] = useState(null);
  const [xuat, setXuat] = useState(false);
  const luot = useRef(0);

  useEffect(() => { const t = setTimeout(() => { setQ(tim.trim()); setPage(1); }, 350); return () => clearTimeout(t); }, [tim]);
  const thamSo = useCallback(() => ({ tt, search: q, ...(tt === 'CLOSED' ? { tuNgay: range.from || undefined, denNgay: range.to || undefined } : {}) }), [tt, q, range.from, range.to]);
  const tai = useCallback(async (ngam = false) => {
    luot.current += 1;
    const n = luot.current;
    if (!ngam) setLoading(true);
    try {
      const res = await getClosed({ ...thamSo(), page, limit: LIMIT });
      if (n === luot.current) setData(res.data);
    } catch (e) { if (n === luot.current) show(e.message || 'Lỗi tải danh sách', 'error'); } finally { if (n === luot.current) setLoading(false); }
  }, [thamSo, page, show]);
  useEffect(() => { tai(); }, [tai]);
  useSocketReload(['finance:updated'], () => tai(true), 500);

  const cols = [
    { key: 'khach', header: 'Khách', className: 'font-semibold' }, { key: 'id', header: 'Đơn hàng', className: 'whitespace-nowrap font-medium text-primary' }, { key: 'po', header: 'PO' },
    { key: 'ngay_don', header: 'Ngày đơn', render: (r) => ngay(r.ngay_don) }, { key: 'hoa_don', header: 'Hóa đơn', className: 'max-w-[18rem] break-words', render: (r) => r.hoa_don || '' },
    { key: 'tt', header: 'Trạng thái', render: (r) => <Badge tone={TT_NO[r.tt].tone} className="whitespace-nowrap">{TT_NO[r.tt].nhan}</Badge> },
    { key: 'closed_luc', header: 'Ngày CLOSED', render: (r) => (r.closed_luc ? fmtDateTime(r.closed_luc) : '') },
  ];
  const excel = async () => {
    setXuat(true);
    try {
      const { items } = await taiHetTrang((p) => getClosed({ ...thamSo(), ...p }), { limit: LIMIT_TAI_LON });
      await xuatExcel({ tenFile: `Closed Finance ${homNay()}`, tieuDe: `CLOSED FINANCE ĐẾN ${ngay(homNay())}`, dong: items,
        cot: [{ ten: 'Khách', rong: 10, lay: (r) => r.khach }, { ten: 'Đơn hàng', rong: 20, lay: (r) => r.id }, { ten: 'PO', rong: 28, lay: (r) => r.po }, { ten: 'Ngày đơn', rong: 13, lay: (r) => ngay(r.ngay_don) },
          { ten: 'Hóa đơn', rong: 28, lay: (r) => r.hoa_don }, { ten: 'Trạng thái', rong: 24, lay: (r) => TT_NO[r.tt].nhan }, { ten: 'Ngày CLOSED', rong: 18, lay: (r) => (r.closed_luc ? fmtDateTime(r.closed_luc) : '') }] });
    } catch (e) { show(e.message || 'Xuất Excel thất bại', 'error'); } finally { setXuat(false); }
  };
  const dem = data ? { ...data.dem, '': Object.values(data.dem).reduce((a, n) => a + n, 0) } : {};

  return (
    <div>
      <Toolbar title="Closed Finance" search={tim} onSearch={setTim} searchPlaceholder="Khách, đơn, PO, hóa đơn">
        {tt === 'CLOSED' && <div className="w-60"><DateRangePicker value={range} onChange={(v) => { setRange(v || { from: '', to: '' }); setPage(1); }} placeholder="Ngày CLOSED (mọi ngày)" /></div>}
        {tt === 'CLOSED' && (range.from || range.to) && <Button chiXemOk variant="ghost" onClick={() => { setRange({ from: '', to: '' }); setPage(1); }}>Mọi ngày</Button>}
        <Button chiXemOk variant="secondary" icon="download" onClick={excel} loading={xuat} disabled={!data || !data.items.length}>Excel</Button>
      </Toolbar>
      <ChipTabs gon tabs={TABS} value={tt} counts={dem} onChange={(v) => { setTt(v); setPage(1); }} />
      <DataTable gon columns={cols} rows={data ? data.items : []} loading={loading} rowKey="id" pageSize={0} sttStart={(page - 1) * LIMIT} onRowClick={setXem} emptyText="Không có đơn nào" />
      {data && <Pagination page={page} totalPages={data.meta.totalPages} total={data.meta.total} onPage={setPage} />}
      <ChiTiet don={xem} onClose={() => setXem(null)} show={show} />
      <Toast toast={toast} />
    </div>
  );
}
