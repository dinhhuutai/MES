import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Toolbar from '../../../components/common/Toolbar';
import DataTable from '../../../components/common/DataTable';
import Button from '../../../components/common/Button';
import Modal from '../../../components/common/Modal';
import Pagination from '../../../components/common/Pagination';
import QrScanner from '../../../components/common/QrScanner';
import Toast from '../../../components/common/Toast';
import useToast from '../../../hooks/useToast';
import useOTimKiem from '../../../hooks/useOTimKiem';
import usePermissions from '../../../hooks/usePermissions';
import useHuyLichSu from '../../../hooks/useHuyLichSu';
import PhanLoaiLoiPanel from '../components/PhanLoaiLoiPanel';
import PhanLoaiNhieuModal, {
  slHuCua, formMoi as formPllMoi, danhGia as danhGiaPll, danhGiaNhom, conLaiNhom, formTiep, dongLuuNhom,
} from '../components/PhanLoaiNhieuModal';
import TichTemNhapModal from '../../../components/common/TichTemNhapModal';
import SearchableSelect from '../../../components/common/SearchableSelect';
import VuaQuet from '../../../components/common/VuaQuet';
import HangDoiNut from '../../../components/common/HangDoiNut';
import useHangDoi from '../../../hooks/useHangDoi';
import { listLoaiLoi } from '../../../services/qualityService';
import {
  listPhanLoaiLoi, traTemPhanLoai, luuPhanLoaiLoi, listBienPhap, huyPhanLoaiLoi,
} from '../../../services/phanLoaiLoiService';
import { fmtDateTime, temCode } from '../../../utils/format';
import { evalSla, slaRowClass } from '../../../utils/sla';
import exportCheckpointExcel, { cotTemChung, moTaBoLoc } from '../../../utils/exportCheckpointExcel';
import taiHetTrang from '../../../utils/taiHetTrang';
import ChipTabs from '../../../components/common/ChipTabs';
import Badge from '../../../components/common/Badge';
import { CongDoanDuoiTem } from '../../../components/common/CodePhanCongDoan';
import NgayInput from '../../../components/common/NgayInput';
import TraVeBadge, { TomTatTraVe } from '../../../components/common/TraVeBadge';
import KhoiTraVeTrenDau, { cotKhoiTraVe } from '../../../components/common/KhoiTraVeTrenDau';
import TraVeListModal, { TraVeListButton, TRA_VE_THEO_MAN } from '../../../components/common/TraVeListModal';

// ─────────────────────────────────────────────────────────────────────────────
// PHÂN LOẠI LỖI (mig 075) — module Sản xuất, dưới KCS.
// Danh sách tem ĐÃ KCS (có hàng hư) theo ngày KCS — cả tem ĐÃ lẫn CHƯA phân loại (21/09/2026); tem chưa
// phân loại hiện chữ "Chưa phân loại lỗi" ở cột giờ. Bấm 1 dòng / nút "Thêm" mở modal quét mã vạch / gõ mã → tra được tem
// thì mở SidePanel nhập bảng lỗi.
// ⚠ Ô nhập mã LUÔN có bên cạnh camera (máy tính không có webcam vẫn dùng được) — cùng quy ước với
//   `ScanCollectModal` ở các màn quét khác.
// ─────────────────────────────────────────────────────────────────────────────

