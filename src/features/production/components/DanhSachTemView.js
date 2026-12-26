import { useCallback, useEffect, useState } from 'react';
import Toolbar from '../../../components/common/Toolbar';
import Badge from '../../../components/common/Badge';
import Button from '../../../components/common/Button';
import DataTable from '../../../components/common/DataTable';
import SidePanel from '../../../components/common/SidePanel';
import Pagination from '../../../components/common/Pagination';
import Spinner from '../../../components/common/Spinner';
import Toast from '../../../components/common/Toast';
import { Input, Select, Field, Textarea } from '../../../components/common/controls';
import Modal from '../../../components/common/Modal';
import TimeSelect from '../../../components/common/TimeSelect';
import ChuyenPicker from '../../../components/common/ChuyenPicker';
import { listChuyen, getVaiTem, suaTem, reprintTem, getTemLabel, listToIn, datKhoaTem, huyLaiErpTem, moLaiKcsCongDoan } from '../../../services/productionService';
import { listUserOptions } from '../../../services/userService';
import SearchableSelect from '../../../components/common/SearchableSelect';
import NhieuNguoiSelect, { tenMsnv } from '../../../components/common/NhieuNguoiSelect';
import { loiMaNhanVien } from '../../../utils/maNhanVien';
import FieldFilters, { FilterToggle } from '../../../components/common/FieldFilters';
import DateRangePicker from '../../../components/common/DateRangePicker';
import { CA_LOC } from '../../../utils/caLoc';
import { GOI_Y_SO_LUONG, loiLocSoLuong, soLuongGui } from '../../../utils/locSoLuong';
import { LOAI_TABS, locSiSoTheoChip } from '../../../utils/khuChuyen';
import useToast from '../../../hooks/useToast';
import useHuyLichSu from '../../../hooks/useHuyLichSu';
import usePermissions from '../../../hooks/usePermissions';
import Icon from '../../../components/common/Icon';
import { fmtNum, fmtDateTime, temCode, ngayLocalISO } from '../../../utils/format';
import exportCheckpointExcel, { cotTemChung, moTaBoLoc } from '../../../utils/exportCheckpointExcel';
import taiHetTrang, { LIMIT_TAI_LON } from '../../../utils/taiHetTrang';
import HuyLyDoModal from '../../../components/common/HuyLyDoModal';
import TemInPreview from './TemInPreview';
import printTemLabel, { toTemSanXuat, toTemGiaCongVe, moSanCuaSoIn, dongCuaSoIn } from '../utils/printTemLabel';
import CodePhanCongDoan from '../../../components/common/CodePhanCongDoan';
import { laKieng, chuanGd, GD_IN, LUONG_3CD } from '../../../utils/luongSanXuat';

// ══════════════════════════════════════════════════════════════════════════════════════════════
// DANH SÁCH TEM ĐÃ IN — view DÙNG CHUNG cho 2 trang (nhiệm vụ #8, phiên 04-05/09/2026):
//   · *Sản xuất › Danh sách tem in*        → tem sản xuất (nhãn 15/16), quyền PROD_RUN/PROD_MONITOR
//   · *Kế hoạch › Danh sách tem gia công*  → tem 13 "TH VỀ",            quyền RELEASE1/RELEASE2
// Mục đích: XEM thông tin tem mà KHÔNG phải in ra giấy.
//
// ⚠ 2 trang chỉ khác NGUỒN (route + quyền) và vài cột ⇒ viết 1 lần ở đây, đừng chép ra 2 bản: sửa
//   bộ lọc/cột một bên rồi quên bên kia là 2 màn lệch nhau (đúng họ lỗi đã ghi ở §8 CLAUDE.md).
// ⚠ `laGiaCong` KHÔNG gửi lên server — nó do ROUTE quyết định (mỗi module 1 route + 1 quyền riêng),
//   ở đây chỉ dùng để chọn BỘ CỘT. Xem `production.service.listTemDaIn`.
// ══════════════════════════════════════════════════════════════════════════════════════════════

// Ngày chứng từ hiển thị dd/mm/yyyy (`ngay_ct_hien` 'YYYY-MM-DD', thiếu thì ngày CT đã gửi ERP).
const ngayCtHien = (r) => { const v = r.ngay_ct_hien || r.ngay_ct; return v ? String(v).slice(0, 10).split('-').reverse().join('/') : ''; };

const LIMIT = 20;

// Ô lọc dạng CHỮ — khớp đúng tên khóa backend nhận (`production.controller.dsTemDaIn`).
// ⚠ Lọc chạy Ở SERVER (danh sách tem rất lớn, phân trang server) ⇒ đừng đổi sang `filterRows`
//   client-side: nó chỉ lọc được TRANG ĐANG XEM.
const FIELDS_CHUNG = [
  { key: 'maTem', label: 'Mã tem' },
  // SL IN (06/11/2026, người dùng yêu cầu) — `500` · `100-500` · `>500`… (`utils/locSoLuong.js`, gương backend); gõ sai
  //   dạng ⇒ báo đỏ dưới ô và KHÔNG gửi lên (`thamSoLoc`).
  { key: 'soLuong', label: 'SL in', placeholder: GOI_Y_SO_LUONG, kiem: loiLocSoLuong },
  { key: 'khach', label: 'Khách hàng' },
  { key: 'don', label: 'Đơn hàng' },
  { key: 'maHang', label: 'Mã hàng' },
  { key: 'codePhan', label: 'Code phần' },
  // 27/10/2026 (người dùng: "thêm bộ lọc ở danh sách tem in")
  { key: 'mauVai', label: 'Màu vải' },
  { key: 'kichVai', label: 'Kích vải' },
  { key: 'kichPhim', label: 'Kích phim' },
  { key: 'maLenh', label: 'Mã đợt SX' },
  { key: 'nhaGiaCong', label: 'Nhà gia công' },
];
const FIELD_CHUYEN = { key: 'chuyen', label: 'Chuyền' };
const FIELD_MA_LO = { key: 'maLo', label: 'Mã lô' }; // mig 114 — chỉ tem sản xuất
// Mã ngày ca (14/10/2026) — gõ 1 phần cũng được: `261013` (cả ngày) · `261013D2` (đúng ca) · `D2` (mọi ngày ca D2).
const FIELD_MA_NGAY_CA = { key: 'maNgayCa', label: 'Mã ngày ca' };

// Tem còn HỦY được: chưa qua kiểm (gương guard backend `production.service.cancelPrintTem` — cùng luật nút Hủy ở
// "Tem đã in" của RunPanel). `da_kiem` + `mo_lai_duoc` do backend `listTemDaIn` tính.
const TEM_CHUA_KIEM = ['IN', 'DANG_PHOI', 'DA_KHO', 'CHO_CD_SAU'];
// KHU CHUYỀN (26/10/2026) — cùng dải chip `LOAI_TABS` (Bàn · khu A/B · Mẫu · … · Máy · Ép · Logo), bỏ Gia công (trang
//   tem sản xuất). Gửi lên server như dải Theo dõi (`locSiSoTheoChip`: chip loại ⇒ `loaiChuyen`, chip khu ⇒ `maChuyen`).
const KHU_LOC = LOAI_TABS.filter((t) => t.v && t.v !== 'GIA_CONG');
const thamSoLoc = (filters) => {
  const { khu, soLuong, ...con } = filters;
  const sl = soLuongGui(soLuong);
  return { ...con, ...(sl ? { soLuong: sl } : {}), ...locSiSoTheoChip(khu || '') };
};
const temHuyDuoc = (r) => TEM_CHUA_KIEM.includes(r.trang_thai) && !r.da_kiem;
// KHÓA TEM (17/11/2026): tem in quá 48 giờ ⇒ `da_khoa` (backend tính theo giờ DB + công tắc "Khóa tem sau 2 ngày" ở Cài đặt
//   tính năng) — chỉ admin ('*') còn Sửa · Hủy · Mở lại · sửa vải hủy/thiếu. Ở đây chỉ ẩn nút; chốt chặn thật ở backend
//   (`utils/khoaTem.js`, 403 TEM_DA_KHOA). In lại tờ tem vẫn mở.
// 18/11/2026 — KHÓA / MỞ KHÓA TAY THEO TỪNG TEM (chỉ admin, nút ở cột thao tác): `khoa_tay` = lần bấm mới nhất
//   { hd: 'KHOA_TEM' | 'MO_KHOA_TEM', luc, boi, ly_do } — thắng khóa tự động. 02/12/2026: mở khóa chỉ hiệu lực 1 ngày rồi TỰ
//   KHÓA LẠI (`khoa_luc` = mốc tự khóa lại do backend tính — `utils/khoaTem.js`).
const khoaTayCua = (r) => (r.khoa_tay && r.khoa_tay.hd ? r.khoa_tay : null);
const vetTay = (k) => `admin ${k.boi || '?'}${k.luc ? ` lúc ${fmtDateTime(k.luc)}` : ''}${k.ly_do ? ` (${k.ly_do})` : ''}`;
const NHAN_KHOA = (r) => {
  const k = khoaTayCua(r);
  if (k && k.hd === 'KHOA_TEM') return `Tem bị khóa bởi ${vetTay(k)} — chỉ admin mới sửa / hủy / mở lại`;
  if (k && k.hd === 'MO_KHOA_TEM') {
    return `Tem được mở khóa bởi ${vetTay(k)}, quá 1 ngày nên đã tự khóa lại${r.khoa_luc ? ` từ ${fmtDateTime(r.khoa_luc)}` : ''} — chỉ admin mới sửa / hủy / mở lại`;
  }
  return `Tem in quá 2 ngày nên đã khóa${r.khoa_luc ? ` từ ${fmtDateTime(r.khoa_luc)}` : ''} — chỉ admin mới sửa / hủy / mở lại`;
};
const NHAN_MO_KHOA = (r) => `Tem được mở khóa bởi ${vetTay(khoaTayCua(r))} — ai có quyền sản xuất cũng sửa / hủy được tới ${r.khoa_luc ? fmtDateTime(r.khoa_luc) : 'khi tự khóa lại'} (mở khóa hiệu lực 1 ngày rồi tự khóa lại)`;
function DauKhoa({ r }) {
  if (r.da_khoa) {
    return (
      <span className="inline-flex text-ink-soft" title={NHAN_KHOA(r)} aria-label="Tem đã khóa">
        <Icon name="lock" size={13} />
      </span>
    );
  }
  if (khoaTayCua(r)?.hd !== 'MO_KHOA_TEM') return null;
  return (
    <span className="inline-flex text-success" title={NHAN_MO_KHOA(r)} aria-label="Tem đã được admin mở khóa">
      <Icon name="lock-open" size={13} />
    </span>
  );
}
// HỦY NHIỀU TEM (21/10/2026, người dùng yêu cầu): tối đa mỗi lượt — mỗi tem 1 lần gọi route hủy (transaction riêng +
//   báo ERP riêng), chạy tuần tự.
const TOI_DA_HUY = 100;
// Tiêu đề nút "Mở lại KCS": vì sao tem bị ẩn (lý do gần nhất từ BE `an_kcs_ly_do`).
const tieuDeAnKcs = (r) => {
  const l = r.an_kcs_ly_do || {};
  // 07–08/12/2026: kiếng ủi chỉ KCS tem ép — vết `nguon` CONG_DOAN_DAU (lúc in) / script dọn tồn.
  // 11/12/2026: tem BTP trước không KCS, chỉ tem BTP cuối — vết `nguon` BTP_TRUOC (lúc in) / script dọn tồn.
  const boi = l.nguon === 'BTP_TRUOC' || /btp_truoc/.test(l.nguon || '') ? ' — tem BTP trước, chỉ kiểm tem BTP cuối'
    : /ep_co_in_thuong/i.test(l.nguon || '') ? ' — tem ép (kiếng ủi có In thường), chỉ kiểm tem In thường'
    : l.nguon === 'CONG_DOAN_DAU' || /cong_doan_dau/.test(l.nguon || '') ? ' — tem in kiếng (kiếng ủi), chỉ tem ép đi KCS'
    : l.boi_ma_tem ? ` — tem ${l.boi_ma_tem}${l.cong_doan_boi ? ` (${l.cong_doan_boi === 'EP_UI' ? 'công đoạn ép' : 'công đoạn in'})` : ''} đã KCS cùng đợt vải` : '';
  return `Tem đang ẩn khỏi KCS${boi}. Bấm để mở lại cho tem vào KCS.`;
};
const MA_HIEN_TOI_DA = 12; // số mã tem liệt kê trong hộp xác nhận, dư thì "… và N tem khác"

