// SỬA TRỄ HẠN (Danh sách chưa finish): nút "Sửa trễ hạn (N)" + bảng tem NGHẼN CHƯA XỬ LÝ của Báo cáo sửa hàng hôm nay — để hối
//   sửa cho kịp finish. N = số PHẦN IN, đúng ô "Chưa xử lý" của báo cáo (BE `GET /finish/sua-tre-han` lấy thẳng từ báo cáo).
//   Nút tự đếm khi mở trang, nghe socket chất lượng để cập nhật ngầm; trễ nhất lên đầu; có Xuất Excel.
import { useCallback, useEffect, useMemo, useState } from 'react';
import Modal from '../../../components/common/Modal';
import Button from '../../../components/common/Button';
import DataTable from '../../../components/common/DataTable';
import Icon from '../../../components/common/Icon';
import useSocketReload from '../../../hooks/useSocketReload';
import { fmtNum, fmtDateTime } from '../../../utils/format';
import { fmtDur } from '../../../utils/sla';
import { khopNhieu } from '../../../utils/timKiem';
import { getSuaTreHan } from '../../../services/finishService';
import exportCheckpointExcel, { moTaBoLoc } from '../../../utils/exportCheckpointExcel';
import { fmtDMY } from '../utils/danhSachFinish';

const COT = [
  { key: 'ma_tem', header: 'Mã tem', render: (r) => <span className="font-mono">{r.ma_tem}</span> },
  { key: 'ma_chuyen', header: 'Chuyền', render: (r) => r.ma_chuyen || '—' },
  { key: 'ma_phan', header: 'Code phần' },
  { key: 'ten_khach_hang', header: 'Khách' },
  { key: 'ma_don_hang', header: 'Đơn hàng' },
  { key: 'ma_hang', header: 'Mã hàng' },
  { key: 'mau_vai', header: 'Màu vải' },
  { key: 'nha_gia_cong', header: 'Nhà gia công', render: (r) => r.nha_gia_cong || '—' },
  { key: 'dang_sua', header: 'SL đang sửa', className: 'text-right tabular-nums', render: (r) => fmtNum(r.dang_sua) },
  { key: 'tg_vao', header: 'Vào sửa lúc', render: (r) => fmtDateTime(r.tg_vao) },
  { key: 'sla_phut', header: 'SLA', render: (r) => fmtDur(r.sla_phut) },
  { key: 'phut_tre', header: 'Trễ', render: (r) => <b className="text-danger">{fmtDur(r.phut_tre)}</b> },
  { key: 'han_giao_hang', header: 'Hạn giao', render: (r) => fmtDMY(r.han_giao_hang) || '—' },
];
const COT_EXCEL = [
  { header: 'Mã tem', width: 16, value: (r) => r.ma_tem || '' },
  { header: 'Chuyền', width: 10, value: (r) => r.ma_chuyen || '' },
  { header: 'Code phần', width: 26, value: (r) => r.ma_phan || '' },
  { header: 'Khách hàng', width: 12, value: (r) => r.ten_khach_hang || '' },
  { header: 'Đơn hàng', width: 18, value: (r) => r.ma_don_hang || '' },
  { header: 'Mã hàng', width: 30, value: (r) => r.ma_hang || '' },
  { header: 'Màu vải', width: 20, value: (r) => r.mau_vai || '' },
  { header: 'Nhà gia công', width: 12, value: (r) => r.nha_gia_cong || '' },
  { header: 'SL đang sửa', width: 11, value: (r) => Number(r.dang_sua) || 0 },
  { header: 'Vào sửa lúc', width: 18, value: (r) => fmtDateTime(r.tg_vao) },
  { header: 'SLA (phút)', width: 10, value: (r) => Number(r.sla_phut) || 0 },
  { header: 'Trễ', width: 12, value: (r) => fmtDur(r.phut_tre) },
  { header: 'Hạn giao', width: 11, value: (r) => fmtDMY(r.han_giao_hang) || '' },
];
// Đếm phần in như báo cáo (tem gom set ⇒ nhiều phần in).
const demPhan = (ds) => new Set(ds.flatMap((r) => r.pin_ids || [r.phan_in_id || r.tem_id])).size;
const oTim = (r) => [r.ma_tem, r.ma_chuyen, r.ma_phan, r.ten_khach_hang, r.ma_don_hang, r.ma_hang, r.mau_vai, r.nha_gia_cong];

export default function NutSuaTreHan() {
  const [items, setItems] = useState(null);
  const [mo, setMo] = useState(false);
  const [q, setQ] = useState('');
  const [loi, setLoi] = useState('');

  const tai = useCallback(async () => {
    try { const r = await getSuaTreHan(); setItems(r.data?.items || []); setLoi(''); } catch (e) { setLoi(e.message || 'Lỗi tải'); }
  }, []);
  useEffect(() => { tai(); }, [tai]);
  useSocketReload(['quality:updated'], tai, 1500);

  const ds = useMemo(() => (items || []).filter((r) => khopNhieu(oTim(r), q)), [items, q]);
  const n = items ? demPhan(items) : null;
  const sl = ds.reduce((s, r) => s + (Number(r.dang_sua) || 0), 0);

  return (
    <>
      <Button variant={n ? 'danger' : 'secondary'} icon="clock" chiXemOk onClick={() => { setMo(true); tai(); }}
        title="Số phần in nghẽn chưa xử lý của Báo cáo sửa hàng hôm nay">
        Sửa trễ hạn{n == null ? '' : ` (${fmtNum(n)})`}
      </Button>
      <Modal open={mo} onClose={() => setMo(false)} size="full" title={`Sửa trễ hạn — ${fmtNum(demPhan(ds))} phần · ${fmtNum(ds.length)} tem · ${fmtNum(sl)} pcs`}>
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <div className="relative min-w-[12rem] flex-1">
            <Icon name="search" size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-soft" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm tem, chuyền, code phần, khách, đơn, mã hàng, nhà gia công..."
              className="h-8 w-full rounded-input border border-line bg-surface pl-8 pr-3 text-base md:text-sm outline-none focus:border-primary" />
          </div>
          <span className="text-xs text-ink-soft">Nghẽn chưa xử lý của Báo cáo sửa hàng hôm nay · trễ nhất lên đầu</span>
          <Button variant="secondary" icon="download" chiXemOk disabled={!ds.length}
            onClick={() => exportCheckpointExcel({ cols: COT_EXCEL, rows: ds, title: 'SỬA TRỄ HẠN',
              fileName: 'sua-tre-han', moTaLoc: moTaBoLoc({ 'Tìm': q }) })}>Xuất Excel</Button>
        </div>
        {loi && <div className="mb-2 text-sm text-danger">{loi}</div>}
        <DataTable columns={COT} rows={ds} rowKey="tem_id" loading={items == null} pageSize={50} gon
          emptyText="Không có tem sửa trễ hạn" />
      </Modal>
    </>
  );
}
