import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Toolbar from '../../../components/common/Toolbar';
import ChipTabs from '../../../components/common/ChipTabs';
import Badge from '../../../components/common/Badge';
import Button from '../../../components/common/Button';
import DataTable from '../../../components/common/DataTable';
import Pagination from '../../../components/common/Pagination';
import Toast from '../../../components/common/Toast';
import useToast from '../../../hooks/useToast';
import useSocketReload from '../../../hooks/useSocketReload';
import taiHetTrang, { LIMIT_TAI_LON } from '../../../utils/taiHetTrang';
import { getNo } from '../../../services/congNoService';
import NutDongBo from '../components/NutDongBo';
import NutHaiCheDo from '../components/NutHaiCheDo';
import ChiTietNoPanel from '../components/ChiTietNoPanel';
import xuatExcel from '../utils/xuatExcel';
import { NGUONG, TT_NO, homNay, ngay, tien, treHan } from '../utils/nhanNo';

// NỢ THEO ĐƠN HÀNG / HÓA ĐƠN (mig 145): cùng một nguồn dòng nợ (1 đơn trong 1 hóa đơn), chỉ đổi cách cộng.
const LIMIT = 50;
const PHAI = { className: 'text-right tabular-nums whitespace-nowrap', headerClassName: 'text-right' };
const Han = ({ r }) => (r.con <= NGUONG ? null : r.han
  ? <span className={`whitespace-nowrap ${treHan(r.han) ? 'font-semibold text-danger' : ''}`}>{ngay(r.han)}</span> : <span className="text-ink-soft">Chưa khai</span>);