// Trạng thái tem: IN → DANG_PHOI → DA_KHO → CHO_SUA/CHO_OQC/LOAI → OQC_DAT → DA_GIAO; HUY.
// Export dùng chung với modal "Tem của tôi" (`TemCuaToiModal`, màn Xác nhận chạy).
export const TT = {
  IN: ['Đã in', 'default'],
  DANG_PHOI: ['Đang phơi', 'info'],
  DA_KHO: ['Đã khô', 'info'],
  // Phần in 2 công đoạn (06/12/2026): tem khô xong mà cùng đợt vải đã được KCS ở công đoạn kia ⇒ ẩn khỏi KCS (admin mở lại được).
  CHO_CD_SAU: ['Ẩn — kiểm ở công đoạn kia', 'info'],
  CHO_SUA: ['Chờ sửa', 'warning'],
  CHO_OQC: ['Chờ OQC', 'warning'],
  LOAI: ['Loại', 'danger'],
  // Tem gốc đã tách hết hàng sang tem 17 (giao trước + chốt, hoặc sửa đạt) — hàng đi tiếp trên tem 17 (18/11/2026).
  DA_TACH: ['Đã tách tem 17', 'default'],
  OQC_DAT: ['OQC đạt', 'success'],
  DA_GIAO: ['Đã giao', 'success'],
  HUY: ['Đã hủy', 'danger'],
};
export const ttBadge = (v) => {
  const [ten, tone] = TT[v] || [v || '—', 'default'];
  return <Badge tone={tone}>{ten}</Badge>;
};

const chu = (v) => (v == null || v === '' ? '—' : v);

// TRẠNG THÁI TÁCH THEO NHÃN (30/11/2026 — BE `utils/trangThaiNhanTem.js` trả `nhan_tt`): `trang_thai` chỉ là công đoạn kém
//   tiến độ nhất (tem 1.155 chờ OQC + 45 chờ sửa vẫn "Chờ sửa") ⇒ mỗi nhãn 1 hàng: 15 (hàng KCS đạt) · 16 (hàng lỗi) · từng
//   tem 17 (NGUYÊN barcode + giao trước / sửa đạt). Rê chuột ⇒ trạng thái tổng của tem (cột Excel vẫn là trạng thái tổng).
// 01/12/2026 (người dùng: "cột trạng thái hiển thị xấu quá… MÃ TEM chỉ là tem 15, có tem 16, 17 thì dòng đó dài ra"): bảng chỉ
//   còn dòng tem 15 (BE bỏ dòng tem 17 riêng) ⇒ ô này là 1 bảng con: mỗi nhãn 1 hàng, cột trái cố định = nhãn (15 chỉ ghi
//   "Tem 15" vì mã đã ở cột Mã tem; 16/17 hiện NGUYÊN mã, 2 số đầu tô màu) + ghi chú loại tem 17, cột phải = các badge.
const MAU_NHAN = {
  15: 'bg-surface-muted text-ink',
  16: 'bg-amber-100 text-amber-800',
  17: 'bg-primary/10 text-primary',
};
function NhanTem({ l }) {
  const ma = String(l.ma || '');
  return (
    <div className="w-[118px] shrink-0">
      {l.nhan === '15' || !/^\d{12}$/.test(ma) ? (
        <span className={`inline-block rounded px-1.5 py-0.5 text-[11px] font-semibold ${MAU_NHAN[l.nhan] || MAU_NHAN[15]}`}>
          Tem {l.nhan}
        </span>
      ) : (
        <span className="whitespace-nowrap font-mono text-xs text-ink">
          <span className={`rounded px-1 font-semibold ${MAU_NHAN[l.nhan] || ''}`}>{ma.slice(0, 2)}</span>{ma.slice(2)}
        </span>
      )}
      {l.loai && (
        <div className="mt-0.5 whitespace-nowrap text-[11px] text-ink-soft">
          {l.loai}{l.sl ? ` · ${fmtNum(l.sl)}` : ''}
        </div>
      )}
    </div>
  );
}
function TrangThaiNhan({ ds, tong }) {
  return (
    <div className="min-w-[300px] divide-y divide-line" title={`Trạng thái tổng của tem: ${(TT[tong] || [tong])[0]}`}>
      {ds.map((l, i) => (
        // eslint-disable-next-line react/no-array-index-key
        <div key={`${l.nhan}-${l.ma}-${i}`} className="flex items-start gap-2 py-1 first:pt-0 last:pb-0">
          <NhanTem l={l} />
          <div className="flex min-w-0 flex-1 flex-wrap gap-1">
            {l.ds.length
              ? l.ds.map((d) => <Badge key={d.ten} tone={d.tone}>{d.ten} {fmtNum(d.so)}</Badge>)
              : <span className="text-[11px] text-ink-soft">—</span>}
          </div>
        </div>
      ))}
    </div>
  );
}

// ⚠⚠ MÃ TEM HIỆN THEO ĐÚNG NHÃN NGƯỜI DÙNG ĐANG CẦM, không phải mã thô trong DB (cùng luật đã áp ở
// trang *Phân loại lỗi* — ở đó hiện tiền tố `16` vì người phân loại cầm nhãn túi sửa).
//   · tem GIA CÔNG: từ 06/09/2026 mã `13…` do ERP cấp riêng (`/barcode-tem-13`) và lưu THẲNG vào DB
//     ⇒ `temCode(ma,13)` thành no-op, hiện đúng mã. Tem CŨ lưu mã gốc `15…` mà nhãn "TH VỀ" in ra
//     `13…` ⇒ vẫn phải ghép tiền tố, nếu không người soi nhãn `13` thấy bảng hiện `15` sẽ tưởng mất
//     tem (SidePanel hiện thêm dòng "Mã gốc (DB)" đúng cho nhóm cũ này).
//   · tem SẢN XUẤT: nhãn TRÁI (phiếu giao hàng) đã đúng `15…` = mã gốc ⇒ hiện thẳng. Nhãn PHẢI là
//     `16…`; gõ mã đó vào ô lọc vẫn ra vì backend `timTem()` bỏ 2 số đầu rồi mới khớp.
const maHienThi = (r, laGiaCong) => (laGiaCong ? temCode(r.ma_tem, 13) : r.ma_tem);
// 2 dòng trong 1 ô (khuôn chung của các màn tem/lệnh: gộp Khách·Đơn, Màu·Kích).
const HaiDong = ({ tren, duoi }) => (
  <div className="min-w-0">
    <div className="truncate font-medium text-ink">{chu(tren)}</div>
    <div className="truncate text-xs text-ink-soft">{chu(duoi)}</div>
  </div>
);

// KIẾNG CỦA TEM (06/12/2026, người dùng: "badge In kiếng ở Danh sách tem in hiện tên + hệ số kiếng") — tem công đoạn IN của
//   phần in kiếng (kiếng ủi `IN_KIENG` · in kiếng 1 công đoạn `KIENG_KHONG_EP`) hoặc tem đã mang loại kiếng: 3 ô thư ký nhập lúc
//   in (BE `listTemDaIn`: `ma_kieng` · `ten_kieng` · `he_so_kieng` · `so_luong_kieng`). Rê chuột ⇒ title, bấm ⇒ mở/đóng khung.
//   Kiếng ủi + In thường (`KIENG_EP_IN`): tem In thường KHÔNG phải tem kiếng — chỉ tem đã mang loại kiếng / dòng `in_kieng`.
const laTemKieng = (r) => !!r && (r.loai_kieng_id || (laKieng(r.luong_sx) && chuanGd(r.giai_doan) === GD_IN
  && (r.luong_sx !== LUONG_3CD || r.in_kieng === true)));
const coSo = (v) => v != null && v !== '';
const dongKieng = (r) => (r.loai_kieng_id || coSo(r.he_so_kieng) || coSo(r.so_luong_kieng)
  ? [
    ['Loại kiếng', r.ma_kieng ? `${r.ma_kieng}${r.ten_kieng ? ` — ${r.ten_kieng}` : ''}` : '—'],
    ['SL kiếng', coSo(r.so_luong_kieng) ? fmtNum(r.so_luong_kieng) : '—'],
    ['Hệ số kiếng', coSo(r.he_so_kieng) ? fmtNum(r.he_so_kieng) : '—'],
  ]
  : null);
// BE bản cũ (trước 06/12) không trả 3 trường kiếng ⇒ KHÔNG được kết luận "chưa nhập" (tem thật đã có kiếng) — chỉ hiện badge.
const coDuLieuKieng = (r) => 'loai_kieng_id' in r || 'he_so_kieng' in r || 'so_luong_kieng' in r;
const tieuDeKieng = (r) => {
  const ds = dongKieng(r);
  if (!ds && !coDuLieuKieng(r)) return 'In kiếng (máy chủ chưa trả thông tin kiếng)';
  return ds ? ds.map(([k, v]) => `${k}: ${v}`).join('\n') : 'Chưa nhập kiếng';
};
function KiengTemBadge({ r }) {
  const [mo, setMo] = useState(false);
  if (!laTemKieng(r)) return null;
  const ds = dongKieng(r);
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button type="button" title={tieuDeKieng(r)}
        onClick={(e) => { e.stopPropagation(); setMo((x) => !x); }}
        className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700 ring-1 ring-violet-200 hover:bg-violet-100 dark:bg-violet-950/50 dark:text-violet-300 dark:ring-violet-900">
        In kiếng
        {!ds && coDuLieuKieng(r) && <span className="font-normal text-warning">· chưa nhập</span>}
      </button>
      {/* Tên + hệ số kiếng hiện THẲNG trên bảng (07/12/2026, người dùng: "chỗ in kiếng vẫn chưa thấy tên với hệ số kiếng"). */}
      {ds && !mo && (
        <span className="max-w-[220px] truncate text-[11px] leading-4 text-ink-soft" title={tieuDeKieng(r)}>
          <span className="font-medium text-ink">{r.ten_kieng || r.ma_kieng || '—'}</span>
          {coSo(r.he_so_kieng) && <> · HS <span className="font-medium text-ink">{fmtNum(r.he_so_kieng)}</span></>}
        </span>
      )}
      {mo && (
        <span className="rounded-control border border-violet-200 bg-white px-2 py-1 text-[11px] leading-5 text-ink shadow-sm dark:border-violet-900 dark:bg-surface"
          onClick={(e) => e.stopPropagation()} role="presentation">
          {ds ? ds.map(([k, v]) => (
            <span key={k} className="block whitespace-nowrap"><span className="text-ink-soft">{k}:</span> <span className="font-medium">{v}</span></span>
          )) : <span className="text-warning">{tieuDeKieng(r)}</span>}
        </span>
      )}
    </span>
  );
}

// Một ô thông tin trong SidePanel.
// `xuongDong` (03/12/2026, người dùng: "chỗ tên cho nó xuống dòng coi cho rõ tất cả danh sách") ⇒ không cắt "…", chữ dài tự xuống dòng.
const O = ({ nhan, children, xuongDong = false, className = '' }) => (
  <div className={`min-w-0 ${className}`}>
    <div className="text-xs text-ink-soft">{nhan}</div>
    <div className={`${xuongDong ? 'whitespace-normal break-words' : 'truncate'} text-sm font-medium text-ink`}>{children}</div>
  </div>
);
// Danh sách tên "A, B, C" ⇒ mỗi người 1 dòng (thợ in thường 3–6 người).
const DsTen = ({ v }) => {
  const ds = String(v || '').split(/\s*[,;]\s*/).filter(Boolean);
  if (!ds.length) return '—';
  return ds.map((x, i) => <div key={`${x}-${i}`}>{x}</div>);
};

// ─── DỮ LIỆU NHÃN CHO KHUNG XEM TRƯỚC ─────────────────────────────────────────
// Nguồn TỐT NHẤT là `GET /production/tem/:id/label` (`layNhan`) — CHÍNH nguồn mà nút In dùng. Trang
// gia công không gọi được route đó (quyền `PROD_RUN`), nên lùi về dựng từ chính hàng của bảng.
// ⚠ Hàng của bảng đã mang gần đủ trường nhãn (khách/đơn/mã hàng/màu/kích/SLĐH/chuyền/SL in) — chỗ
//   thiếu là mấy trường chỉ có lúc IN THẬT (giờ phơi, phân công, và 5 trường nhóm "Gia công" ghép ở
//   `GiaCongPage.buildVeLabel`). Khung xem trước để trống chúng, KHÔNG bịa số.
const nhanTuHang = (t) => ({
  ma_tem: t.ma_tem,
  so_luong: t.so_luong,
  created_date: t.created_date,
  ma_lenh_san_xuat: t.ma_lenh_san_xuat,
  ten_khach_hang: t.ten_khach_hang,
  ma_don_hang: t.ma_don_hang,
  ma_hang: t.ma_hang,
  ma_phan: t.ma_phan,
  mau_vai: t.mau_vai,
  kich_vai: t.kich_vai,
  kich_phim: t.kich_phim,
  so_luong_don_hang: t.so_luong_don_hang,
  ma_chuyen: t.ma_chuyen,
  ten_chuyen: t.ten_chuyen,
  nha_gia_cong: t.nha_gia_cong,
  gc_mau_vai: t.gc_mau_vai,
  ma_ngay_ca: t.ma_ngay_ca,
  ma_lo: t.ma_lo,
  gio_sx_bd: t.gio_sx_bd,
  gio_sx_kt: t.gio_sx_kt,
  nguoi_in: t.nguoi_in,
  trang_thai: t.trang_thai,
  // Tem 13 dựng từ dữ liệu LỆNH lúc nhận hàng về; ở đây chỉ suy được 2 mốc chắc chắn đúng.
  tg_nhan: t.created_date,
  nguoi_nhan: t.nguoi_in,
});