const homNay = () => {
  const d = new Date();
  return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

const TT_TABS = [
  { v: '', label: 'Tất cả' }, { v: 'CHUA', label: 'Chưa phân loại lỗi' }, { v: 'DA', label: 'Đã phân loại' },
];
const TEN_TT = { CHUA: 'chưa phân loại', DA: 'đã phân loại' };

const O_MA = 'h-11 w-full rounded-input border border-line bg-surface px-3.5 text-base md:text-sm outline-none focus:border-primary';
// Tối đa số tem tích để phân loại 1 lượt (27/10/2026, như KCS) — mỗi tem 1 lần gọi lưu tuần tự.
const TOI_DA_TICH = 100;
// Chỉ tem CHƯA CÓ PHIẾU + có hàng hư mới tích được (tem đã có phiếu — kể cả tem OQC trả về phải phân loại lại — sửa từng tem
//   trong panel để giữ các dòng lỗi cũ; tích nhiều tem sẽ ghi đè phiếu bằng 1 dòng).
const tichDuoc = (r) => !r.da_phan_loai && !r.co_phieu && !!r.tem_id && slHuCua(r) > 0;
// PHÂN LOẠI LẠI SAU OQC TRẢ VỀ (cờ BE 'OQC_PLL' — 03/12/2026: OQC trả về ⇒ KCS kiểm lại, lượt kiểm lại có HƯ thì tem vào đây; 02/12 OQC
//   trả thẳng vào đây): BE gắn `oqc_tra_ve` + `tra_ve` (lý do · lỗi OQC `checklist_list` · người / giờ) + `sl_cho_phan_loai` (phần
//   hư chưa nằm trong phiếu). Tem này hiện MỌI ngày, lên
//   khối "OQC trả về" trên đầu; lưu phân loại (Σ = toàn bộ hư) là cờ tắt, phần sửa mới vào Chờ nhận sửa.
const biOqcTraVe = (r) => !!(r && r.oqc_tra_ve);

// Thanh phụ trợ của bảng "Tích tem": mã lỗi / biện pháp chung + Tất cả SỬA / HỦY (như modal phân loại nhiều tem).
//   Tem có NHIỀU dòng lỗi (`so > 1`): mã lỗi chung chỉ điền dòng chưa có mã (không đẻ trùng mã trong 1 tem); Tất cả SỬA /
//   HỦY dồn số của từng dòng sang cột đó (giữ cách chia giữa các mã lỗi) thay vì đặt mỗi dòng = cả SL hư.
const nNum = (v) => Math.max(0, Math.trunc(Number(v) || 0));
const tongDong = (f) => nNum(f.soLuongSua) + nNum(f.soLuongHuy);
function ChungPll({ optLoi, optBP, apMoiDong, dangLuu, coDong }) {
  const [chung, setChung] = useState({ loaiLoiId: '', bienPhapId: '' });
  return (
    <>
      <div className="w-64">
        <div className="mb-1 text-xs font-medium text-ink-soft">Mã lỗi chung</div>
        <SearchableSelect options={optLoi} value={chung.loaiLoiId} getSearch={(o) => o.search}
          onChange={(v) => setChung((c) => ({ ...c, loaiLoiId: v }))} placeholder="Gõ mã hoặc tên lỗi…" />
      </div>
      <div className="w-56">
        <div className="mb-1 text-xs font-medium text-ink-soft">Biện pháp chung</div>
        <SearchableSelect options={optBP} value={chung.bienPhapId} getSearch={(o) => o.search}
          onChange={(v) => setChung((c) => ({ ...c, bienPhapId: v }))} placeholder="Chọn biện pháp…" />
      </div>
      <Button variant="secondary" icon="check" disabled={dangLuu || !coDong || (!chung.loaiLoiId && !chung.bienPhapId)}
        onClick={() => apMoiDong((r, f, { so } = {}) => ({
          ...f,
          ...(chung.loaiLoiId && (!(so > 1) || !f.loaiLoiId) ? { loaiLoiId: chung.loaiLoiId } : {}),
          ...(chung.bienPhapId ? { bienPhapId: chung.bienPhapId } : {}),
        }))}>Áp cho mọi dòng</Button>
      <Button variant="secondary" disabled={dangLuu || !coDong}
        onClick={() => apMoiDong((r, f, { so } = {}) => (so > 1
          ? { ...f, soLuongSua: tongDong(f) ? String(tongDong(f)) : '', soLuongHuy: '' }
          : { ...f, soLuongSua: String(slHuCua(r)), soLuongHuy: '' }))}>Tất cả SỬA</Button>
      <Button variant="secondary" disabled={dangLuu || !coDong}
        onClick={() => apMoiDong((r, f, { so } = {}) => (so > 1
          ? { ...f, soLuongSua: '', soLuongHuy: tongDong(f) ? String(tongDong(f)) : '' }
          : { ...f, soLuongSua: '', soLuongHuy: String(slHuCua(r)) }))}>Tất cả HỦY</Button>
    </>
  );
}

export default function PhanLoaiLoiPage() {
  const { toast, show } = useToast();
  const { can } = usePermissions();
  const [ngay, setNgay] = useState(homNay());
  const [search, setSearch] = useState('');
  // Vào trang con trỏ nằm sẵn ở ô tìm; lưu phân loại xong thì xóa ô + đặt con trỏ lại (quét tem kế).
  const oTim = useOTimKiem();
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [tinhTrang, setTinhTrang] = useState('');   // '' · CHUA · DA
  const [dem, setDem] = useState({});

  const [moThem, setMoThem] = useState(false);
  const [maNhap, setMaNhap] = useState('');
  const [quet, setQuet] = useState(false);
  const [dangTra, setDangTra] = useState(false);

  const [chon, setChon] = useState(null);      // { tem, phieu }
  const [dangLuu, setDangLuu] = useState(false);
  const [loaiLoi, setLoaiLoi] = useState([]);
  const [bienPhap, setBienPhap] = useState([]);
  const [dangXuat, setDangXuat] = useState(false);
  const canPll = can('PHAN_LOAI_LOI');
  // TEM ĐÃ TÍCH (27/10/2026, như KCS): giữ BẢN DÒNG lúc tích ⇒ sang trang khác vẫn còn; "Phân loại (N)" mở modal nhiều tem.
  const [tich, setTich] = useState([]);
  const daTich = useMemo(() => new Set(tich.map((r) => r.tem_id)), [tich]);
  const [nhieuOpen, setNhieuOpen] = useState(false);
  const [tichTemOpen, setTichTemOpen] = useState(false); // bảng "Tích tem" — quét + nhập nhiều tem theo dòng
  const [traVeOpen, setTraVeOpen] = useState(false); // modal "Danh sách trả về" (OQC trả về Phân loại lỗi, 02/12/2026)
  const [vuaQuet, setVuaQuet] = useState(null);
  const tichTrang = rows.filter(tichDuoc);
  const tichHetTrang = tichTrang.length > 0 && tichTrang.every((r) => daTich.has(r.tem_id));
  const doiTich = (r) => {
    if (daTich.has(r.tem_id)) { setTich((ds) => ds.filter((x) => x.tem_id !== r.tem_id)); return; }
    if (tich.length >= TOI_DA_TICH) { show(`Tối đa ${TOI_DA_TICH} tem một lượt`, 'error'); return; }
    setTich((ds) => [...ds, r]);
  };
  // Ô tích tiêu đề: đang có dòng tích ⇒ BỎ TÍCH HẾT; chưa tích ⇒ tích mọi dòng tích được của trang đang xem.
  const doiTichTrang = () => setTich(() => (tich.length ? [] : tichTrang.slice(0, TOI_DA_TICH)));

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listPhanLoaiLoi({ ngay, search, tinhTrang, page, limit: 20 });
      setRows(res.data.rows || []); setTotal(res.data.total || 0); setDem(res.data.dem || {});
    } catch (e) { show(e.message || 'Không tải được danh sách', 'error'); }
    setLoading(false);
    // ⚠ deps là `show` (ổn định), KHÔNG để cả object useToast() vào — sẽ chạy vòng lặp vô hạn.
  }, [ngay, search, tinhTrang, page, show]);

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  // NÚT "HỦY" Ở DÒNG ĐÃ PHÂN LOẠI (14/10/2026): nhập lý do ⇒ backend xóa phiếu phân loại lỗi, trả số sửa / hủy
  // của tem về như TRƯỚC khi phân loại (tem quay lại chip "Chưa phân loại lỗi") rồi báo ERP hủy phiếu theo IDMES.
  const huyLs = useHuyLichSu({
    goiHuy: (r, ly) => huyPhanLoaiLoi(r.tem_id, ly),
    show,
    coQuyen: can('PHAN_LOAI_LOI'),
    tieuDe: 'Hủy phân loại lỗi',
    moTa: (r) => <>Tem <b>{temCode(r.ma_tem, 16)}</b> · {r.ma_phan || '—'} · sửa {Number(r.sl_kcs_sua) || 0} · hủy {Number(r.sl_kcs_huy) || 0}</>,
    hauQua: 'Phiếu phân loại lỗi bị xóa; tem quay về "Chưa phân loại lỗi" để phân loại lại.',
    nhanNut: 'Hủy phân loại',
    baoXong: (r) => `Đã hủy phân loại lỗi tem ${temCode(r.ma_tem, 16)}`,
    sauKhiHuy: () => load(),
  });

  // Danh mục nạp 1 lần, dùng cho dropdown trong bảng nhập.
  useEffect(() => {
    (async () => {
      try {
        const [a, b] = await Promise.all([listLoaiLoi({ search: '' }), listBienPhap({})]);
        setLoaiLoi(Array.isArray(a.data) ? a.data : (a.data.items || []));
        setBienPhap(b.data || []);
      } catch (e) { show(e.message || 'Không tải được danh mục lỗi / biện pháp', 'error'); }
    })();
  }, [show]);

  const traTem = async (code) => {
    const ma = String(code || '').trim();
    if (!ma) return null;
    setDangTra(true);
    let data = null;
    try {
      const res = await traTemPhanLoai(ma);
      data = res.data;
      setChon(data);
      setMoThem(false); setMaNhap(''); setQuet(false);
    } catch (e) { show(e.message || 'Không tìm thấy tem', 'error'); }
    setDangTra(false);
    return data;
  };

  // QUÉT LIÊN TỤC (27/10/2026, như KCS): con trỏ nằm sẵn ở ô tìm → quét mã tem + Enter ⇒ ô tìm xóa + MỞ NGAY panel phân loại
  //   của tem (con trỏ ở ô mã lỗi, SL sửa điền sẵn = SL hư) → chọn mã lỗi → Enter ⇒ lưu, con trỏ về ô tìm quét tem kế.
  const quetPll = async (giaTri) => {
    const code = String(giaTri || '').trim();
    setSearch(''); setPage(1);
    if (!code) { oTim.datConTro(); return; }
    const data = await traTem(code);
    if (data?.tem) {
      const t = data.tem;
      setVuaQuet({ ma: code, tone: 'ok', chu: `Mở phân loại ${temCode(t.ma_tem, 16)} · ${t.ma_phan || t.ma_hang || ''} · hư ${Number(t.sl_hu) || 0}${biOqcTraVe(t) ? ' · OQC trả về — phân loại lại' : data.phieu ? ' · đã phân loại (sửa lại)' : ''}` });
    } else {
      setVuaQuet({ ma: code, tone: 'loi', chu: 'Không tìm thấy tem để phân loại' });
      oTim.datConTro();
    }
  };
  const sauNhieu = (okIds, loi) => {
    setTich((ds) => ds.filter((x) => !okIds.includes(x.tem_id)));
    load();
    if (!loi.length) {
      show(`Đã phân loại lỗi ${okIds.length} tem`);
      setNhieuOpen(false);
      oTim.datConTro();
    } else {
      show(`Đã lưu ${okIds.length}/${okIds.length + loi.length} tem — lỗi: ${loi.join(', ')}`, 'error');
    }
  };

  // BẢNG "TÍCH TEM" (29/10/2026, như KCS): quét tem CHƯA phân loại; tem đã phân loại thì mở panel từng tem như cũ.
  //   09/11/2026: 1 tem nhiều mã lỗi ngay trong bảng (`nhom` — quét lại tem / ↓ khi còn thiếu ⇒ thêm dòng lỗi cho tem đó),
  //   kiểm tra + lưu theo TEM: 1 lần `luuPhanLoaiLoi` / tem với đủ các dòng (guard sửa + hủy = hư ở BE).
  const optLoi = useMemo(() => loaiLoi.map((l) => ({
    id: l.id, label: `${l.ma_loi} — ${l.ten_loi}`, search: `${l.ma_loi} ${l.ten_loi} ${l.nhom_loi || ''}`,
  })), [loaiLoi]);
  const optBP = useMemo(() => bienPhap.map((b) => ({
    id: b.id, label: b.ten_bien_phap, search: `${b.ma_bien_phap} ${b.ten_bien_phap}`,
  })), [bienPhap]);
  const truongPll = useMemo(() => [
    { k: 'loaiLoiId', label: 'Mã lỗi', kieu: 'chon', options: optLoi, getSearch: (o) => o.search, placeholder: 'Gõ mã lỗi…', minW: 180 },
    { k: 'bienPhapId', label: 'Biện pháp', kieu: 'chon', options: optBP, getSearch: (o) => o.search, placeholder: 'Biện pháp…', minW: 140 },
    { k: 'soLuongSua', label: 'SL sửa' },
    { k: 'soLuongHuy', label: 'SL hủy' },
  ], [optLoi, optBP]);
  const traTemPll = async (code) => {
    const res = await traTemPhanLoai(code);
    const { tem, phieu } = res.data || {};
    if (!tem) return { loi: 'Không tìm thấy tem' };
    if (phieu) {
      return { loi: biOqcTraVe(tem)
        ? `Tem ${temCode(tem.ma_tem, 16)} bị OQC trả về, đã có phiếu cũ — bấm dòng ở khối "OQC trả về" để phân loại thêm`
        : `Tem ${temCode(tem.ma_tem, 16)} đã phân loại — bấm dòng ở danh sách để sửa` };
    }
    if (slHuCua(tem) <= 0) return { loi: `Tem ${temCode(tem.ma_tem, 16)} KCS chưa ghi hư — không có gì để phân loại` };
    return { row: tem };
  };
  const nhomPll = useMemo(() => ({
    danhGia: danhGiaNhom, conLai: conLaiNhom, formTiep,
    luu: (r, fs) => luuPhanLoaiLoi(r.tem_id, { dong: dongLuuNhom(fs), ghiChu: '' }),
  }), []);
  // HÀNG ĐỢI TÍCH TEM (19/11/2026, `useHangDoi`): lưu quá 5 s ⇒ tem còn lại vào hàng đợi máy chủ (1 tem = cả các dòng lỗi).
  const hd = useHangDoi('PHAN_LOAI_LOI', { show, bat: canPll, onXongLo: () => load() });
  const hangDoiPll = hd.hangDoi(({ row, fs }) => ({ temId: row.tem_id, body: { dong: dongLuuNhom(fs || []), ghiChu: '' } }));
  const sauTichTem = (so, loi, _ketIn, soHangDoi = 0) => {
    load();
    const hangDoiChu = soHangDoi ? ` · ${soHangDoi} tem vào hàng đợi — máy chủ lưu dần, xong sẽ báo` : '';
    if (!loi.length) {
      show(`Đã phân loại lỗi ${so} tem${hangDoiChu}`);
      setTichTemOpen(false);
      oTim.datConTro();
    } else {
      show(`Đã lưu ${so}/${so + soHangDoi + loi.length} tem${hangDoiChu} — lỗi: ${loi.join(', ')}`, 'error');
    }
  };

  const doLuu = async ({ dong, ghiChu }) => {
    if (!chon?.tem) return;
    setDangLuu(true);
    try {
      const res = await luuPhanLoaiLoi(chon.tem.tem_id, { dong, ghiChu });
      show(`Đã lưu — sửa ${res.data.tong_sua} · hủy ${res.data.tong_huy}`);
      setChon(null);
      // Ô tìm đang rỗng thì `load` không đổi ⇒ phải tự tải; có mã thì xóa ô cũng kéo `load` chạy lại.
      if (search) { setSearch(''); setPage(1); } else load();
      oTim.datConTro();
    } catch (e) { show(e.message || 'Lưu thất bại', 'error'); }
    setDangLuu(false);
  };

  // ⚠⚠ Màn này phân trang Ở SERVER (20 dòng/trang) ⇒ PHẢI tải hết mọi trang trước khi xuất, nếu không
  //   file Excel chỉ có ĐÚNG TRANG ĐANG XEM mà không báo gì (đúng ca "Excel cụt ở 200 dòng" đã ghi §11.3).
  //   `taiHetTrang` đọc được cả hình dạng `{rows,total}` của endpoint này.
  // ⚠ Mã tem hiện tiền tố **16** = nhãn HÀNG LỖI dán túi sửa, khớp đúng cột trên bảng.
  const doExcel = async () => {
    setDangXuat(true);
    try {
      const { items, thieu, total } = await taiHetTrang((p) => listPhanLoaiLoi({ ngay, search, tinhTrang, ...p }));
      if (thieu) show(`Chỉ tải được ${items.length}/${total} dòng — hãy thu hẹp bằng ngày hoặc ô tìm`, 'error');
      await exportCheckpointExcel({
        cols: [
          { header: 'Giờ KCS', width: 18, center: true,
            value: (r) => (r.tg_kcs ? new Date(r.tg_kcs).toLocaleString('vi-VN') : '') },
          { header: 'Giờ phân loại', width: 20, center: true,
            value: (r) => (r.created_date ? new Date(r.created_date).toLocaleString('vi-VN') : 'Chưa phân loại lỗi') },
          { header: 'OQC trả về', width: 36,
            value: (r) => (biOqcTraVe(r) ? [`Chờ phân loại lại ${Number(r.sl_cho_phan_loai) || 0} pcs`, r.tra_ve?.checklist_list, r.tra_ve?.ly_do].filter(Boolean).join(' — ') : '') },
          ...cotTemChung((r) => temCode(r.ma_tem, 16)),
          { header: 'SL in', width: 12, num: true, value: (r) => (r.so_luong == null ? null : Number(r.so_luong)) },
          { header: 'Đạt', width: 10, num: true, value: (r) => Number(r.sl_kcs_dat) || 0 },
          { header: 'Sửa', width: 10, num: true, value: (r) => Number(r.sl_kcs_sua) || 0 },
          { header: 'Hủy', width: 10, num: true, value: (r) => Number(r.sl_kcs_huy) || 0 },
          { header: 'Lỗi đã phân loại', width: 40, value: (r) => (r.cac_loi == null ? '' : String(r.cac_loi)) },
          { header: 'Người nhập', width: 18, value: (r) => (r.nguoi == null ? '' : String(r.nguoi)) },
        ],
        rows: items,
        title: 'Phân loại lỗi',
        fileName: 'phan-loai-loi',
        moTaLoc: moTaBoLoc({ 'ngày KCS': ngay || 'mọi ngày', 'tình trạng': TEN_TT[tinhTrang] || '', 'tìm kiếm': search }),
      });
    } catch (e) {
      show(e.message || 'Xuất Excel thất bại', 'error');
    } finally {
      setDangXuat(false);
    }
  };

  const columns = [
    ...(canPll ? [{ key: 'sel', selection: true,
      header: <input type="checkbox" aria-label="Chọn tất cả / bỏ tích tất cả" checked={tichHetTrang}
        ref={(el) => { if (el) el.indeterminate = tich.length > 0 && !tichHetTrang; }} onChange={doiTichTrang} />,
      render: (r) => (tichDuoc(r) ? (
        <input type="checkbox" aria-label="Chọn tem" checked={daTich.has(r.tem_id)}
          onClick={(e) => e.stopPropagation()} onChange={() => doiTich(r)} />
      ) : null) }] : []),
    { key: 'tg_kcs', header: 'Giờ KCS', render: (r) => fmtDateTime(r.tg_kcs), width: 130 },
    { key: 'created_date', header: 'Giờ phân loại', width: 150,
      render: (r) => {
        if (biOqcTraVe(r)) {
          const n = Number(r.sl_cho_phan_loai) || 0;
          return (
            <div className="space-y-1">
              <TraVeBadge data={r.tra_ve || 'OQC trả về'} nguon="OQC"
                label={`OQC trả về KCS${n > 0 ? ` ${n.toLocaleString('vi-VN')} pcs` : ''} — phân loại lại`} />
              <TomTatTraVe data={r.tra_ve} />
              {r.created_date && <div className="text-xs text-ink-soft">Phiếu cũ {fmtDateTime(r.created_date)}</div>}
            </div>
          );
        }
        if (r.created_date) return fmtDateTime(r.created_date);
        // Hạn PLL (Lead time V.1 — 8 giờ hành chánh từ KCS; BE quy về `sla_phut` đồng hồ).
        const quaHan = evalSla(r.tg_vao, r.sla_phut, r.canh_bao_truoc_phut).status === 'NGHEN';
        return <Badge tone={quaHan ? 'danger' : 'warning'}>{quaHan ? 'Quá hạn phân loại lỗi' : 'Chưa phân loại lỗi'}</Badge>;
      } },
    {
      key: '_kh_don', header: 'Khách hàng · Đơn hàng',
      render: (r) => (<><div className="text-ink">{r.ten_khach_hang || '—'}</div>
        <div className="text-xs text-ink-soft">{r.ma_don_hang || '—'}</div></>),
    },
    { header: 'Mã hàng', key: 'ma_hang' },
    { header: 'Code phần', key: 'ma_phan' },
    {
      key: '_mau_kich', header: 'Màu · Kích',
      render: (r) => (<><div className="text-ink">{r.mau_vai || '—'}</div>
        <div className="text-xs text-ink-soft">{r.kich_vai || '—'} / {r.kich_phim || '—'}</div></>),
    },
    { header: 'Chuyền', key: 'ten_chuyen' },
    // ⚠ Hiện mã tem với TIỀN TỐ 16 = nhãn HÀNG LỖI dán túi sửa — đúng cái nhãn người phân loại đang
    //   cầm trên tay. DB lưu mã gốc tiền tố 15 (KCS đạt); chỉ đổi phần HIỂN THỊ, `traTem` vẫn gửi
    //   `r.ma_tem` gốc (backend quy mọi công đoạn về mã gốc bằng `baseMaTem`).
    { key: '_ma_tem', header: 'Mã tem', render: (r) => (
      <div><span className="font-mono text-xs">{temCode(r.ma_tem, 16)}</span><CongDoanDuoiTem r={r} /></div>) },
    { key: '_sl_in', header: 'SL in', render: (r) => Number(r.so_luong || 0).toLocaleString('vi-VN'), center: true },
    { key: '_dat', header: 'Đạt', render: (r) => <span className="text-emerald-600">{Number(r.sl_kcs_dat || 0)}</span>, center: true },
    { key: '_sua', header: 'Sửa', render: (r) => <span className="text-amber-600">{Number(r.sl_kcs_sua || 0)}</span>, center: true },
    { key: '_huy', header: 'Hủy', render: (r) => <span className="text-danger">{Number(r.sl_kcs_huy || 0)}</span>, center: true },
    { key: '_cac_loi', header: 'Lỗi đã phân loại', render: (r) => <span className="text-xs text-ink-soft">{r.cac_loi || '—'}</span> },
    { header: 'Người nhập', key: 'nguoi' },
    // Tem đã xác nhận Sửa (còn hiệu lực) ⇒ không hủy phân loại — phải hủy xác nhận Sửa trước (BE 409 DA_XAC_NHAN_SUA).
    ...huyLs.taoCot((r) => !!(r.co_phieu ?? r.da_phan_loai) && !!r.tem_id && !(Number(r.sl_da_xac_nhan_sua) > 0)),
  ];
  // Tem bị OQC trả về lên khối riêng trên đầu (như KCS / Sửa), rời bảng chính.
  const traVeRows = rows.filter(biOqcTraVe);
  const viewRows = rows.filter((r) => !biOqcTraVe(r));

  return (
    <div>
      <Toolbar
        title="Phân loại lỗi" subtitle="Tem đã KCS có hàng hư — chia SL hư thành sửa / hủy theo từng loại lỗi và biện pháp xử lý"
        search={search} onSearch={(v) => { setSearch(v); setPage(1); }}
        searchPlaceholder="Quét mã tem rồi Enter để mở phân loại — gõ để tìm..." searchRef={oTim.ref}
        onSearchEnter={canPll ? quetPll : undefined}
      >
        {canPll && <Button icon="barcode" onClick={() => setTichTemOpen(true)}>Tích tem</Button>}
        {canPll && <HangDoiNut hd={hd} loai="PHAN_LOAI_LOI" />}
        {canPll && tich.length > 0 && (
          <Button icon="check-circle" onClick={() => setNhieuOpen(true)}>Phân loại ({tich.length})</Button>
        )}
        {tich.length > 0 && <Button chiXemOk variant="ghost" icon="x" onClick={() => setTich([])}>Bỏ tích</Button>}
        <NgayInput value={ngay} onChange={(e) => { setNgay(e.target.value); setPage(1); }}
          className="h-11 rounded-input border border-line bg-surface px-3 text-sm outline-none focus:border-primary" />
        {ngay && <Button variant="ghost" onClick={() => { setNgay(''); setPage(1); }}>Mọi ngày</Button>}
        {/* Ô tìm là mã tem ⇒ backend bỏ lọc ngày (20/11/2026) — nhãn 15 · 16 · 17 đều ra tem gốc. */}
        {ngay && /^\d{9,12}$/.test(String(search || '').trim()) && (
          <span className="text-xs text-primary">Đang tìm mã tem ở mọi ngày</span>
        )}
        <TraVeListButton onClick={() => setTraVeOpen(true)} />
        <Button chiXemOk variant="secondary" icon="download" onClick={doExcel}
          loading={dangXuat} disabled={!total}>Excel ({total})</Button>
        <Button icon="plus" onClick={() => { setMoThem(true); setMaNhap(''); }}>Thêm</Button>
      </Toolbar>
      <VuaQuet ket={vuaQuet} className="mb-3" />

      <ChipTabs tabs={TT_TABS} value={tinhTrang} counts={dem}
        onChange={(v) => { setTinhTrang(v); setPage(1); }} />
      <KhoiTraVeTrenDau tieuDe="OQC trả về KCS — phân loại lại" so={traVeRows.length}>
        <DataTable columns={cotKhoiTraVe(columns)} rows={traVeRows} pageSize={0}
          onRowClick={(r) => traTem(r.ma_tem)} rowClassName={() => 'bg-amber-50/60 dark:bg-amber-950/20'} />
      </KhoiTraVeTrenDau>
      <DataTable columns={columns} rows={viewRows} loading={loading} pageSize={0}
        onRowClick={(r) => traTem(r.ma_tem)}
        rowClassName={(r) => (r.da_phan_loai ? ''
          : evalSla(r.tg_vao, r.sla_phut, r.canh_bao_truoc_phut).status === 'NGHEN' ? slaRowClass('NGHEN')
            : 'bg-amber-50/60 dark:bg-amber-950/20')}
        emptyText={/^\d{9,12}$/.test(String(search || '').trim()) ? 'Không có tem nào khớp mã này (đã tìm mọi ngày)'
          : ngay ? 'Không có tem nào KCS có hàng hư trong ngày này' : 'Chưa có dữ liệu'} />
      <Pagination page={page} total={total} totalPages={Math.ceil(total / 20)} onPage={setPage} />

      {/* ── Modal THÊM: quét mã vạch hoặc gõ mã ─────────────────────────── */}
      <Modal open={moThem} onClose={() => setMoThem(false)} title="Thêm phân loại lỗi — quét hoặc nhập mã tem"
        footer={<>
          <Button chiXemOk variant="ghost" onClick={() => setMoThem(false)}>Hủy</Button>
          <Button icon="search" loading={dangTra} disabled={!maNhap.trim()} onClick={() => traTem(maNhap)}>Tìm tem</Button>
        </>}>
        <div className="space-y-3">
          <Button variant="secondary" icon="scan-line" className="w-full" onClick={() => setQuet(true)}>
            Quét mã vạch / QR bằng camera
          </Button>
          <div className="text-center text-xs text-ink-soft">— hoặc —</div>
          <div>
            <div className="mb-1 text-xs font-medium text-ink">Nhập mã tem (đầu đọc USB cũng gõ vào đây)</div>
            <input autoFocus className={O_MA} value={maNhap} placeholder="vd 152608057689"
              onChange={(e) => setMaNhap(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); traTem(maNhap); } }} />
            <p className="mt-1 text-xs text-ink-soft">
              Quét nhãn công đoạn nào cũng được (<b>13/15/16/17…</b>) — hệ thống tự quy về mã tem gốc.
            </p>
          </div>
        </div>
      </Modal>

      <QrScanner open={quet} onClose={() => setQuet(false)} title="Quét mã tem"
        onResult={(text) => { setQuet(false); traTem(text); }} />

      <PhanLoaiLoiPanel
        open={!!chon} onClose={() => { setChon(null); oTim.datConTro(); }} data={chon}
        loaiLoi={loaiLoi} bienPhap={bienPhap} onLuu={doLuu} dangLuu={dangLuu} />
      <PhanLoaiNhieuModal open={nhieuOpen} rows={tich} loaiLoi={loaiLoi} bienPhap={bienPhap}
        onClose={() => { setNhieuOpen(false); oTim.datConTro(); }} onXong={sauNhieu} show={show} />
      <TichTemNhapModal open={tichTemOpen} onClose={() => { setTichTemOpen(false); oTim.datConTro(); }}
        title="Tích tem — phân loại lỗi nhiều tem" nhanXacNhan="Lưu phân loại" show={show}
        traMa={traTemPll} khoaDong={(r) => r.tem_id} maHien={(r) => temCode(r.ma_tem, 16)}
        soCan={slHuCua} nhanSoCan="SL hư" truong={truongPll} formMoi={formPllMoi} danhGia={danhGiaPll}
        nhom={nhomPll} onXong={sauTichTem} hangDoi={hangDoiPll}
        phuTro={(p) => <ChungPll optLoi={optLoi} optBP={optBP} {...p} />} />

      <TraVeListModal open={traVeOpen} onClose={() => setTraVeOpen(false)}
        tenMan="Phân loại lỗi" loais={TRA_VE_THEO_MAN.SX_PHAN_LOAI_LOI} tenFile="tra-ve-phan-loai-loi" />
      {huyLs.modal}
      <Toast toast={toast} />
    </div>
  );
}