export default function NoTheoDonPage() {
  const { toast, show } = useToast();
  const [nhom, setNhom] = useState('DON');
  const [tt, setTt] = useState('NO');
  const [tim, setTim] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [xem, setXem] = useState(null);
  const [xuat, setXuat] = useState(false);
  const luot = useRef(0);
  const laDon = nhom === 'DON';

  useEffect(() => { const t = setTimeout(() => { setQ(tim.trim()); setPage(1); }, 350); return () => clearTimeout(t); }, [tim]);
  const tai = useCallback(async (ngam = false) => {
    luot.current += 1;
    const n = luot.current;
    if (!ngam) setLoading(true);
    try {
      const res = await getNo({ nhom, tt, search: q, page, limit: LIMIT });
      if (n === luot.current) setData({ ...res.data, nhom });
    } catch (e) { if (n === luot.current) show(e.message || 'Lỗi tải danh sách nợ', 'error'); } finally { if (n === luot.current) setLoading(false); }
  }, [nhom, tt, q, page, show]);
  useEffect(() => { tai(); }, [tai]);
  useSocketReload(['finance:updated'], () => tai(true), 500);

  const d = data && data.nhom === nhom ? data : null;
  const doi = (fn) => (v) => { fn(v); setPage(1); };
  const cols = useMemo(() => [
    { key: 'khach', header: 'Khách', className: 'font-semibold' },
    ...(laDon ? [
      { key: 'id', header: 'Đơn hàng', className: 'whitespace-nowrap font-medium text-primary' },
      { key: 'po', header: 'PO' },
      { key: 'hoa_don', header: 'Hóa đơn', className: 'max-w-[16rem] break-words' },
    ] : [
      { key: 'so', header: 'Hóa đơn', render: (r) => <><span className="font-medium text-primary">{r.so}</span> <span className="text-xs text-ink-soft">{r.don_vi}</span></> },
      { key: 'ngay', header: 'Ngày hóa đơn', render: (r) => ngay(r.ngay) },
      { key: 'so_dong', header: 'Số đơn', ...PHAI },
    ]),
    { key: 'han', header: 'Hạn thu', render: (r) => <Han r={r} /> },
    { key: 'phai', header: 'Phải thu', render: (r) => tien(r.phai), ...PHAI },
    { key: 'thu', header: 'Đã thu', render: (r) => tien(r.thu), ...PHAI },
    { key: 'con', header: 'Còn nợ', render: (r) => <b>{tien(r.con)}</b>, ...PHAI },
    { key: 'tt', header: 'Trạng thái', render: (r) => <Badge tone={TT_NO[r.tt].tone} className="whitespace-nowrap">{TT_NO[r.tt].nhan}</Badge> },
  ], [laDon]);
  const tabs = [{ v: 'NO', label: 'Còn nợ' }, { v: 'TRE', label: 'Quá hạn' }, { v: 'DU', label: laDon ? 'CLOSED FINANCE' : 'Đã thu đủ' }, { v: 'TAT', label: 'Tất cả' }];

  const excel = async () => {
    setXuat(true);
    try {
      const { items, thieu } = await taiHetTrang((p) => getNo({ nhom, tt, search: q, ...p }), { limit: LIMIT_TAI_LON });
      const so = (k) => items.reduce((a, r) => a + r[k], 0);
      const cot = [{ ten: 'Khách', rong: 10, lay: (r) => r.khach },
        ...(laDon ? [{ ten: 'Đơn hàng', rong: 20, lay: (r) => r.id }, { ten: 'PO', rong: 26, lay: (r) => r.po }, { ten: 'Hóa đơn', rong: 26, lay: (r) => r.hoa_don }]
          : [{ ten: 'Hóa đơn', rong: 14, lay: (r) => r.so }, { ten: 'Đơn vị xuất', rong: 12, lay: (r) => r.don_vi }, { ten: 'Ngày hóa đơn', rong: 14, lay: (r) => ngay(r.ngay) }]),
        { ten: 'Hạn thu', rong: 13, lay: (r) => (r.con > NGUONG ? ngay(r.han) : '') },
        { ten: 'Phải thu', rong: 18, so: true, lay: (r) => r.phai }, { ten: 'Đã thu', rong: 18, so: true, lay: (r) => r.thu }, { ten: 'Còn nợ', rong: 18, so: true, lay: (r) => r.con },
        { ten: 'Trạng thái', rong: 24, lay: (r) => TT_NO[r.tt].nhan }];
      await xuatExcel({ tenFile: `No theo ${laDon ? 'don hang' : 'hoa don'} ${homNay()}`, tieuDe: `NỢ THEO ${laDon ? 'ĐƠN HÀNG' : 'HÓA ĐƠN'} ĐẾN ${ngay(homNay())}`, cot, dong: items,
        tong: { 5: so('phai'), 6: so('thu'), 7: so('con') } });
      if (thieu) show('Danh sách quá dài, file còn thiếu dòng', 'error');
    } catch (e) { show(e.message || 'Xuất Excel thất bại', 'error'); } finally { setXuat(false); }
  };

  return (
    <div>
      <Toolbar title={laDon ? 'Nợ theo đơn hàng' : 'Nợ theo hóa đơn'} search={tim} onSearch={setTim} searchPlaceholder="Khách, đơn, PO, hóa đơn">
        <NutHaiCheDo ds={[{ v: 'DON', label: 'Đơn hàng' }, { v: 'HD', label: 'Hóa đơn' }]} value={nhom} onChange={doi(setNhom)} />
        <Button chiXemOk variant="secondary" icon="download" onClick={excel} loading={xuat} disabled={!d || !d.items.length}>Excel</Button>
        <NutDongBo show={show} />
      </Toolbar>
      <div className="flex flex-wrap items-start justify-between gap-x-6">
        <ChipTabs gon tabs={tabs} value={tt} counts={d ? d.dem : {}} onChange={doi(setTt)} />
        {d && (
          <div className="mb-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-soft">
            <span>Phải thu <b className="tabular-nums text-ink">{tien(d.tong.phai)}</b></span><span>Đã thu <b className="tabular-nums text-ink">{tien(d.tong.thu)}</b></span>
            <span>Còn nợ <b className="tabular-nums text-danger">{tien(d.tong.con)}</b></span>
          </div>
        )}
      </div>
      <DataTable gon columns={cols} rows={d ? d.items : []} loading={loading} rowKey="id" pageSize={0} sttStart={(page - 1) * LIMIT} onRowClick={setXem} emptyText="Không có dòng nào" />
      {d && <Pagination page={page} totalPages={d.meta.totalPages} total={d.meta.total} onPage={setPage} />}
      <ChiTietNoPanel muc={xem} nhom={nhom} onClose={() => setXem(null)} show={show} />
      <Toast toast={toast} />
    </div>
  );
}