// Sổ cái số lượng của tem (§11.4 DATABASE.md) — 1 tem kiểm/giao NHIỀU LẦN TỪNG PHẦN nên các cột
// này mới là số thật, `trang_thai` chỉ là công đoạn kém tiến độ nhất.
const SO_CAI = [
  ['KCS đạt', 'sl_kcs_dat'], ['KCS chuyển sửa', 'sl_kcs_sua'], ['KCS hủy', 'sl_kcs_huy'],
  ['Sửa đạt', 'sl_sua_dat'], ['Sửa hủy', 'sl_sua_huy'],
  ['OQC đạt', 'sl_oqc_dat'], ['Đã giao', 'sl_da_giao'], ['Chênh lệch', 'sl_chenh_lech'],
];

// `huyTem(temId, lyDo)` / `moLaiTem(temId, lyDo)` (14/10/2026, chỉ trang Sản xuất truyền, kèm `coQuyenHuy`): nút
//   "Hủy" ở dòng tem chưa kiểm · "Mở lại" ở tem đã hủy mở lại được — lý do bắt buộc; backend hủy rồi báo ERP theo IDMES.
export default function DanhSachTemView({
  title, subtitle, fetcher, laGiaCong = false, layNhan = null, huyTem = null, moLaiTem = null, coQuyenHuy = false,
}) {
  const { toast, show } = useToast();
  const { permissions } = usePermissions();
  const laAdmin = permissions.includes('*');
  // Tem đã khóa với NGƯỜI ĐANG XEM (admin luôn mở) ⇒ ẩn Sửa / Hủy / Mở lại + ô tích hủy nhiều.
  const khoaVoiToi = (r) => !!r.da_khoa && !laAdmin;
  const huyDuoc = (r) => temHuyDuoc(r) && !khoaVoiToi(r);
  // Nút Khóa / Mở khóa từng tem (18/11/2026) — chỉ admin; `dangKhoa` = id tem đang gửi (chặn bấm đôi).
  const [dangKhoa, setDangKhoa] = useState(null);

  const [search, setSearch] = useState('');
  // Trang Sản xuất mở sẵn NGÀY IN TEM = HÔM NAY (29/10/2026, người dùng: "phân trang tới số lớn rồi, cho hiện theo ngày in
  //   tem lúc mới vào") — Xóa lọc / xóa ô ngày ⇒ mọi ngày như cũ. Trang tem gia công giữ không lọc ngày (hàng về muộn).
  const [filters, setFilters] = useState(() => {
    if (laGiaCong) return {};
    const homNay = ngayLocalISO(new Date());
    return { ngayTu: homNay, ngayDen: homNay };
  });
  const [showFilter, setShowFilter] = useState(false);
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [tem, setTem] = useState(null);         // hàng đang mở SidePanel
  const [dangXuat, setDangXuat] = useState(false);
  const [suaTemDong, setSuaTemDong] = useState(null); // tem đang mở hộp Sửa (25/10/2026)
  const [inLaiDong, setInLaiDong] = useState(null);   // tem đang mở hộp In lại
  // Ô CHỌN CHUYỀN (21/10/2026) — lọc đúng chuyền chạy phiếu (`chuyenId`, khớp chính xác). Chỉ trang Sản xuất.
  const [dsChuyen, setDsChuyen] = useState([]);
  useEffect(() => {
    if (laGiaCong) return;
    listChuyen().then((r) => setDsChuyen((r.data || []).filter((c) => c.ma_loai_chuyen !== 'GIA_CONG'))).catch(() => setDsChuyen([]));
  }, [laGiaCong]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetcher({ search, page, limit: LIMIT, ...thamSoLoc(filters) });
      setRows(res.data.items);
      setMeta(res.data.meta || { page: 1, totalPages: 1, total: res.data.items.length });
    } catch (e) { show(e.message || 'Lỗi tải danh sách tem', 'error'); }
    finally { setLoading(false); }
  }, [fetcher, search, page, filters, show]);

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const doiKhoa = async (r) => {
    if (dangKhoa) return;
    const khoa = !r.da_khoa;
    setDangKhoa(r.id);
    try {
      await datKhoaTem([r.id], khoa);
      show(khoa ? `Đã khóa tem ${r.ma_tem} — chỉ admin sửa / hủy được`
        : `Đã mở khóa tem ${r.ma_tem} — xưởng sửa / hủy được trong 1 ngày, sau đó tự khóa lại`);
      setTem((t) => (t && t.id === r.id ? null : t));
      load();
    } catch (e) { show(e.message || 'Khóa / mở khóa tem thất bại', 'error'); }
    finally { setDangKhoa(null); }
  };
  const nutKhoa = (r) => (laAdmin ? (
    <Button variant="ghost" className="px-2 py-1 text-xs" loading={dangKhoa === r.id}
      title={r.da_khoa ? 'Mở khóa tem này — người có quyền sản xuất sửa / hủy được trong 1 ngày, sau đó tự khóa lại'
        : 'Khóa tem này — chỉ admin sửa / hủy / mở lại được'}
      onClick={(e) => { e.stopPropagation(); doiKhoa(r); }}>
      <span className="inline-flex items-center gap-1">
        <Icon name={r.da_khoa ? 'lock-open' : 'lock'} size={12} />{r.da_khoa ? 'Mở khóa' : 'Khóa'}
      </span>
    </Button>
  ) : null);

  // NÚT HỦY / MỞ LẠI Ở TỪNG DÒNG (14/10/2026) — cùng hộp lý do + cùng route với "Tem đã in" của màn Xác nhận chạy.
  const huy = useHuyLichSu({
    goiHuy: (t, ly) => huyTem(t.id, ly),
    show,
    coQuyen: !!(huyTem && coQuyenHuy),
    tieuDe: 'Hủy tem đã in',
    moTa: (t) => <>Tem <b>{t.ma_tem}</b> · {fmtNum(t.so_luong)} pcs · {t.ma_lenh_san_xuat || ''}</>,
    hauQua: 'Tem bị hủy và gỡ khỏi xe phơi; số lượng trả lại cho lệnh để in lại.',
    nhanNut: 'Hủy tem',
    baoXong: (t) => `Đã hủy tem ${t.ma_tem}`,
    sauKhiHuy: () => load(),
  });
  const moLai = useHuyLichSu({
    goiHuy: (t, ly) => moLaiTem(t.id, ly),
    show,
    coQuyen: !!(moLaiTem && coQuyenHuy),
    tieuDe: 'Mở lại tem đã hủy',
    moTa: (t) => <>Tem <b>{t.ma_tem}</b> · {fmtNum(t.so_luong)} pcs · {t.ma_lenh_san_xuat || ''}</>,
    hauQua: 'Tem về lại trạng thái trước khi hủy; số lượng tính lại vào "đã in" của lệnh (không vượt 110% SL release).',
    nhanNut: 'Mở lại tem',
    baoXong: (t, d) => `Đã mở lại tem ${t.ma_tem}${d.gui_lai_erp
      ? ' — đang gửi lại phiếu in tem sang ERP (cùng IDMES)'
      : ' — tem chưa từng gửi ERP nên không gửi lại'}`,
    sauKhiHuy: () => load(),
    modalProps: {
      nhanLyDo: 'Lý do mở lại', kieuNut: 'primary', goiY: 'Vì sao mở lại (vd: hủy nhầm tem)...',
      ghiChuErp: 'Mở xong hệ thống tự gửi lại phiếu in tem sang ERP (cùng IDMES của lượt in).',
    },
  });
  // HỦY LẠI ERP (26/11/2026, người dùng: "admin cho thêm nút hủy lại ở danh sách tem in, để khỏi mở lại rồi hủy"): tem ĐÃ hủy
  //   có IDMES SF0 (`huy_lai_erp_duoc`) ⇒ admin báo ERP hủy lại mọi IDMES đó; không đổi gì ở MES. Lý do tùy chọn (trống = lý do
  //   lúc hủy tem). `erp_chua_huy` ⇒ dấu "ERP chưa hủy" cạnh trạng thái (chỉ admin thấy).
  const huyLai = useHuyLichSu({
    goiHuy: (t, ly) => huyLaiErpTem(t.id, ly),
    show,
    coQuyen: laAdmin,
    tieuDe: 'Báo ERP hủy lại phiếu in tem',
    moTa: (t) => <>Tem <b>{t.ma_tem}</b> · {fmtNum(t.so_luong)} pcs · {t.ma_lenh_san_xuat || ''}</>,
    hauQua: 'Gửi lại lệnh hủy cho mọi IDMES phiếu in tem (SF0) của tem này sang ERP. Tem ở MES giữ nguyên trạng thái đã hủy.',
    nhanNut: 'Gửi hủy sang ERP',
    baoXong: (t, d) => (d.tong && d.thanh_cong < d.tong
      ? `Tem ${t.ma_tem}: ERP mới nhận hủy ${d.thanh_cong}/${d.tong} IDMES — xem lỗi ở Cài đặt API › Lịch sử`
      : `Đã báo ERP hủy phiếu in tem của tem ${t.ma_tem} (${(d.ket_qua || []).map((x) => x.id_mes).join(', ')})`),
    sauKhiHuy: () => load(),
    modalProps: {
      nhanLyDo: 'Lý do gửi ERP (tùy chọn)', batBuoc: false, goiY: 'Để trống = lý do lúc hủy tem', ghiChuErp: '',
    },
  });
  // MỞ LẠI KCS (06/12/2026): tem phần in 2 công đoạn bị ẩn khỏi KCS vì đợt đã kiểm ở công đoạn kia (`an_kcs`) ⇒ admin mở lại
  //   cho tem vào KCS (lý do bắt buộc). Tem đã mở lại không bị ẩn lại.
  const moLaiKcs = useHuyLichSu({
    goiHuy: (t, ly) => moLaiKcsCongDoan(t.id, ly),
    show,
    coQuyen: laAdmin,
    tieuDe: 'Mở lại tem vào KCS',
    moTa: (t) => <>Tem <b>{t.ma_tem}</b> · {fmtNum(t.so_luong)} pcs · {t.ma_lenh_san_xuat || ''}</>,
    hauQua: 'Tem đang ẩn vì hàng được kiểm ở tem của công đoạn kia. Mở lại ⇒ tem (đã khô) lên màn KCS để kiểm riêng, và không bị ẩn lại nữa.',
    nhanNut: 'Mở lại KCS',
    baoXong: (t) => `Đã mở lại tem ${t.ma_tem} vào KCS`,
    sauKhiHuy: () => load(),
    modalProps: { nhanLyDo: 'Lý do mở lại', kieuNut: 'primary', goiY: 'Vì sao cần kiểm riêng tem này...', ghiChuErp: '' },
  });
  const coNutHuy = !laGiaCong && !!huyTem && coQuyenHuy;

  // ─── HỦY NHIỀU TEM (21/10/2026) ─────────────────────────────────────────────
  // Ô tích chỉ ở tem còn hủy được (`temHuyDuoc`). Danh sách tích GIỮ khi sang trang khác (Map id → dòng), bỏ khi bấm
  //   "Bỏ chọn" hoặc hủy xong. Hủy = gọi `huyTem` (cùng route nút Hủy từng dòng) TUẦN TỰ từng tem với CÙNG 1 lý do ⇒
  //   mọi guard + báo ERP theo IDMES giữ nguyên từng tem; tem lỗi (vd vừa bị kiểm ở máy khác ⇒ 409) không chặn tem
  //   sau, vẫn được tích lại để xem.
  const [chon, setChon] = useState(() => new Map());
  const [hopHuyNhieu, setHopHuyNhieu] = useState(null); // { ds: [dòng] } khi hộp lý do đang mở
  const [dangHuyNhieu, setDangHuyNhieu] = useState(null); // { xong, tong } trong lúc chạy
  const chonDuocTrang = coNutHuy ? rows.filter(huyDuoc) : [];
  const tatCaTrang = chonDuocTrang.length > 0 && chonDuocTrang.every((r) => chon.has(r.id));
  const doiChon = (r) => setChon((m) => {
    const n = new Map(m);
    if (n.has(r.id)) n.delete(r.id);
    else if (n.size < TOI_DA_HUY) n.set(r.id, r);
    return n;
  });
  const chonCaTrang = () => setChon((m) => {
    const n = new Map(m);
    if (tatCaTrang) chonDuocTrang.forEach((r) => n.delete(r.id));
    else chonDuocTrang.forEach((r) => { if (n.size < TOI_DA_HUY) n.set(r.id, r); });
    return n;
  });
  const dsChon = [...chon.values()];

  const huyNhieu = async ({ ds }, lyDo) => {
    const loi = [];
    setDangHuyNhieu({ xong: 0, tong: ds.length });
    for (let i = 0; i < ds.length; i += 1) {
      try {
        // eslint-disable-next-line no-await-in-loop
        await huyTem(ds[i].id, lyDo);
      } catch (e) {
        loi.push({ r: ds[i], loi: e.message || 'lỗi' });
      }
      setDangHuyNhieu({ xong: i + 1, tong: ds.length });
    }
    setDangHuyNhieu(null);
    setHopHuyNhieu(null);
    const ok = ds.length - loi.length;
    setChon(new Map(loi.map((x) => [x.r.id, x.r])));
    if (!loi.length) show(`Đã hủy ${ok} tem`);
    else {
      show(`Đã hủy ${ok}/${ds.length} tem — ${loi.length} tem chưa hủy được (vẫn đang tích): `
        + `${loi.slice(0, 3).map((x) => `${x.r.ma_tem}: ${x.loi}`).join(' · ')}${loi.length > 3 ? ' …' : ''}`, 'error');
    }
    load();
  };

  // Đổi ô lọc / ô tìm → về trang 1 (đang ở trang 5 mà lọc còn 2 trang thì bảng ra rỗng).
  const setField = (k, v) => { setFilters((s) => ({ ...s, [k]: v })); setPage(1); };
  const setNgay = ({ from, to }) => {
    setFilters((s) => ({ ...s, ngayTu: from || '', ngayDen: to || '' })); setPage(1);
  };
  // NGÀY CA (14/10/2026) = `tem.ngay_ca` — ngày sản xuất nhập lúc in (ca đêm / in bù khác ngày in tem).
  const setNgayCa = ({ from, to }) => {
    setFilters((s) => ({ ...s, ngayCaTu: from || '', ngayCaDen: to || '' })); setPage(1);
  };
  const clearFilters = () => { setFilters({}); setPage(1); };
  // Bỏ `ngayDen` / `ngayCaDen` khi đếm: khoảng ngày là MỘT bộ lọc, không phải hai. Ô chọn chuyền nằm ngoài panel.
  const filterCount = Object.entries(filters).filter(([k, v]) => v && !['ngayDen', 'ngayCaDen', 'chuyenId', 'ca', 'khu', 'trangThai', 'cuaToi'].includes(k)).length;

  const fields = laGiaCong ? FIELDS_CHUNG : [...FIELDS_CHUNG, FIELD_CHUYEN, FIELD_MA_NGAY_CA, FIELD_MA_LO];
  const textFilters = Object.fromEntries(fields.map((f) => [f.key, filters[f.key] || '']));

  // ⚠⚠ Phân trang Ở SERVER (20 dòng/trang) ⇒ tải hết mọi trang rồi mới xuất; lấy `rows` là chỉ ra
  //   ĐÚNG TRANG ĐANG XEM. Endpoint này đã nới trần `TRAN_TAI_HET` nên xin `LIMIT_TAI_LON` là đủ 1 lượt.
  // ⚠ Bộ cột bám đúng bảng của từng trang: tem gia công không có ngày ca / giờ SX (không ai đứng
  //   chuyền in nó) nên thay bằng cột "Giờ nhận về" + nhà gia công ở phần chung.
  const doExcel = async () => {
    setDangXuat(true);
    try {
      const { items, thieu, total } = await taiHetTrang(
        (p) => fetcher({ search, ...thamSoLoc(filters), ...p }), { limit: LIMIT_TAI_LON }
      );
      if (thieu) show(`Chỉ tải được ${items.length}/${total} tem — hãy thu hẹp bằng bộ lọc`, 'error');
      const cotSlIn = { header: 'SL in', width: 12, num: true, value: (r) => (r.so_luong == null ? null : Number(r.so_luong)) };
      // Danh sách tem in (18/11/2026, người dùng: "cột số lượng in nằm sau cột kích phim"): chèn "SL in" ngay sau
      //   "Kích phim" của bộ cột chung. Tem gia công giữ chỗ cũ (sau "Giờ nhận về").
      const cotChung = cotTemChung((r) => maHienThi(r, laGiaCong));
      if (!laGiaCong) cotChung.splice(cotChung.findIndex((c) => c.header === 'Kích phim') + 1, 0, cotSlIn);
      await exportCheckpointExcel({
        cols: [
          ...cotChung,
          { header: 'Trạng thái', width: 14, value: (r) => (TT[r.trang_thai] || [r.trang_thai || ''])[0] },
          { header: laGiaCong ? 'Giờ nhận về' : 'Giờ in tem', width: 18, center: true,
            value: (r) => (r.created_date ? new Date(r.created_date).toLocaleString('vi-VN') : '') },
          ...(laGiaCong ? [] : [
            { header: 'Ngày chứng từ', width: 13, center: true, value: (r) => ngayCtHien(r) },
            { header: 'Ngày ca', width: 14, value: (r) => (r.ma_ngay_ca == null ? '' : String(r.ma_ngay_ca)) },
            { header: 'Mã lô', width: 22, value: (r) => (r.ma_lo == null ? '' : String(r.ma_lo)) },
            { header: 'Giờ SX', width: 16, center: true,
              value: (r) => [r.gio_sx_bd, r.gio_sx_kt].filter(Boolean).join(' → ') },
          ]),
          ...(laGiaCong ? [cotSlIn] : []),
          ...(laGiaCong ? [] : [
            { header: 'Vải hủy', width: 10, num: true, value: (r) => Number(r.sl_vai_huy_tem) || null },
            { header: 'Vải thiếu', width: 10, num: true, value: (r) => Number(r.sl_vai_thieu_tem) || null },
          ]),
        ],
        rows: items,
        title,
        fileName: laGiaCong ? 'danh-sach-tem-gia-cong' : 'danh-sach-tem-in',
        moTaLoc: moTaBoLoc({
          'tìm kiếm': search,
          [laGiaCong ? 'ngày nhận về' : 'ngày in tem']: [filters.ngayTu, filters.ngayDen].filter(Boolean).join(' → '),
          'ngày ca': [filters.ngayCaTu, filters.ngayCaDen].filter(Boolean).join(' → '),
          ca: filters.ca || '',
          'khu chuyền': (KHU_LOC.find((t) => t.v === filters.khu) || {}).label || '',
          'trạng thái': (TT[filters.trangThai] || [])[0] || '',
          'tem của tôi': filters.cuaToi ? 'có' : '',
          ...Object.fromEntries(fields.map((f) => [f.label.toLowerCase(), filters[f.key] || ''])),
        }),
      });
    } catch (e) {
      show(e.message || 'Xuất Excel thất bại', 'error');
    } finally {
      setDangXuat(false);
    }
  };

  const cols = [
    // Ô chọn để hủy nhiều tem (21/10/2026) — chỉ tem còn hủy được mới tích được; ô đầu bảng = cả trang.
    ...(coNutHuy ? [{ key: '_chon', className: 'w-10', selection: true,
      header: <input type="checkbox" checked={tatCaTrang} disabled={!chonDuocTrang.length}
        onChange={chonCaTrang} aria-label="Chọn mọi tem hủy được của trang" />,
      render: (r) => {
        if (!huyDuoc(r)) return null;
        const tick = chon.has(r.id);
        const khoa = !tick && chon.size >= TOI_DA_HUY;
        return (
          <input type="checkbox" checked={tick} disabled={khoa}
            title={khoa ? `Mỗi lần hủy tối đa ${TOI_DA_HUY} tem` : undefined}
            onClick={(e) => e.stopPropagation()} onChange={() => doiChon(r)} aria-label="Chọn tem để hủy" />
        );
      } }] : []),
    { key: 'ma_tem', header: 'Mã tem', render: (r) => (
      <span className="inline-flex items-center gap-1 font-medium text-ink">{chu(maHienThi(r, laGiaCong))}{!laGiaCong && <DauKhoa r={r} />}</span>
    ) },
    { key: 'trang_thai', header: 'Trạng thái', render: (r) => (laAdmin && r.trang_thai === 'HUY' && r.erp_chua_huy ? (
      <span className="inline-flex flex-col items-start gap-0.5">
        {ttBadge(r.trang_thai)}
        <span className="whitespace-nowrap text-[11px] font-medium text-warning"
          title="Tem đã hủy ở MES nhưng còn IDMES phiếu in tem chưa được ERP xác nhận hủy — bấm “Hủy lại ERP”">ERP chưa hủy</span>
      </span>
    ) : (r.nhan_tt && r.nhan_tt.length ? <TrangThaiNhan ds={r.nhan_tt} tong={r.trang_thai} /> : ttBadge(r.trang_thai))) },
    { key: 'so_luong', header: 'SL in', className: 'text-right tabular-nums', headerClassName: 'text-right', render: (r) => fmtNum(r.so_luong) },
    // Vải hủy / thiếu CỦA TEM (21/10/2026 — hủy/thiếu theo tem). Không có ⇒ để trống.
    ...(laGiaCong ? [] : [{ key: 'sl_vai_huy_tem', header: 'Hủy / Thiếu', className: 'text-right tabular-nums whitespace-nowrap', headerClassName: 'text-right',
      render: (r) => (Number(r.sl_vai_huy_tem) || Number(r.sl_vai_thieu_tem)
        ? <span><span className="text-danger">{fmtNum(r.sl_vai_huy_tem)}</span> / <span className="text-warning">{fmtNum(r.sl_vai_thieu_tem)}</span></span>
        : <span className="text-ink-soft">—</span>) }]),
    { key: 'created_date', header: laGiaCong ? 'Giờ nhận về' : 'Giờ in tem', render: (r) => <span className="whitespace-nowrap text-ink-soft">{fmtDateTime(r.created_date)}</span> },
    // Ngày chứng từ của tem (21/12/2026, người dùng) — ngày CT nhập lúc in / sửa / gửi ERP (BE `ngay_ct_hien`).
    ...(laGiaCong ? [] : [{ key: 'ngay_ct_hien', header: 'Ngày CT', render: (r) => <span className="whitespace-nowrap tabular-nums">{ngayCtHien(r) || '—'}</span> }]),
    ...(laGiaCong
      // Tem 13 do `confirmGiaCongToOqc` tạo lúc Kế hoạch nhận hàng về ⇒ KHÔNG có ngày ca / giờ SX
      // (không ai đứng chuyền in nó) — hiện nhà gia công thay vào chỗ đó.
      ? [{ key: 'nha_gia_cong', header: 'Nhà gia công', render: (r) => chu(r.nha_gia_cong) }]
      : [
        { key: 'ma_ngay_ca', header: 'Ngày ca / Giờ SX', render: (r) => <HaiDong tren={r.ma_ngay_ca} duoi={r.gio_sx_bd || r.gio_sx_kt ? `${chu(r.gio_sx_bd)} → ${chu(r.gio_sx_kt)}` : null} /> },
        { key: 'ma_chuyen', header: 'Chuyền', render: (r) => <HaiDong tren={r.ten_chuyen} duoi={r.ma_chuyen} /> },
      ]),
    // 01/12/2026 (người dùng): đổi chỗ "Mã đợt SX" ↔ "Code phần". Badge công đoạn (phần in 2 công đoạn) DƯỚI code phần.
    // Tem in kiếng (06/12/2026): badge "In kiếng" thay bằng `KiengTemBadge` (rê / bấm ⇒ loại · SL · hệ số kiếng của tem).
    { key: 'ma_phan', header: 'Code phần', render: (r) => (laTemKieng(r)
      ? <CodePhanCongDoan ma={chu(r.ma_phan)} luong={null} muiTen={false}><KiengTemBadge r={r} /></CodePhanCongDoan>
      : <CodePhanCongDoan ma={chu(r.ma_phan)} luong={r.luong_sx} gd={r.giai_doan} pa={r.phuong_an_in} muiTen={false} />) },
    { key: 'ten_khach_hang', header: 'Khách · Đơn', render: (r) => <HaiDong tren={r.ten_khach_hang} duoi={r.ma_don_hang} /> },
    { key: 'ma_hang', header: 'Mã hàng', render: (r) => chu(r.ma_hang) },
    { key: 'ma_lenh_san_xuat', header: 'Mã đợt SX', render: (r) => chu(r.ma_lenh_san_xuat) },
    { key: 'mau_vai', header: 'Màu · Kích (vải/phim)', render: (r) => <HaiDong tren={r.mau_vai} duoi={`${chu(r.kich_vai)} / ${chu(r.kich_phim)}`} /> },
    // Cột thao tác (header rỗng ⇒ DataTable ghim phải). `stopPropagation` để bấm nút không mở SidePanel của dòng.
    ...(coNutHuy ? [{
      key: '_thao_tac', header: '', className: 'text-right whitespace-nowrap',
      render: (r) => {
        const khoa = khoaVoiToi(r);
        // Chữ "Đã khóa" thay chỗ nút Sửa / Mở lại khi tem khóa với người đang xem (admin vẫn thấy nút).
        const chuKhoa = (
          <span className="inline-flex items-center gap-1 px-1 text-xs text-ink-soft" title={NHAN_KHOA(r)}>
            <Icon name="lock" size={12} />Đã khóa
          </span>
        );
        if (r.trang_thai === 'HUY') {
          const coHuyLai = laAdmin && r.huy_lai_erp_duoc;
          if (!r.mo_lai_duoc && !coHuyLai) return null;
          return (
            <span className="inline-flex items-center gap-1.5">
              {r.mo_lai_duoc && nutKhoa(r)}
              {r.mo_lai_duoc && (khoa ? chuKhoa : (
                <Button className="px-2.5 py-1 text-xs" title="Mở lại tem đã hủy — gửi lại phiếu in tem sang ERP"
                  onClick={(e) => { e.stopPropagation(); moLai.moHuy(r); }}>Mở lại</Button>
              ))}
              {coHuyLai && (
                <Button variant="danger" className="px-2.5 py-1 text-xs"
                  title="Báo ERP hủy lại phiếu in tem (SF0) của tem đã hủy — khỏi phải Mở lại rồi Hủy"
                  onClick={(e) => { e.stopPropagation(); huyLai.moHuy(r); }}>Hủy lại ERP</Button>
              )}
            </span>
          );
        }
        // Sửa (SL / giờ / ca — gửi lại ERP) + In lại (25/10/2026) ở mọi tem sản xuất chưa hủy.
        // Admin có thêm nút Khóa / Mở khóa từng tem (18/11/2026).
        return (
          <span className="inline-flex items-center gap-1.5">
            {nutKhoa(r)}
            {khoa ? chuKhoa : (
              <Button variant="secondary" className="px-2.5 py-1 text-xs" title="Sửa số lượng / giờ / ca — gửi lại ERP cùng IDMES"
                onClick={(e) => { e.stopPropagation(); setSuaTemDong(r); }}>Sửa</Button>
            )}
            <Button variant="secondary" className="px-2.5 py-1 text-xs" title="In lại tờ tem (giữ nguyên mã)"
              onClick={(e) => { e.stopPropagation(); setInLaiDong(r); }}>In lại</Button>
            {laAdmin && r.an_kcs && (
              <Button className="px-2.5 py-1 text-xs" title={tieuDeAnKcs(r)}
                onClick={(e) => { e.stopPropagation(); moLaiKcs.moHuy(r); }}>Mở lại KCS</Button>
            )}
            {huyDuoc(r) && (
              <Button variant="danger" className="px-2.5 py-1 text-xs" title="Hủy tem (nhập lý do) — báo ERP hủy phiếu in tem"
                onClick={(e) => { e.stopPropagation(); huy.moHuy(r); }}>Hủy</Button>
            )}
          </span>
        );
      },
    }] : []),
  ];

  return (
    <div>
      <Toolbar title={title} subtitle={subtitle} />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          placeholder="Tìm mã tem / mã đợt SX / code phần..." className="max-w-xs" />
        {/* Ngày IN TEM (`tem.created_date`, giờ VN). Mặc định KHÔNG lọc — đây là màn TRA CỨU, lọc sẵn
            hôm nay sẽ giấu tem của ngày khác mà người dùng không biết vì sao. */}
        <DateRangePicker value={{ from: filters.ngayTu || '', to: filters.ngayDen || '' }}
          onChange={setNgay} placeholder={laGiaCong ? 'Ngày nhận về' : 'Ngày in tem'} />
        {/* NGÀY CA (14/10/2026) — tem gia công không có ngày ca nên chỉ trang Sản xuất. */}
        {!laGiaCong && (
          <DateRangePicker value={{ from: filters.ngayCaTu || '', to: filters.ngayCaDen || '' }}
            onChange={setNgayCa} placeholder="Ngày ca" />
        )}
        {/* Ô CA (26/10/2026) — 2 ký tự cuối mã ngày ca của tem; dùng kèm Ngày ca. */}
        {!laGiaCong && (
          <div className="w-28">
            <Select value={filters.ca || ''} onChange={(e) => setField('ca', e.target.value)} aria-label="Lọc theo ca">
              <option value="">Mọi ca</option>
              {CA_LOC.map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
          </div>
        )}
        {!laGiaCong && (
          <div className="w-40">
            <Select value={filters.khu || ''} onChange={(e) => setField('khu', e.target.value)} aria-label="Lọc theo khu chuyền">
              <option value="">Mọi khu chuyền</option>
              {KHU_LOC.map((t) => <option key={t.v} value={t.v}>{t.label}</option>)}
            </Select>
          </div>
        )}
        {!laGiaCong && (
          <div className="w-44">
            <Select value={filters.chuyenId || ''} onChange={(e) => setField('chuyenId', e.target.value)} aria-label="Lọc theo chuyền">
              <option value="">Tất cả chuyền</option>
              {dsChuyen.map((c) => <option key={c.id} value={c.id}>{c.ma_chuyen}{c.ten_chuyen && c.ten_chuyen !== c.ma_chuyen ? ` · ${c.ten_chuyen}` : ''}</option>)}
            </Select>
          </div>
        )}
        {/* TRẠNG THÁI TEM (27/10/2026) — lọc ở server (`trangThai`, mã trong bảng TT). */}
        <div className="w-36">
          <Select value={filters.trangThai || ''} onChange={(e) => setField('trangThai', e.target.value)} aria-label="Lọc theo trạng thái tem">
            <option value="">Mọi trạng thái</option>
            {Object.entries(TT).map(([v, [ten]]) => <option key={v} value={v}>{ten}</option>)}
          </Select>
        </div>
        {/* TEM CỦA TÔI (28/10/2026) — chỉ tem do chính tài khoản đang đăng nhập in (backend `cuaToi=1`, id lấy từ token). */}
        {!laGiaCong && (
          <label className="inline-flex h-10 cursor-pointer select-none items-center gap-2 rounded-control border border-line px-3 text-sm text-ink hover:bg-surface-muted">
            <input type="checkbox" className="h-4 w-4 accent-primary" checked={!!filters.cuaToi}
              onChange={(e) => setField('cuaToi', e.target.checked ? '1' : '')} />
            Tem của tôi
          </label>
        )}
        <FilterToggle open={showFilter} count={filterCount} onClick={() => setShowFilter((v) => !v)} />
        <Button chiXemOk variant="secondary" icon="download" onClick={doExcel}
          loading={dangXuat} disabled={!meta.total}>Excel ({fmtNum(meta.total)})</Button>
        <Badge tone="info">{fmtNum(meta.total)} tem</Badge>
        {/* TỔNG SL IN theo bộ lọc (08/11/2026) — BE tính trên MỌI tem khớp lọc (không chỉ trang đang xem), bỏ tem HỦY. */}
        {meta.tong && (
          <span title={meta.tong.so_tem_huy
            ? `Không tính ${fmtNum(meta.tong.so_tem_huy)} tem đã hủy (${fmtNum(meta.tong.sl_huy)} pcs)` : undefined}>
            <Badge tone="success">
              Tổng SL in {fmtNum(meta.tong.sl)} pcs
              {meta.tong.so_tem_huy ? ` · ${fmtNum(meta.tong.so_tem)} tem còn hiệu lực` : ''}
            </Badge>
          </span>
        )}
      </div>

      <FieldFilters fields={fields} values={textFilters} onField={setField}
        onClear={clearFilters} open={showFilter} />

      {coNutHuy && chon.size > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-control border border-rose-200 bg-rose-50 px-3 py-2 text-sm">
          <span className="font-medium text-rose-800">
            Đã chọn {fmtNum(chon.size)} tem · {fmtNum(dsChon.reduce((s, r) => s + (Number(r.so_luong) || 0), 0))} pcs
          </span>
          <Button variant="ghost" className="px-2.5 py-1 text-xs" onClick={() => setChon(new Map())}>Bỏ chọn</Button>
          <Button variant="danger" className="ml-auto px-3 py-1.5" onClick={() => setHopHuyNhieu({ ds: dsChon })}>
            Hủy {fmtNum(chon.size)} tem
          </Button>
        </div>
      )}

      <DataTable
        columns={cols}
        rows={rows}
        loading={loading}
        onRowClick={setTem}
        sttStart={(meta.page - 1) * LIMIT}
        pageSize={0}
        emptyText={filterCount || search ? 'Không có tem khớp bộ lọc' : 'Chưa có tem'}
      />
      <Pagination page={meta.page} totalPages={meta.totalPages} total={meta.total} onPage={setPage} />

      <TemPanel tem={tem} onClose={() => setTem(null)} laGiaCong={laGiaCong} layNhan={layNhan} laAdmin={laAdmin} show={show} />
      {huy.modal}
      {moLai.modal}
      {huyLai.modal}
      {moLaiKcs.modal}
      <SuaTemModal tem={suaTemDong} onClose={() => setSuaTemDong(null)} onDaLuu={() => { setTem(null); load(); }} show={show} />
      <InLaiTemModal tem={inLaiDong} onClose={() => setInLaiDong(null)} onDaIn={load} show={show} />
      <HuyLyDoModal muc={hopHuyNhieu} onClose={() => { if (!dangHuyNhieu) setHopHuyNhieu(null); }} onXacNhan={huyNhieu}
        tieuDe={`Hủy ${hopHuyNhieu ? hopHuyNhieu.ds.length : 0} tem đã in`} nhanNut="Hủy các tem đã chọn"
        moTa={({ ds }) => (
          <>
            <div className="font-medium">{ds.length} tem · {fmtNum(ds.reduce((s, r) => s + (Number(r.so_luong) || 0), 0))} pcs</div>
            <div className="mt-1 break-all font-mono text-xs text-ink-soft">
              {ds.slice(0, MA_HIEN_TOI_DA).map((r) => r.ma_tem).join(', ')}
              {ds.length > MA_HIEN_TOI_DA ? ` … và ${ds.length - MA_HIEN_TOI_DA} tem khác` : ''}
            </div>
          </>
        )}
        hauQua={dangHuyNhieu
          ? `Đang hủy ${dangHuyNhieu.xong}/${dangHuyNhieu.tong} tem — đừng đóng trang.`
          : 'Cùng 1 lý do cho mọi tem. Mỗi tem bị hủy và gỡ khỏi xe phơi; số lượng trả lại cho lệnh để in lại.'}
        ghiChuErp="Hủy xong hệ thống tự báo ERP hủy phiếu in tem của từng tem." />

      <Toast toast={toast} />
    </div>
  );
}

