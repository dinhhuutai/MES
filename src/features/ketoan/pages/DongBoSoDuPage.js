import { useCallback, useEffect, useMemo, useState } from 'react';
import Toolbar from '../../../components/common/Toolbar';
import ChipTabs from '../../../components/common/ChipTabs';
import Badge from '../../../components/common/Badge';
import Button from '../../../components/common/Button';
import ConfirmDialog from '../../../components/common/ConfirmDialog';
import DataTable from '../../../components/common/DataTable';
import Toast from '../../../components/common/Toast';
import useToast from '../../../hooks/useToast';
import useSocketReload from '../../../hooks/useSocketReload';
import usePermissions from '../../../hooks/usePermissions';
import { fmtDateTime } from '../../../utils/format';
import { chuanTim } from '../../../utils/timKiem';
import { chotSoDuDau, getCanXuLy, getKhachNo, luuSoNgayNo } from '../../../services/congNoService';
import NutDongBo from '../components/NutDongBo';
import NhapSoDuModal from '../components/NhapSoDuModal';
import { LOAI_XU_LY, THU_TU_XU_LY } from '../utils/canXuLy';
import { tenDon, tien } from '../utils/nhanNo';

// ĐỒNG BỘ VÀ SỐ DƯ ĐẦU (mig 145): đối chiếu từng khách với sổ 131, chốt số dư đầu, số ngày nợ · việc cần xử lý · lịch sử đồng bộ.
const PHAI = { className: 'text-right tabular-nums whitespace-nowrap', headerClassName: 'text-right' };
const TT_DB = { DANG_CHAY: ['Đang chạy', 'info'], DAT: ['Đạt', 'success'], LOI: ['Lỗi', 'danger'] };
const LOAI_DB = { TU_DONG: 'Tự động', BAM_TAY: 'Bấm tay', SO_DU_DAU: 'Nhập số dư đầu' };
const ketQua = (r) => {
  if (r.trang_thai === 'LOI') return r.loi;
  const k = r.ket_qua;
  if (!k) return '';
  if (r.loai === 'SO_DU_DAU') return `${k.khach} khách, ${k.hoa_don} dòng hóa đơn, ${k.ung_truoc} dòng ứng trước`;
  const ds = [k.hoa_don_moi && `${k.hoa_don_moi} hóa đơn mới`, k.khoan_thu_moi && `${k.khoan_thu_moi} khoản thu mới`, k.mat && `${k.mat} chứng từ ERP đã hủy`].filter(Boolean);
  return ds.length ? ds.join(', ') : 'Không có gì mới';
};

// Ô số ngày nợ: gõ rồi Enter / rời ô là lưu.
function ONgayNo({ r, khoa, onLuu }) {
  const goc = r.so_ngay_no == null ? '' : String(r.so_ngay_no);
  const [v, setV] = useState(goc);
  useEffect(() => { setV(goc); }, [goc]);
  if (khoa) return goc || <span className="text-ink-soft">Chưa khai</span>;
  return (
    <input inputMode="numeric" value={v} placeholder="Chưa khai" aria-label={`Số ngày nợ của ${r.khach}`} onChange={(e) => setV(e.target.value.replace(/\D/g, '').slice(0, 3))}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} onBlur={() => { if (v !== goc) onLuu(r, v).catch(() => setV(goc)); }}
      className="h-8 w-24 rounded-input border border-line px-2 text-right text-base tabular-nums outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 md:text-sm" />
  );
}