// ─── SidePanel: thông tin 1 tem ────────────────────────────────────────────────────────────────
// Phần lớn dữ liệu ĐÃ CÓ SẴN trong hàng (backend trả đủ) ⇒ mở panel là thấy ngay, không chờ API.
// Riêng khối "phân công + giờ phơi" phải gọi `GET /production/tem/:temId/label` — đó là NGUỒN DUY
// NHẤT của dữ liệu nhãn (⚠ KHÔNG dựng lại ở FE, xem kế hoạch #8).
// ⚠⚠ Route đó gác `PROD_RUN`/`PROD_MONITOR` ⇒ trang GIA CÔNG (quyền RELEASE1/RELEASE2) gọi vào sẽ
//    403 ⇒ chỉ trang Sản xuất truyền `layNhan`. Ngoài ra tem 13 vốn được in từ dữ liệu LỆNH
//    (`printGiaCongVeTem`), không phải từ bản ghi tem, nên khối này cũng không đúng nguồn cho nó.
function TemPanel({ tem, onClose, laGiaCong, layNhan, laAdmin = false, show }) {
  const [nhan, setNhan] = useState(null);
  const [dangTai, setDangTai] = useState(false);
  const temId = tem?.id;

  // ⚠⚠ `dungTo` phải ỔN ĐỊNH giữa các lần render (nó nằm trong deps `useEffect` của `TemInPreview`):
  //   hàm mới mỗi render ⇒ dựng lại tem liên tục, mỗi lần đều gọi `mauChoViTri` + sinh QR (bẫy deps
  //   đã ghi ở CLAUDE.md §9).
  // ⚠ Chờ `layNhan` xong mới dựng (`dangTai`) — dựng bằng hàng rồi lại dựng bằng nhãn là nháy 2 lần.
  const dungTo = useCallback(async () => {
    if (!tem) return null;
    const label = (!laGiaCong && nhan) ? { ...nhanTuHang(tem), ...nhan } : nhanTuHang(tem);
    return laGiaCong ? toTemGiaCongVe(label) : toTemSanXuat(label);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [temId, laGiaCong, nhan]);

  useEffect(() => {
    if (!temId || !layNhan) { setNhan(null); return; }
    let huy = false;
    setDangTai(true); setNhan(null);
    layNhan(temId)
      .then((res) => { if (!huy) setNhan(res.data); })
      // Nuốt lỗi: đây là khối THÔNG TIN THÊM, hỏng nó không được chặn việc xem tem.
      .catch(() => { if (!huy) setNhan(null); })
      .finally(() => { if (!huy) setDangTai(false); });
    return () => { huy = true; };
  }, [temId, layNhan]);

  if (!tem) return null;
  const t = tem;

  return (
    <SidePanel open={!!tem} onClose={onClose} title={`Tem ${maHienThi(t, laGiaCong) || ''}`}
      subtitle={`${t.ma_lenh_san_xuat || '—'} · SL in ${fmtNum(t.so_luong)}`} width="max-w-2xl">
      <div className="space-y-4">
        {/* Tem đã khóa (in quá 2 ngày, 17/11/2026) — chỉ trang Sản xuất (tem gia công không khóa). */}
        {!laGiaCong && t.da_khoa && (
          <div className="flex items-start gap-2 rounded-control border border-line bg-surface-muted px-3 py-2 text-sm text-ink">
            <Icon name="lock" size={16} className="mt-0.5 shrink-0 text-ink-soft" />
            <span>
              {NHAN_KHOA(t)}.
              {laAdmin && <span className="text-ink-soft"> Bạn là admin nên vẫn sửa được (nút Mở khóa ở cột thao tác).</span>}
            </span>
          </div>
        )}
        {!laGiaCong && !t.da_khoa && khoaTayCua(t)?.hd === 'MO_KHOA_TEM' && (
          <div className="flex items-start gap-2 rounded-control border border-line bg-surface-muted px-3 py-2 text-sm text-ink">
            <Icon name="lock-open" size={16} className="mt-0.5 shrink-0 text-success" />
            <span>{NHAN_MO_KHOA(t)}.</span>
          </div>
        )}
        {/* ═══ TỜ TEM ĐÚNG NHƯ LÚC IN ═══════════════════════════════════════════════════════════
            Dựng bằng CHÍNH đường in (`toTemSanXuat`/`toTemGiaCongVe`): đã gắn mẫu ở *Hệ thống →
            Thiết kế tem* thì ra mẫu, chưa gắn thì ra bố cục mặc định — y hệt tờ giấy sẽ in ra.
            ⚠ Chờ `layNhan` xong mới dựng (trang Sản xuất) để nhãn có đủ giờ phơi + phân công. */}
        <div>
          <h4 className="mb-2 text-sm font-semibold text-ink">Tem như lúc in</h4>
          {dangTai ? (
            <div className="flex items-center gap-2 py-4 text-sm text-ink-soft">
              <Spinner size={18} /><span>Đang tải dữ liệu nhãn...</span>
            </div>
          ) : (
            <TemInPreview dungTo={dungTo} tieuDe={maHienThi(t, laGiaCong) || 'Tem'} />
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 rounded-control border border-line p-3">
          <O nhan="Mã tem">{chu(maHienThi(t, laGiaCong))}</O>
          {/* Mã GỐC trong DB — hiện khi khác mã trên nhãn, để đối chiếu khi tra cứu/hỗ trợ. */}
          {laGiaCong && t.ma_tem !== maHienThi(t, laGiaCong) && <O nhan="Mã gốc (DB)">{chu(t.ma_tem)}</O>}
          <div><div className="text-xs text-ink-soft">Trạng thái</div><div className="mt-1">{ttBadge(t.trang_thai)}</div>
            {t.nhan_tt && t.nhan_tt.length > 0 && <div className="mt-1.5"><TrangThaiNhan ds={t.nhan_tt} tong={t.trang_thai} /></div>}</div>
          <O nhan="Số lượng in">{fmtNum(t.so_luong)}</O>
          <O nhan={laGiaCong ? 'Giờ nhận về' : 'Giờ in tem'}>{fmtDateTime(t.created_date)}</O>
          <O nhan="Mã đợt SX">{chu(t.ma_lenh_san_xuat)}</O>
          <O nhan="Chuyền">{t.ten_chuyen ? `${t.ten_chuyen}${t.ma_chuyen ? ` (${t.ma_chuyen})` : ''}` : '—'}</O>
          <O nhan="Số lần in">{fmtNum(t.so_lan_in)}</O>
          <O nhan="Người in">{chu(t.nguoi_in)}</O>
        </div>

        <div>
          <h4 className="mb-2 text-sm font-semibold text-ink">Phần in</h4>
          <div className="grid grid-cols-2 gap-3 rounded-control border border-line p-3">
            <O nhan="Khách hàng">{chu(t.ten_khach_hang)}</O>
            <O nhan="Đơn hàng">{chu(t.ma_don_hang)}</O>
            <O nhan="Mã hàng">{chu(t.ma_hang)}</O>
            <O nhan="Code phần">{chu(t.ma_phan)}</O>
            <O nhan="Màu vải">{chu(t.mau_vai)}</O>
            <O nhan="Kích vải / phim">{`${chu(t.kich_vai)} / ${chu(t.kich_phim)}`}</O>
            <O nhan="Tính chất in">{chu(t.tinh_chat_in)}</O>
            <O nhan="SL đơn hàng">{fmtNum(t.so_luong_don_hang)}</O>
            <O nhan="Nhà gia công">{chu(t.nha_gia_cong)}</O>
            <O nhan="Hạn giao">{t.han_giao_hang ? new Date(t.han_giao_hang).toLocaleDateString('vi-VN') : '—'}</O>
          </div>
        </div>

        {/* Ngày ca / giờ SX / BTP / GC màu vải — nhập theo LƯỢT IN, lưu vào từng tem (mig 066/068).
            Tem gia công không có các trường này nên bỏ hẳn khối. */}
        {!laGiaCong && (
          <div>
            <h4 className="mb-2 text-sm font-semibold text-ink">Lượt in</h4>
            <div className="grid grid-cols-2 gap-3 rounded-control border border-line p-3">
              <O nhan="Mã ngày ca">{chu(t.ma_ngay_ca)}</O>
              <O nhan="Mã lô">{chu(t.ma_lo)}</O>
              <O nhan="Giờ sản xuất">{t.gio_sx_bd || t.gio_sx_kt ? `${chu(t.gio_sx_bd)} → ${chu(t.gio_sx_kt)}` : '—'}</O>
              <O nhan="GC màu vải">{chu(t.gc_mau_vai)}</O>
              {laTemKieng(t) && (dongKieng(t)
                ? dongKieng(t).map(([k, v]) => <O key={k} nhan={k} xuongDong>{v}</O>)
                : <O nhan="Kiếng"><span className="text-warning">{tieuDeKieng(t)}</span></O>)}
              {/* Vải hủy / thiếu ĐI KÈM TEM (21/10/2026) — số đã gửi ERP cùng tem. Trang Sản xuất có khối nhập riêng bên dưới. */}
              {!layNhan && (
                <>
                  <O nhan="Vải hủy (kèm tem)"><span className={Number(t.sl_vai_huy_tem) ? 'text-danger' : ''}>{fmtNum(t.sl_vai_huy_tem)}</span></O>
                  <O nhan="Vải thiếu (kèm tem)"><span className={Number(t.sl_vai_thieu_tem) ? 'text-warning' : ''}>{fmtNum(t.sl_vai_thieu_tem)}</span></O>
                </>
              )}
              <div>
                <div className="text-xs text-ink-soft">BTP</div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {t.btp_truoc && <Badge tone="info">BTP trước</Badge>}
                  {t.btp_cuoi && <Badge tone="info">BTP cuối</Badge>}
                  {!t.btp_truoc && !t.btp_cuoi && <span className="text-sm text-ink-soft">—</span>}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* SL BỔ SUNG CỦA TEM (16/11/2026, mig 135 — theo từng tem): hiện khi lệnh có đợt vải bổ sung hoặc tem đã có số. */}
        {!laGiaCong && (t.co_dot_bo_sung || t.sl_bo_sung_cty != null || t.sl_bo_sung_khach != null) && (
          <div>
            <h4 className="mb-2 text-sm font-semibold text-ink">Bổ sung</h4>
            <div className="grid grid-cols-3 gap-3 rounded-control border border-amber-300/60 bg-amber-50/40 p-3 dark:bg-amber-950/10">
              <O nhan="Do công ty">{t.sl_bo_sung_cty == null ? '—' : fmtNum(t.sl_bo_sung_cty)}</O>
              <O nhan="Do khách hàng">{t.sl_bo_sung_khach == null ? '—' : fmtNum(t.sl_bo_sung_khach)}</O>
              <O nhan="Tổng bổ sung">{fmtNum((Number(t.sl_bo_sung_cty) || 0) + (Number(t.sl_bo_sung_khach) || 0))}</O>
            </div>
            {!t.co_bs_tem && (
              <p className="mt-1 text-xs text-ink-soft">Chưa chạy migration 135 — số bổ sung chưa lưu theo tem.</p>
            )}
          </div>
        )}

        {!laGiaCong && layNhan && (
          <KhoiVaiTem key={t.id} tem={t} />
        )}

        <div>
          <h4 className="mb-2 text-sm font-semibold text-ink">Sổ cái số lượng</h4>
          {/* 1 tem kiểm/giao NHIỀU LẦN TỪNG PHẦN ⇒ đây mới là số thật (DATABASE.md §11.4). */}
          <div className="grid grid-cols-4 gap-3 rounded-control border border-line p-3">
            {SO_CAI.map(([nhan, k]) => (
              <O key={k} nhan={nhan}>{fmtNum(t[k])}</O>
            ))}
          </div>
        </div>

        {/* Chỉ trang Sản xuất — xem ghi chú ở đầu component. */}
        {layNhan && (
          <div>
            <h4 className="mb-2 text-sm font-semibold text-ink">Phân công &amp; phơi khô</h4>
            {dangTai ? (
              <div className="flex items-center gap-2 py-4 text-sm text-ink-soft">
                <Spinner size={18} /><span>Đang tải dữ liệu nhãn...</span>
              </div>
            ) : !nhan ? (
              <div className="text-sm text-ink-soft">Không lấy được dữ liệu nhãn tem.</div>
            ) : (
              <div className="grid grid-cols-2 gap-3 rounded-control border border-line p-3">
                <O nhan="Ca trưởng" xuongDong><DsTen v={nhan.ca_truong} /></O>
                <O nhan="Chuyền trưởng" xuongDong><DsTen v={nhan.chuyen_truong} /></O>
                <O nhan="Thợ in" xuongDong className="col-span-2"><DsTen v={nhan.tho_in} /></O>
                <O nhan="Bắt đầu in (phiếu)">{fmtDateTime(nhan.tg_bd_in)}</O>
                <O nhan="Bắt đầu phơi">{fmtDateTime(nhan.tg_bd_phoi)}</O>
                <O nhan="Kết thúc phơi">{fmtDateTime(nhan.tg_kt_phoi)}</O>
              </div>
            )}
          </div>
        )}
      </div>
    </SidePanel>
  );
}

// ─── SỬA TEM (25/10/2026, người dùng yêu cầu) ──────────────────────────────────────────────────────────────────
// Sửa SL in (chỉ khi tem CHƯA kiểm) · giờ SX · mã ngày ca; lý do bắt buộc. Backend `PUT /production/tem/:id/sua`
// (`production.service suaTem`) kiểm lại trong transaction (chưa kiểm · trần 110%) rồi gửi lại phiếu in tem sang ERP
// CÙNG IDMES (ERP ghi đè phiếu, không thêm phiếu).
// 28/10/2026 (người dùng: "cho thêm sửa các thông tin trong phân công"): khối PHÂN CÔNG của RIÊNG tem này (ca trưởng ·
//   chuyền trưởng · thợ in · tổ in) — đổ sẵn từ nhãn tem (`GET /production/tem/:id/label`: phân công riêng của tem nếu
//   đã sửa, không thì của phiếu). Lưu = ghi đè riêng tem (không đổi phiếu / tem khác), rồi gửi lại ERP cùng IDMES.
//   29/11/2026: + VẢI HỦY / THIẾU của tem (trước sửa ở khối trong panel — nay khối đó chỉ hiện số). BE ghi sổ vải như cũ
//   (`kiemVaiTem` / `ghiVaiTem`) rồi gửi SF0 1 lần cùng IDMES.
const NGAY_CA_RE = /^\d{6}(C1|C2|C3|D1|D2|HC)$/;
const LOAI_BTP_TEM = [['THUONG', 'Thường'], ['TRUOC', 'BTP trước'], ['CUOI', 'BTP cuối']];
// Dữ liệu cũ lỡ tích cả 2 ô ⇒ tính BTP trước (cùng ưu tiên SF0 `Labtp`, BE `erpGhiInTem`).
const loaiBtpCua = (t) => (t?.btp_truoc ? 'TRUOC' : t?.btp_cuoi ? 'CUOI' : 'THUONG');
const PC_TRONG = { caTruongId: '', chuyenTruong: '', thoIn: '', toInId: '' };
const chuanTho = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean).join(', ');
function SuaTemModal({ tem, onClose, onDaLuu, show }) {
  const [sl, setSl] = useState('');
  const [gioBd, setGioBd] = useState('');
  const [gioKt, setGioKt] = useState('');
  const [maCa, setMaCa] = useState('');
  const [ngayCt, setNgayCt] = useState('');
  const [lyDo, setLyDo] = useState('');
  const [dangLuu, setDangLuu] = useState(false);
  const [loi, setLoi] = useState('');
  const [pcGoc, setPcGoc] = useState(null);     // phân công đang hiện của tem (null = đang tải / lỗi)
  const [pc, setPc] = useState(PC_TRONG);
  const [users, setUsers] = useState([]);
  const [toIns, setToIns] = useState([]);
  const [chuyenGoc, setChuyenGoc] = useState('');  // chuyền đang hiện của tem (riêng của tem nếu đã sửa, không thì của phiếu)
  const [chuyenId, setChuyenId] = useState('');
  const [dsChuyen, setDsChuyen] = useState([]);
  // GC màu vải của tem (đổ sẵn từ nhãn tem; null = đang tải) — gửi ERP SF0 `GCMauvai` khi lưu.
  const [gcGoc, setGcGoc] = useState(null);
  const [gc, setGc] = useState('');
  // SL BỔ SUNG do Công ty / Khách CỦA TEM (16/11/2026, mig 135 — theo từng tem). Chuỗi số; trống = không có.
  const [bsCty, setBsCty] = useState('');
  const [bsKhach, setBsKhach] = useState('');
  // VẢI HỦY / THIẾU của tem (29/11/2026 — chuyển từ khối trong panel về đây). `vaiGoc` = `GET /production/tem/:id/vai`
  //   (null = đang tải / lỗi). Ô để trống = 0 (bản cũ: xóa trống 1 ô ⇒ nút Lưu khóa im, người dùng tưởng không gửi ERP).
  const [vaiGoc, setVaiGoc] = useState(null);
  const [vHuy, setVHuy] = useState('');
  const [vThieu, setVThieu] = useState('');
  const [vDot, setVDot] = useState('');
  // LOẠI BTP (22/12/2026, người dùng: "khi sửa cho thêm chức năng sửa nó là BTP hay BTP cuối"): THUONG | TRUOC | CUOI — gương ô
  //   tích BTP trước / BTP cuối lúc in. Vào / ra BTP trước chỉ khi tem chưa kiểm (BTP trước không đi KCS — BE ẩn / nhả tem ở KCS).
  const [btp, setBtp] = useState('THUONG');
  const temId = tem?.id;
  useEffect(() => {
    if (!tem) return;
    setSl(String(tem.so_luong ?? '')); setGioBd(tem.gio_sx_bd || ''); setGioKt(tem.gio_sx_kt || '');
    setMaCa(tem.ma_ngay_ca || ''); setNgayCt(tem.ngay_ct || ''); setLyDo(''); setLoi('');
    setBsCty(tem.sl_bo_sung_cty == null ? '' : String(tem.sl_bo_sung_cty));
    setBsKhach(tem.sl_bo_sung_khach == null ? '' : String(tem.sl_bo_sung_khach));
    setBtp(loaiBtpCua(tem));
  }, [tem]);
  useEffect(() => {
    if (!temId) return undefined;
    let song = true;
    setPcGoc(null); setPc(PC_TRONG); setChuyenGoc(''); setChuyenId(''); setGcGoc(null); setGc('');
    setVaiGoc(null); setVHuy(''); setVThieu(''); setVDot('');
    getVaiTem(temId).then((r) => {
      if (!song) return;
      const d = r.data || {};
      setVaiGoc(d); setVHuy(String(Number(d.huy) || 0)); setVThieu(String(Number(d.thieu) || 0)); setVDot(d.dot_vai_ve_id || '');
    }).catch(() => { if (song) setVaiGoc(null); });
    getTemLabel(temId).then((r) => {
      if (!song) return;
      const d = r.data || {};
      setChuyenGoc(d.chuyen_id || ''); setChuyenId(d.chuyen_id || '');
      setGcGoc(d.gc_mau_vai || ''); setGc(d.gc_mau_vai || '');
      const g = { caTruongId: d.ca_truong_id || '', chuyenTruong: d.chuyen_truong || '', thoIn: d.tho_in || '', toInId: d.to_in_id || '', rieng: !!d.phan_cong_rieng };
      setPcGoc(g); setPc(g);
    }).catch(() => { if (song) setPcGoc(null); });
    listUserOptions({ limit: 500 }).then((r) => { if (song) setUsers(r.data || []); }).catch(() => {});
    listToIn().then((r) => { if (song) setToIns(r.data || []); }).catch(() => {});
    // Không chuyển tem sản xuất sang chuyền gia công (backend chặn 422).
    listChuyen().then((r) => { if (song) setDsChuyen((r.data || []).filter((c) => c.ma_loai_chuyen !== 'GIA_CONG')); }).catch(() => {});
    return () => { song = false; };
  }, [temId]);
  if (!tem) return null;
  const coToIn = toIns.length > 0;
  const doiPc = !!pcGoc && (
    (pc.caTruongId || '') !== (pcGoc.caTruongId || '') || (pc.chuyenTruong || '').trim() !== (pcGoc.chuyenTruong || '').trim()
    || chuanTho(pc.thoIn) !== chuanTho(pcGoc.thoIn) || (coToIn && (pc.toInId || '') !== (pcGoc.toInId || '')));
  const pcThieuTho = doiPc && !chuanTho(pc.thoIn);
  const loiCt = doiPc ? loiMaNhanVien(pc.chuyenTruong) : ''; const loiTho = doiPc ? loiMaNhanVien(pc.thoIn) : '';
  const khoaSl = !!tem.da_kiem;
  const slSai = !khoaSl && (!/^\d+$/.test(String(sl).trim()) || Number(sl) <= 0);
  const caSai = !!maCa && !NGAY_CA_RE.test(maCa);
  const body = {};
  if (!khoaSl && Number(sl) !== Number(tem.so_luong)) body.soLuong = Number(sl);
  if ((gioBd || '') !== (tem.gio_sx_bd || '')) body.gioBd = gioBd || null;
  if ((gioKt || '') !== (tem.gio_sx_kt || '')) body.gioKt = gioKt || null;
  if (maCa && maCa !== (tem.ma_ngay_ca || '')) body.maNgayCa = maCa;
  // Ngày chứng từ = ngày CT của phiếu in tem đã gửi ERP (27/10/2026) — tem chưa gửi ERP thì không sửa được.
  const coNgayCt = !!tem.ngay_ct;
  if (coNgayCt && ngayCt && ngayCt !== tem.ngay_ct) body.ngayCt = ngayCt;
  if (chuyenId && chuyenId !== chuyenGoc) body.chuyenId = chuyenId;
  // GC màu vải: chỉ gửi khi đổi (xóa trắng = gửi rỗng ⇒ BE xóa).
  if (gcGoc !== null && gc.replace(/\s+/g, ' ').trim() !== gcGoc.trim()) body.gcMauVai = gc.replace(/\s+/g, ' ').trim();
  // SL bổ sung CỦA TEM: chỉ gửi khi đổi; ô trống = xóa số. Σ ≤ SL in (mới) của tem ⇒ không thì khóa nút Lưu (BE kiểm lại).
  const coBs = !!(tem.co_bs_tem && (tem.co_dot_bo_sung || tem.sl_bo_sung_cty != null || tem.sl_bo_sung_khach != null));
  const cuBs = (v) => (v == null ? '' : String(v));
  const doiBs = coBs && (bsCty.trim() !== cuBs(tem.sl_bo_sung_cty) || bsKhach.trim() !== cuBs(tem.sl_bo_sung_khach));
  const slSoSanh = !khoaSl && /^\d+$/.test(String(sl).trim()) ? Number(sl) : Number(tem.so_luong);
  const bsVuot = coBs && (Number(bsCty) || 0) + (Number(bsKhach) || 0) > slSoSanh;
  if (doiBs) {
    body.slBsCty = bsCty.trim() === '' ? null : Number(bsCty);
    body.slBsKhach = bsKhach.trim() === '' ? null : Number(bsKhach);
  }
  if (doiPc) {
    body.phanCong = {
      caTruongId: pc.caTruongId || null, chuyenTruong: pc.chuyenTruong || '', thoIn: pc.thoIn || '',
      ...(coToIn ? { toInId: pc.toInId || null } : {}),
    };
  }
  // Vải hủy / thiếu: chỉ gửi khi đổi. Nhiều đợt vải ⇒ phải chọn đợt (BE kiểm lại).
  const coVai = !!(vaiGoc && vaiGoc.co_cot);
  const soVai = (s) => (String(s).trim() === '' ? 0 : Number(s));
  const vaiSai = coVai && (!/^\d*$/.test(String(vHuy).trim()) || !/^\d*$/.test(String(vThieu).trim()));
  const doiVai = coVai && !vaiSai
    && (soVai(vHuy) !== (Number(vaiGoc.huy) || 0) || soVai(vThieu) !== (Number(vaiGoc.thieu) || 0));
  const vaiNhieuDot = coVai && (vaiGoc.dot_vai || []).length > 1;
  const vaiThieuDot = doiVai && vaiNhieuDot && !vDot;
  if (doiVai) { body.vaiHuy = soVai(vHuy); body.vaiThieu = soVai(vThieu); body.dotVaiId = vDot || null; }
  const btpGoc = loaiBtpCua(tem);
  if (btp !== btpGoc) body.btp = btp;
  // Tem đã kiểm: không vào / ra BTP trước (BE chặn 409) — Thường ↔ BTP cuối vẫn đổi được.
  const khoaBtp = (ma) => khoaSl && ma !== btpGoc && (ma === 'TRUOC' || btpGoc === 'TRUOC');
  const coDoi = Object.keys(body).length > 0;
  const setP = (k, v) => setPc((x) => ({ ...x, [k]: v }));

  const luu = async () => {
    setDangLuu(true); setLoi('');
    try {
      const res = await suaTem(tem.id, { ...body, lyDo: lyDo.trim() });
      const nSau = Number(res.data?.gui_lai_luot_sau) || 0;
      show(res.data?.gui_erp || nSau
        ? `Đã sửa tem ${tem.ma_tem} — đang gửi lại ERP (cùng IDMES)${res.data?.gui_erp ? ' phiếu in tem' : ''}`
          + `${nSau ? `${res.data?.gui_erp ? ' +' : ''} ${nSau} phiếu KCS / sửa đạt / OQC` : ''}`
        : `Đã sửa tem ${tem.ma_tem}`);
      onDaLuu?.();
      onClose();
    } catch (e) { setLoi(e.message || 'Sửa tem thất bại'); }
    finally { setDangLuu(false); }
  };

  return (
    <Modal open={!!tem} onClose={() => (dangLuu ? null : onClose())} size="lg" title={`Sửa tem ${tem.ma_tem}`}
      footer={(
        <>
          <Button chiXemOk variant="ghost" onClick={onClose} disabled={dangLuu}>Hủy</Button>
          <Button onClick={luu} loading={dangLuu} disabled={!coDoi || slSai || caSai || pcThieuTho || !!loiCt || !!loiTho || bsVuot || vaiSai || vaiThieuDot || !lyDo.trim()}>Lưu &amp; gửi ERP</Button>
        </>
      )}>
      <div className="space-y-3">
        <div className="text-sm text-ink-soft">{tem.ma_lenh_san_xuat} · {tem.ma_phan} · {tem.ten_chuyen || tem.ma_chuyen || ''}</div>
        <Field label="Số lượng in (pcs)">
          <Input type="number" min="1" inputMode="numeric" value={sl} disabled={khoaSl} onChange={(e) => setSl(e.target.value)} />
        </Field>
        <Field label="Chuyền" hint="Chỉ đổi chuyền của RIÊNG tem này (nhãn, báo cáo, gửi ERP) — phiếu và các tem khác giữ nguyên.">
          <ChuyenPicker chuyen={dsChuyen} value={chuyenId} onChange={setChuyenId} />
        </Field>
        {khoaSl && <p className="-mt-2 text-xs text-amber-700 dark:text-amber-400">Tem đã kiểm (KCS) — không sửa số lượng được.</p>}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Từ giờ"><TimeSelect value={gioBd} onChange={setGioBd} minuteStep={1} /></Field>
          <Field label="Đến giờ"><TimeSelect value={gioKt} onChange={setGioKt} minuteStep={1} /></Field>
        </div>
        <Field label="Loại tem (BTP)" hint="BTP trước = in 1 đầu tấm vải, không đi KCS (chỉ kiểm tem BTP cuối) · BTP cuối = in đầu còn lại.">
          <div className="flex flex-wrap gap-2">
            {LOAI_BTP_TEM.map(([ma, ten]) => (
              <label key={ma} title={khoaBtp(ma) ? 'Tem đã kiểm (KCS) — không đổi vào / ra BTP trước được' : undefined}
                className={`flex items-center gap-1.5 rounded-control border px-3 py-1.5 text-sm ${btp === ma ? 'border-primary bg-primary-wash text-primary' : 'border-line text-ink'}
                  ${khoaBtp(ma) ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}>
                <input type="radio" name="loai-btp" className="accent-primary" checked={btp === ma} disabled={khoaBtp(ma)}
                  onChange={() => setBtp(ma)} />
                {ten}
              </label>
            ))}
          </div>
        </Field>
        {btp !== btpGoc && (btp === 'TRUOC' || btpGoc === 'TRUOC') && (
          <p className="-mt-2 text-xs text-amber-700 dark:text-amber-400">
            {btp === 'TRUOC' ? 'Tem sẽ ẨN khỏi KCS (tem BTP trước không kiểm — chỉ kiểm tem BTP cuối).'
              : 'Tem sẽ VÀO lại KCS; SL tem tính vào phần in thường (kiểm lại trần 110% SL release).'}
          </p>
        )}
        <Field label="Mã ngày ca (vd 261025C1)">
          <Input value={maCa} onChange={(e) => setMaCa(e.target.value.toUpperCase().replace(/\s+/g, ''))}
            className={caSai ? 'border-danger' : ''} placeholder="YYMMDD + C1/C2/C3/D1/D2/HC" />
        </Field>
        {caSai && <p className="-mt-2 text-xs text-danger">Mã ngày ca phải đúng 8 ký tự: YYMMDD + C1·C2·C3·D1·D2·HC</p>}
        <Field label="GC màu vải">
          <Input value={gc} maxLength={200} disabled={gcGoc === null} placeholder={gcGoc === null ? 'Đang tải…' : 'Ghi chú màu vải (trống = không có)'}
            onChange={(e) => setGc(e.target.value)} />
        </Field>
        <Field label="Ngày chứng từ (gửi ERP)">
          <Input type="date" value={ngayCt} disabled={!coNgayCt} onChange={(e) => setNgayCt(e.target.value)} />
        </Field>
        {!coNgayCt && <p className="-mt-2 text-xs text-ink-soft">Tem chưa gửi phiếu in tem sang ERP — chưa có ngày chứng từ để sửa.</p>}
        <div className="space-y-2 rounded-control border border-line p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-semibold text-ink">Phân công của tem này</h4>
            {pcGoc?.rieng && <Badge tone="info">Đã sửa riêng cho tem</Badge>}
          </div>
          {!pcGoc ? (
            <div className="flex items-center gap-2 text-sm text-ink-soft"><Spinner size={16} />Đang tải phân công…</div>
          ) : (
            <>
              <Field label="Ca trưởng">
                <SearchableSelect value={pc.caTruongId} onChange={(v) => setP('caTruongId', v || '')} options={users}
                  getValue={(u) => u.id} getLabel={tenMsnv}
                  getSearch={(u) => `${u.ho_ten || ''} ${u.ten_dang_nhap || ''}`} placeholder="Gõ tên hoặc MSNV để tìm..." />
              </Field>
              {/* 02/12/2026: người chọn từ tài khoản lưu "Tên - MSNV" (`tenMsnv`, như phân công ở Xác nhận chạy). */}
              <Field label="Chuyền trưởng">
                <SearchableSelect chapNhanTuDo value={pc.chuyenTruong} onChange={(v) => setP('chuyenTruong', v || '')} options={users}
                  getValue={tenMsnv} getLabel={tenMsnv}
                  getSearch={(u) => `${u.ho_ten || ''} ${u.ten_dang_nhap || ''}`} placeholder="Gõ tên hoặc MSNV để tìm..." />
              </Field>
              {loiCt && <p className="-mt-1 text-xs font-medium text-danger">{loiCt}</p>}
              <Field label="Thợ in">
                <NhieuNguoiSelect value={pc.thoIn} onChange={(v) => setP('thoIn', v)} options={users} getLabel={tenMsnv}
                  placeholder="Gõ tên hoặc MSNV thợ in để tìm rồi chọn / Enter..." />
              </Field>
              {loiTho && <p className="-mt-1 text-xs font-medium text-danger">{loiTho}</p>}
              {pcThieuTho && <p className="-mt-1 text-xs text-danger">Thợ in không được để trống.</p>}
              {coToIn && (
                <Field label="Tổ in">
                  <SearchableSelect moNgay value={pc.toInId} onChange={(v) => setP('toInId', v || '')} options={toIns}
                    getValue={(t) => t.id} getLabel={(t) => `${t.ma_to} — ${t.ten_to}`} getSearch={(t) => `${t.ma_to} ${t.ten_to}`}
                    placeholder="Chọn tổ in..." />
                </Field>
              )}
              <p className="text-xs text-ink-soft">Chỉ đổi phân công của RIÊNG tem này (nhãn + dữ liệu gửi ERP) — phiếu và các tem khác giữ nguyên.</p>
            </>
          )}
        </div>
        {coBs && (
          <div className="space-y-2 rounded-control border border-line p-3">
            <h4 className="text-sm font-semibold text-ink">SL bổ sung của tem này (do đâu)</h4>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Do Công ty">
                <Input inputMode="numeric" value={bsCty} placeholder="0" className={bsVuot ? 'border-danger' : ''}
                  onChange={(e) => setBsCty(e.target.value.replace(/[^\d]/g, ''))} />
              </Field>
              <Field label="Do Khách hàng">
                <Input inputMode="numeric" value={bsKhach} placeholder="0" className={bsVuot ? 'border-danger' : ''}
                  onChange={(e) => setBsKhach(e.target.value.replace(/[^\d]/g, ''))} />
              </Field>
            </div>
            {bsVuot && <p className="text-xs text-danger">Tổng bổ sung lớn hơn SL in của tem ({fmtNum(slSoSanh)}).</p>}
            <p className="text-xs text-ink-soft">Số của RIÊNG tem này — lưu xong gửi lại phiếu in tem (SF0) của tem sang ERP cùng IDMES.</p>
          </div>
        )}
        {coVai && (
          <div className="space-y-2 rounded-control border border-line p-3">
            <h4 className="text-sm font-semibold text-ink">Vải hủy / thiếu (tem đại diện của đợt vải)</h4>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Vải hủy (pcs)">
                <Input inputMode="numeric" value={vHuy} placeholder="0" className={vaiSai ? 'border-danger' : ''}
                  onChange={(e) => setVHuy(e.target.value.replace(/[^\d]/g, ''))} />
              </Field>
              <Field label="Vải thiếu (pcs)">
                <Input inputMode="numeric" value={vThieu} placeholder="0" className={vaiSai ? 'border-danger' : ''}
                  onChange={(e) => setVThieu(e.target.value.replace(/[^\d]/g, ''))} />
              </Field>
            </div>
            {vaiNhieuDot && (
              <Field label="Đợt vải của phần in">
                <Select value={vDot} onChange={(e) => setVDot(e.target.value)}>
                  <option value="">— Chọn đợt vải —</option>
                  {vaiGoc.dot_vai.map((d) => (
                    <option key={d.dot_vai_ve_id} value={d.dot_vai_ve_id}>
                      {[d.ma_phan, d.ma_dot_vai, d.mau_vai].filter(Boolean).join(' · ')}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            {vaiThieuDot && <p className="text-xs text-danger">Chọn đợt vải để ghi số hủy / thiếu.</p>}
            <p className="text-xs text-ink-soft">
              Đang ghi: hủy {fmtNum(vaiGoc.huy)} · thiếu {fmtNum(vaiGoc.thieu)}. Ô để trống = 0. Đổi hủy sang thiếu: sửa cả 2 ô.
            </p>
          </div>
        )}
        <Field label="Lý do sửa" required>
          <Textarea rows={2} value={lyDo} onChange={(e) => setLyDo(e.target.value)} placeholder="Vì sao sửa tem (vd: nhập nhầm số lượng / ca)..." />
        </Field>
        <p className="text-xs text-ink-soft">Lưu xong hệ thống gửi lại phiếu in tem sang ERP cùng IDMES — ERP cập nhật phiếu cũ, không tạo phiếu mới.</p>
        {loi && <p className="text-sm text-danger">{loi}</p>}
      </div>
    </Modal>
  );
}

// ─── IN LẠI TEM (25/10/2026) — giữ nguyên mã tem, ghi `log_tem` (lý do bắt buộc), in đúng đường in thật. ─────────
function InLaiTemModal({ tem, onClose, onDaIn, show }) {
  const [lyDo, setLyDo] = useState('');
  const [dangIn, setDangIn] = useState(false);
  useEffect(() => { if (tem) setLyDo(''); }, [tem]);
  if (!tem) return null;
  const inLai = async () => {
    // ⚠ Mở SẴN cửa sổ in trong cú bấm (trước mọi await) — mở sau await là trình duyệt chặn popup.
    let w;
    try { w = moSanCuaSoIn(); } catch (e) { show(e.message, 'error'); return; }
    setDangIn(true);
    try {
      await reprintTem(tem.id, lyDo.trim());
      const nhan = (await getTemLabel(tem.id)).data;
      await printTemLabel(nhan, w);
      show(`Đã in lại tem ${tem.ma_tem} (giữ nguyên mã)`);
      onDaIn?.();
      onClose();
    } catch (e) {
      dongCuaSoIn(w);
      show(e.message || 'In lại thất bại', 'error');
    } finally { setDangIn(false); }
  };
  return (
    <Modal open={!!tem} onClose={() => (dangIn ? null : onClose())} size="sm" title={`In lại tem ${tem.ma_tem}`}
      footer={(
        <>
          <Button chiXemOk variant="ghost" onClick={onClose} disabled={dangIn}>Hủy</Button>
          <Button onClick={inLai} loading={dangIn} disabled={!lyDo.trim()}>In lại tem</Button>
        </>
      )}>
      <p className="mb-3 text-sm text-ink-soft">In lại nhãn — <b>giữ nguyên mã tem</b>, không đổi số lượng / sổ cái, không gửi ERP.</p>
      <Field label="Lý do in lại" required>
        <Textarea rows={3} value={lyDo} autoFocus onChange={(e) => setLyDo(e.target.value)} placeholder="vd: tem rách, mờ..." />
      </Field>
    </Modal>
  );
}

// ─── KHỐI VẢI HỦY / THIẾU CỦA TEM (21/10/2026) — CHỈ HIỂN THỊ (29/11/2026) ─────────────────────────────────────────
// Hủy / thiếu là số của ĐỢT VẢI của phần in; tem chỉ là TEM ĐẠI DIỆN mang số đó sang ERP. 29/11/2026 người dùng: sửa
//   ô ở đây dễ nhầm (xóa trống 1 ô ⇒ nút Lưu khóa im, tưởng "không link ERP") ⇒ khối chỉ HIỆN số; sửa ở nút "Sửa" của
//   dòng tem (`SuaTemModal` → `PUT /production/tem/:id/sua` ghi sổ vải + gửi lại SF0 cùng IDMES 1 lần).
function KhoiVaiTem({ tem }) {
  const [du, setDu] = useState(null);       // dữ liệu từ `GET /production/tem/:id/vai`
  const [loi, setLoi] = useState('');
  const temId = tem.id;

  useEffect(() => {
    let song = true;
    setDu(null); setLoi('');
    getVaiTem(temId)
      .then((res) => { if (song) setDu(res.data); })
      .catch((e) => { if (song) setLoi(e.message || 'Không tải được số vải hủy / thiếu'); });
    return () => { song = false; };
  }, [temId, tem.sl_vai_huy_tem, tem.sl_vai_thieu_tem]);

  return (
    <div>
      <h4 className="mb-2 text-sm font-semibold text-ink">Vải hủy / thiếu (theo đợt vải · tem đại diện)</h4>
      <div className="rounded-control border border-line p-3">
        {loi ? (
          <div className="text-sm text-danger">{loi}</div>
        ) : !du ? (
          <div className="flex items-center gap-2 py-2 text-sm text-ink-soft"><Spinner size={18} /><span>Đang tải...</span></div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <O nhan="Vải hủy">
              <span className={Number(du.co_cot ? du.huy : tem.sl_vai_huy_tem) ? 'text-danger' : ''}>
                {fmtNum(du.co_cot ? du.huy : tem.sl_vai_huy_tem)}
              </span>
            </O>
            <O nhan="Vải thiếu">
              <span className={Number(du.co_cot ? du.thieu : tem.sl_vai_thieu_tem) ? 'text-warning' : ''}>
                {fmtNum(du.co_cot ? du.thieu : tem.sl_vai_thieu_tem)}
              </span>
            </O>
            <div className="col-span-2 text-xs text-ink-soft">
              Sửa vải hủy / thiếu ở nút <b>Sửa</b> của dòng tem — lưu xong tự gửi lại phiếu in tem sang ERP (cùng IDMES).
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