export default function DongBoSoDuPage() {
  const { toast, show } = useToast();
  const { can } = usePermissions();
  const sua = can('FINANCE_MANAGE');
  const [tab, setTab] = useState('KHACH');
  const [tim, setTim] = useState('');
  const [khach, setKhach] = useState(null);
  const [viec, setViec] = useState(null);
  const [lichSu, setLichSu] = useState([]);
  const [nhap, setNhap] = useState(false);
  const [hoi, setHoi] = useState(null);
  const [dang, setDang] = useState(false);

  const tai = useCallback(async () => {
    const [k, v] = await Promise.allSettled([getKhachNo(), getCanXuLy()]);
    if (k.status === 'fulfilled') setKhach(k.value.data); else setKhach((c) => c || []);
    if (v.status === 'fulfilled') setViec(v.value.data); else setViec((c) => c || []);
    const loi = [k, v].find((x) => x.status === 'rejected');
    if (loi) show(loi.reason.message || 'Lỗi tải dữ liệu', 'error');
  }, [show]);
  useEffect(() => { tai(); }, [tai]);
  useSocketReload(['finance:updated'], tai, 500);
  const nhanTrangThai = useCallback((d) => setLichSu(d.lich_su), []);

  const luuNgay = async (r, v) => {
    try { await luuSoNgayNo(r.khach, v); show(`Đã lưu số ngày nợ của ${r.khach}`); await tai(); } catch (e) { show(e.message || 'Không lưu được', 'error'); throw e; }
  };
  const chot = async () => {
    setDang(true);
    const mo = !!hoi.chot_luc;
    try {
      const { data } = await chotSoDuDau(hoi.khach, mo);
      show(mo ? `Đã mở lại số dư đầu của ${hoi.khach}` : `Đã chốt ${hoi.khach}${data.closed ? `. CLOSED FINANCE: ${data.closed} đơn` : ''}`);
      setHoi(null);
      await tai();
    } catch (e) { show(e.message || 'Không chốt được', 'error'); } finally { setDang(false); }
  };

  const q = chuanTim(tim);
  const dsKhach = useMemo(() => (khach || []).filter((r) => !q || chuanTim(r.khach).includes(q)), [khach, q]);
  const dsViec = useMemo(() => (viec || []).map((r, i) => ({ ...r, id: `${r.loai}${i}` })).filter((r) => !q || chuanTim([r.khach, r.so, r.don].join(' ')).includes(q))
    .sort((a, b) => THU_TU_XU_LY.indexOf(a.loai) - THU_TU_XU_LY.indexOf(b.loai)), [viec, q]);

  const cotKhach = [
    { key: 'khach', header: 'Khách', className: 'font-semibold' },
    { key: 'so_ngay_no', header: 'Số ngày nợ', render: (r) => <ONgayNo r={r} khoa={!sua} onLuu={luuNgay} />, ...PHAI },
    { key: 'so_131', header: 'Sổ 131 trên ERP', render: (r) => (r.co_131 ? <>{tien(r.so_131)}{r.no_khac !== 0 && <div className="text-xs text-ink-soft">Đã trừ nợ khác {tien(r.no_khac)}</div>}</> : '—'), ...PHAI },
    { key: 'tren_mes', header: 'Tính trên MES', render: (r) => tien(r.tren_mes), ...PHAI },
    { key: 'lech', header: 'Lệch', render: (r) => (Math.abs(r.lech) >= 1 ? <b className="text-danger">{tien(r.lech)}</b> : '0'), ...PHAI },
    { key: 'du_dau', header: 'Số dư đầu', render: (r) => (r.du_dau == null ? '—' : tien(r.du_dau)), ...PHAI },
    { key: 'chot_luc', header: 'Chốt số dư đầu', render: (r) => (r.chot_luc
      ? <span className="flex flex-wrap items-center gap-2"><Badge tone="success">Đã chốt</Badge><span className="text-xs text-ink-soft">{r.nguoi_chot}, {fmtDateTime(r.chot_luc)}</span>
        {sua && !r.co_rai && <Button variant="ghost" className="!px-3 !py-1 !text-xs" onClick={() => setHoi(r)}>Mở lại</Button>}</span>
      : sua ? <Button variant="secondary" className="!px-3 !py-1 !text-xs" disabled={!r.co_131 || Math.abs(r.lech) > 1} onClick={() => setHoi(r)}>Chốt</Button> : <Badge>Chưa chốt</Badge>) },
  ];
  const cotViec = [
    { key: 'loai', header: 'Vấn đề', render: (r) => LOAI_XU_LY[r.loai].ten, className: 'font-medium' },
    { key: 'khach', header: 'Khách' }, { key: 'so', header: 'Chứng từ', render: (r) => r.so || '' }, { key: 'don', header: 'Đơn hàng', render: (r) => (r.don ? tenDon(r.don) : '') },
    { key: 'so_tien', header: 'Số tiền', render: (r) => tien(r.so_tien), ...PHAI }, { key: 'viec', header: 'Cách xử lý', render: (r) => LOAI_XU_LY[r.loai].viec },
  ];
  const cotLs = [
    { key: 'bat_dau', header: 'Lúc', render: (r) => fmtDateTime(r.bat_dau), className: 'whitespace-nowrap' }, { key: 'loai', header: 'Cách chạy', render: (r) => LOAI_DB[r.loai] || r.loai },
    { key: 'nguoi', header: 'Người bấm', render: (r) => r.nguoi || '' }, { key: 'trang_thai', header: 'Kết quả', render: (r) => <Badge tone={TT_DB[r.trang_thai][1]}>{TT_DB[r.trang_thai][0]}</Badge> },
    { key: 'ct', header: 'Chi tiết', render: ketQua },
  ];

  return (
    <div>
      <Toolbar title="Đồng bộ và số dư đầu" search={tim} onSearch={setTim} searchPlaceholder="Khách, chứng từ, đơn">
        {sua && <Button variant="secondary" icon="file-spreadsheet" onClick={() => setNhap(true)}>Nhập số dư đầu</Button>}
        <NutDongBo show={show} onDoi={nhanTrangThai} />
      </Toolbar>
      <ChipTabs gon tabs={[{ v: 'KHACH', label: 'Khách hàng' }, { v: 'VIEC', label: 'Cần xử lý' }, { v: 'LICH_SU', label: 'Lịch sử đồng bộ' }]} value={tab}
        counts={{ KHACH: khach ? khach.length : 0, VIEC: viec ? viec.length : 0, LICH_SU: lichSu.length }} onChange={setTab} />
      {tab === 'KHACH' && <DataTable gon columns={cotKhach} rows={dsKhach} loading={!khach} rowKey="khach" pageSize={50} emptyText="Chưa có khách nào, bấm Đồng bộ" />}
      {tab === 'VIEC' && <DataTable gon columns={cotViec} rows={dsViec} loading={!viec} rowKey="id" pageSize={50} emptyText="Không có việc cần xử lý" />}
      {tab === 'LICH_SU' && <DataTable gon columns={cotLs} rows={lichSu} rowKey="id" pageSize={0} emptyText="Chưa đồng bộ lần nào" />}
      <NhapSoDuModal open={nhap} onClose={() => setNhap(false)} show={show} onXong={tai} />
      <ConfirmDialog open={!!hoi} onClose={() => setHoi(null)} onConfirm={chot} loading={dang} title={hoi && hoi.chot_luc ? 'Mở lại số dư đầu' : 'Chốt số dư đầu'}
        message={hoi ? (hoi.chot_luc ? `Mở lại số dư đầu của ${hoi.khach}? Đơn đang CLOSED FINANCE của khách này sẽ mở lại.` : `Chốt số dư đầu của ${hoi.khach}: ${tien(hoi.du_dau || 0)}? Chốt xong mới rải nợ được.`) : ''}
        confirmText={hoi && hoi.chot_luc ? 'Mở lại' : 'Chốt'} />
      <Toast toast={toast} />
    </div>
  );
}
