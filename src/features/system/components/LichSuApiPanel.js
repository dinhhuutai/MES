import { useCallback, useEffect, useState } from 'react';
import SidePanel from '../../../components/common/SidePanel';
import DataTable from '../../../components/common/DataTable';
import Pagination from '../../../components/common/Pagination';
import Badge from '../../../components/common/Badge';
import Button from '../../../components/common/Button';
import Icon from '../../../components/common/Icon';
import Spinner from '../../../components/common/Spinner';
import { inputClass, Select } from '../../../components/common/controls';
import { GOI_Y_SO_LUONG, loiLocSoLuong, soLuongGui } from '../../../utils/locSoLuong';
import Toast from '../../../components/common/Toast';
import useToast from '../../../hooks/useToast';
import usePermissions from '../../../hooks/usePermissions';
import { lichSuApi, guiLaiApi } from '../../../services/caiDatApiService';
import { ngayLocalISO } from '../../../utils/format';
import SuaGuiLaiModal from './SuaGuiLaiModal';
import FieldFilters, { FilterToggle } from '../../../components/common/FieldFilters';
import NgayInput from '../../../components/common/NgayInput';

// LỌC THEO TRƯỜNG (26/10/2026, người dùng yêu cầu) — lọc Ở SERVER (`caidatapi.repository dkTruongSql`): mỗi lượt quy về
//   tem / lượt KCS·Sửa·OQC / phiếu giao / lệnh rồi tới phần in; khóa = tên query backend nhận.
// ⚠ Lượt không gắn bản ghi (xin mã tem, hủy vải theo lô) chỉ lọc được Code phần / Ngày ca / Chuyền theo thân đã gửi.
const LOC_LICH_SU = [
  { key: 'codePhan', label: 'Code phần' },
  { key: 'ngayCa', label: 'Ngày ca (vd 261026D1)' },
  { key: 'chuyen', label: 'Chuyền' },
  { key: 'don', label: 'Đơn hàng / PO' },
  { key: 'maHang', label: 'Mã hàng' },
  { key: 'kich', label: 'Kích vải / phim' },
  { key: 'mau', label: 'Màu vải' },
];

// LỌC SỐ LƯỢNG + KẾT QUẢ (06/11/2026, người dùng: "lịch sử lọc theo số lượng in, lọc những IDMES gửi sang ERP bị lỗi") —
//   lọc Ở SERVER trên LẦN GỬI MỚI NHẤT của lượt (`caidatapi.repository lichSu`). SL = `gui.Soluong`, chỉ 5 kênh 20 tham số
//   có; nhãn theo nghĩa số đó ở từng kênh (khóa = mã API).
const NHAN_SO_LUONG = {
  ERP_GHI_IN_TEM: 'SL in',
  ERP_GUI_TEM_GIA_CONG: 'SL đạt',
  ERP_GUI_KIEM_PHAM: 'SL đạt',
  ERP_GUI_SUA_DAT: 'SL sửa đạt',
  ERP_GUI_NHAN_SUA: 'SL nhận sửa',
  ERP_GUI_TICH_GIAO: 'SL tích giao',
  ERP_GUI_OQC: 'SL qua giao',
};
const KET_QUA_LOC = [
  { v: '', label: 'Mọi kết quả' },
  { v: 'LOI', label: 'Đang lỗi' },
  { v: 'TUNG_LOI', label: 'Từng lỗi, đã gửi được' },
  { v: 'OK', label: 'Thành công' },
];

// 5 API ĐẨY dữ liệu có nút "Gửi lại ERP" từng dòng (gương backend `caidatapi/guiLai.js` MA_GUI_LAI).
// API XIN SỐ (mã tem, ID phiếu giao) KHÔNG có — gọi lại là tiêu thêm 1 số của ERP.
const CO_GUI_LAI = new Set(['ERP_GHI_IN_TEM', 'ERP_GUI_PHIEU_GIAO', 'ERP_GUI_PHAN_LOAI_LOI', 'ERP_GUI_SUA_DAT', 'ERP_GUI_KIEM_PHAM', 'ERP_GUI_TEM_GIA_CONG', 'ERP_GUI_DS_HUY_VAI', 'ERP_GUI_OQC', 'ERP_GUI_RELEASE_1', 'ERP_GUI_HUY_IDMES', 'ERP_GUI_HUY_RELEASE_1', 'ERP_GUI_NHAN_SUA', 'ERP_GUI_TICH_GIAO']);
// API mà cột "mã" chứa MÃ LỆNH (backend ghi danh sách mã lệnh vào `ma_tem` của dòng lịch sử).
const MA_LA_LENH = new Set(['ERP_GUI_RELEASE_1', 'ERP_GUI_HUY_RELEASE_1']);

// ─────────────────────────────────────────────────────────────────────────────
// LỊCH SỬ GỌI API ERP — dựng theo đúng khuôn màn *Đồng bộ ERP* (bảng + lọc ngày + phân trang +
// bấm 1 dòng để xem dữ liệu gốc), nhưng thêm 2 thứ mà màn kia không cần:
//   · cột **IDMES** đứng ngay sau thời gian — đây là KHÓA ĐỐI SOÁT MES ↔ ERP, có nút copy;
//   · ô tìm theo IDMES / mã tem, vì lúc đối soát người dùng cầm đúng 2 mã đó trên tay.
// ─────────────────────────────────────────────────────────────────────────────

const fmtDt = (t) => (t ? new Date(t).toLocaleString('vi-VN') : '—');

// ⚠ 26/10/2026 — 1 DÒNG = 1 LƯỢT (backend gộp mọi lần gửi cùng ID kết nối: lần đầu + "Gửi lại" / "Sửa & gửi").
//   Mỗi lần gửi có thể tự thử lại vài lần (timeout / lỗi ERP) — các lần thử hỏng nằm ở `cac_lan_loi`.
//   Trả { lanGui, lanThu, soLoi }: thành công ở LẦN GỬI thứ mấy (trong `so_lan_gui`) · lần THỬ thứ mấy của lần đó ·
//   tổng số lần hỏng trước đó (lần gửi cũ không ghi `cac_lan_loi` — trước 26/10 — tính theo `so_lan_thu`, thiếu thì 1).
function tomTatLuot(r) {
  const ds = Array.isArray(r.cac_lan_gui) && r.cac_lan_gui.length
    ? r.cac_lan_gui : [{ thanh_cong: r.thanh_cong, so_lan_thu: r.so_lan_thu, cac_lan_loi: r.chi_tiet?.cac_lan_loi }];
  const iOk = ds.findIndex((x) => x.thanh_cong);
  const hong = (x) => (Array.isArray(x.cac_lan_loi) ? x.cac_lan_loi.length : (x.thanh_cong ? 0 : (x.so_lan_thu || 1)));
  const truoc = iOk < 0 ? ds : ds.slice(0, iOk + 1);
  return {
    ds, lanGui: iOk + 1, lanThu: iOk >= 0 ? (ds[iOk].so_lan_thu || 1) : null,
    soLoi: truoc.reduce((a, x) => a + hong(x), 0),
  };
}

// Ô "Kết quả": kết quả của lần gửi MỚI NHẤT + dòng nhỏ "lần thứ mấy thành công / bao nhiêu lần lỗi".
// `hang` (06/11/2026) = hàng đợi tự gửi lại của kênh (backend `tu_gui_lai`: { co, toi_da, chay }) ⇒ dòng lỗi ghi thêm
//   "chờ tự gửi lại (lần k/5)" / "đã gửi đủ 5 lần — gửi lại bằng tay" / lý do hàng đợi bỏ qua.
function KetQuaLuot({ r, hang }) {
  const t = tomTatLuot(r);
  const nhieuGui = t.ds.length > 1;
  let ghi = '';
  if (r.thanh_cong) {
    if (t.soLoi > 0) ghi = `${nhieuGui ? `lần gửi ${t.lanGui}/${t.ds.length}, ` : ''}lần thử ${t.lanThu} · ${t.soLoi} lần lỗi trước`;
    else if (nhieuGui) ghi = `gửi ${t.ds.length} lần`;
  } else {
    ghi = r.co_thanh_cong ? 'lần gửi lại mới nhất lỗi — trước đó đã thành công' : `${t.soLoi} lần lỗi${nhieuGui ? ` · ${t.ds.length} lần gửi` : ''}`;
  }
  let hangDoi = '';
  if (!r.thanh_cong && hang && hang.co && /^\d+$/.test(String(r.id_mes || ''))) {
    const n = Number(r.so_lan_gui) || 1;
    if (r.tu_gui_lai_bo_qua) hangDoi = `không tự gửi lại: ${r.tu_gui_lai_bo_qua}`;
    else if (n >= hang.toi_da) hangDoi = `đã gửi đủ ${hang.toi_da} lần — gửi lại bằng tay`;
    else if (hang.chay) hangDoi = `chờ tự gửi lại (lần ${n + 1}/${hang.toi_da})`;
  }
  return (
    <div className="leading-tight">
      {r.thanh_cong
        ? <Badge tone="success">Thành công</Badge>
        : r.co_thanh_cong ? <Badge tone="warning">Lỗi</Badge> : <Badge tone="danger">Lỗi</Badge>}
      {ghi && <div className={`mt-0.5 whitespace-nowrap text-[11px] ${r.thanh_cong ? 'text-ink-soft' : 'text-danger'}`}>{ghi}</div>}
      {hangDoi && <div className="mt-0.5 max-w-[220px] text-[11px] text-ink-soft" title={hangDoi}>{hangDoi}</div>}
    </div>
  );
}

// Chi tiết: từng lần gửi (cũ → mới), trong mỗi lần là các lần thử hỏng rồi lần thử thành công.
function CacLanGui({ r }) {
  const { ds } = tomTatLuot(r);
  if (ds.length <= 1 && !(ds[0]?.cac_lan_loi || []).length) return null;
  return (
    <div>
      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-soft">Các lần gửi · các lần lỗi</p>
      <ol className="space-y-2 rounded-control border border-line bg-surface-muted p-3 text-xs">
        {ds.map((g, i) => (
          <li key={g.id || i}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-ink">Lần gửi {i + 1}</span>
              <span className="text-ink-soft">
                {fmtDt(g.thoi_gian)}{g.nguoi ? ` · ${g.nguoi}` : ''}{g.sua_tay ? ' · sửa tay' : ''}
                {g.tu_gui_lai ? (g.tu_gui_lai.don_trung ? ' · hệ thống tự gửi lại để dọn phiếu trùng sau timeout' : ' · hệ thống tự gửi lại') : ''}
              </span>
              {g.thanh_cong
                ? <Badge tone="success">Thành công{g.so_lan_thu ? ` ở lần thử ${g.so_lan_thu}` : ''}</Badge>
                : <Badge tone="danger">Lỗi{g.so_lan_thu ? ` sau ${g.so_lan_thu} lần thử` : ''}</Badge>}
            </div>
            {(g.cac_lan_loi || []).length > 0 ? (
              <ul className="mt-1 space-y-0.5 pl-4">
                {g.cac_lan_loi.map((x) => (
                  <li key={x.lan} className="break-all text-danger">
                    Lần thử {x.lan} ✗ {fmtDt(x.tg)}{x.ms != null ? ` · ${(x.ms / 1000).toFixed(1)}s` : ''}{x.timeout ? ' · TIMEOUT' : ''} — {x.loi}
                  </li>
                ))}
              </ul>
            ) : (!g.thanh_cong && g.loi && <div className="mt-1 break-all pl-4 text-danger">{g.loi}</div>)}
          </li>
        ))}
      </ol>
    </div>
  );
}

// Ô mã cần copy nhanh (IDMES / mã tem): 1 chạm là có thể dán sang màn tra cứu của ERP.
function MaCopy({ v, manh }) {
  const [xong, setXong] = useState(false);
  if (!v) return <span className="text-ink-soft">—</span>;
  const chep = (e) => {
    e.stopPropagation();
    try {
      navigator.clipboard.writeText(String(v));
      setXong(true);
      setTimeout(() => setXong(false), 1200);
    } catch { /* trình duyệt chặn clipboard — bỏ qua, người dùng vẫn bôi đen chép tay được */ }
  };
  return (
    <button type="button" onClick={chep} title="Bấm để chép"
      className={`group inline-flex items-center gap-1 font-mono ${manh ? 'font-semibold text-ink' : 'text-ink-soft'} hover:text-primary`}>
      {v}
      <Icon name={xong ? 'check' : 'copy'} size={12}
        className={xong ? 'text-success' : 'opacity-0 transition-opacity group-hover:opacity-100'} />
    </button>
  );
}

function KhoiJson({ nhan, giaTri }) {
  if (giaTri == null || giaTri === '') return null;
  const text = typeof giaTri === 'string' ? giaTri : JSON.stringify(giaTri, null, 2);
  return (
    <div>
      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-soft">{nhan}</p>
      <pre className="max-h-[40vh] overflow-auto rounded-control border border-line bg-surface-muted p-3 text-xs leading-relaxed text-ink whitespace-pre-wrap break-all">
        {text}
      </pre>
    </div>
  );
}

export default function LichSuApiPanel({ open, onClose, ma, ten, laGhiInTem }) {
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [page, setPage] = useState(1);
  // Mở lịch sử lọc sẵn NGÀY = HÔM NAY (29/10/2026, người dùng: phân trang quá dài, như Danh sách tem in) — bấm ✕ ⇒ mọi ngày.
  const [date, setDate] = useState(() => ngayLocalISO(new Date()));
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [chon, setChon] = useState(null); // dòng đang mở chi tiết
  const [dangGui, setDangGui] = useState(null); // id dòng đang gửi lại
  const [dongSua, setDongSua] = useState(null); // dòng đang mở hộp "Sửa & gửi lại" (21/10/2026)
  const [loc, setLoc] = useState({});           // lọc theo trường (26/10/2026) — `LOC_LICH_SU` (+ `soLuong` 06/11/2026)
  const [moLoc, setMoLoc] = useState(false);
  const [ketQua, setKetQua] = useState('');     // 06/11/2026 — `KET_QUA_LOC`
  const [hang, setHang] = useState(null);       // hàng đợi tự gửi lại của kênh (06/11/2026)
  const { toast, show } = useToast();
  const { can } = usePermissions();
  const guiLaiDuoc = CO_GUI_LAI.has(ma) && can('WORKFLOW_MANAGE');
  const nhanMa = MA_LA_LENH.has(ma) ? 'Mã lệnh' : 'Mã tem';
  const nhanSl = NHAN_SO_LUONG[ma] || '';
  const truongLoc = nhanSl
    ? [{ key: 'soLuong', label: nhanSl, placeholder: GOI_Y_SO_LUONG, kiem: loiLocSoLuong }, ...LOC_LICH_SU]
    : LOC_LICH_SU;
  const soLoc = Object.values(loc).filter((v) => String(v || '').trim()).length;

  const load = useCallback(async () => {
    if (!open || !ma) return;
    setLoading(true);
    try {
      const { soLuong, ...con } = loc;
      const locGui = Object.fromEntries(Object.entries(con).filter(([, v]) => String(v || '').trim()));
      // SL sai dạng ⇒ không gửi (ô đã báo đỏ); API không có số lượng ⇒ không bao giờ gửi.
      const sl = NHAN_SO_LUONG[ma] ? soLuongGui(soLuong) : '';
      const res = await lichSuApi(ma, {
        date: date || undefined, search: search || undefined, ...locGui,
        soLuong: sl || undefined, ketQua: ketQua || undefined, page, limit: 20,
      });
      setRows(res.data.items || []);
      setMeta(res.data.meta || { page: 1, totalPages: 1, total: 0 });
      setHang(res.data.tu_gui_lai || null);
    } catch {
      setRows([]);
    } finally { setLoading(false); }
  }, [open, ma, date, search, loc, ketQua, page]);
  // Gõ ô tìm / ô lọc ⇒ chờ 350 ms mới tải (lọc theo trường phải dò ngược về phần in — đừng bắn mỗi phím).
  useEffect(() => { const t = setTimeout(load, 350); return () => clearTimeout(t); }, [load]);

  // Mở panel cho API khác / đóng rồi mở lại ⇒ về trang 1, bỏ chi tiết đang xem. API mới không có số lượng ⇒ bỏ ô SL đang
  //   lọc (không thì chip "SL" treo mà không có ô để xóa).
  useEffect(() => {
    if (!open) return;
    setPage(1); setChon(null); setDate(ngayLocalISO(new Date()));
    if (!NHAN_SO_LUONG[ma]) setLoc((s) => (s.soLuong ? Object.fromEntries(Object.entries(s).filter(([k]) => k !== 'soLuong')) : s));
  }, [open, ma]);

  const guiLai = async (r) => {
    setDangGui(r.id);
    try {
      const res = await guiLaiApi(ma, r.id);
      const d = res.data || {};
      show(d.ma_phieu_giao ? `Đã gửi lại phiếu ${d.ma_phieu_giao} sang ERP${d.doi_ma ? ' (đã xin ID mới từ ERP)' : ''}` : 'Đã gửi lại sang ERP');
    } catch (e) { show(e.message || 'Gửi lại thất bại', 'error'); } finally { setDangGui(null); load(); }
  };

  const columns = [
    { key: 'thoi_gian', header: 'Thời gian', render: (r) => fmtDt(r.thoi_gian) },
    {
      key: 'thanh_cong',
      header: 'Kết quả',
      render: (r) => <KetQuaLuot r={r} hang={hang} />,
    },
    // ID KẾT NỐI đứng ngay sau kết quả — thứ người dùng cần nhất khi đối soát 2 bên (27/09/2026: mọi API
    //   đều có — IDMES · ID phiếu giao · mã ERP cấp · ID lượt kéo).
    { key: 'id_mes', header: 'ID kết nối', render: (r) => <MaCopy v={r.id_mes} manh /> },
    { key: 'ma_tem', header: nhanMa, render: (r) => <MaCopy v={r.ma_tem} /> },
    // SỐ LƯỢNG đã gửi (`gui.Soluong` của lần gửi mới nhất, 06/11/2026) — chỉ 5 kênh 20 tham số.
    ...(nhanSl ? [{
      key: 'so_luong', header: nhanSl, className: 'text-right tabular-nums', headerClassName: 'text-right',
      render: (r) => (r.so_luong == null || r.so_luong === '' ? '—' : Number(r.so_luong).toLocaleString('vi-VN')),
    }] : []),
    {
      key: 'thoi_gian_ms',
      header: 'Mất',
      className: 'text-right tabular-nums',
      render: (r) => (r.thoi_gian_ms == null ? '—' : `${(r.thoi_gian_ms / 1000).toFixed(1)}s`),
    },
    {
      key: 'so_lan_thu',
      header: 'Lần gửi · thử',
      className: 'text-right tabular-nums',
      // Lần gửi mới nhất / tổng số lần gửi của lượt · lần thử của lần gửi mới nhất.
      render: (r) => {
        const n = Number(r.so_lan_gui) || 1;
        const thu = r.so_lan_thu == null ? '—' : r.so_lan_thu;
        return n > 1 ? `${n} lần · thử ${thu}` : thu;
      },
    },
    { key: 'nguoi', header: 'Người', render: (r) => r.nguoi || '—' },
    // ⚠ ERP NÓI GÌ — có ở CẢ dòng thành công lẫn dòng lỗi (19/08/2026). Trước đây chỉ dòng lỗi mới
    //   hiện gì đó, mà lại là chuỗi lỗi của MES chứ không phải câu của ERP.
    {
      key: 'erp_message',
      header: 'ERP trả lời',
      render: (r) => {
        // `returnValue` là mã RETURN của stored procedure. Router ERP vẫn trả success=true khi proc
        // trả mã khác 0 ⇒ tô vàng để rà được những lượt "thành công mà proc không đồng ý".
        const rv = r.erp_return_value;
        const rvLoi = rv != null && String(rv) !== '0';
        if (!r.erp_message && !r.erp_error && rv == null) return <span className="text-ink-soft">—</span>;
        return (
          <div className="leading-tight">
            {r.erp_message && (
              <div className={`text-xs ${r.thanh_cong ? 'text-ink' : 'text-danger'}`} title={r.erp_message}>
                {r.erp_message}
              </div>
            )}
            {r.erp_error && (
              <div className="mt-0.5 line-clamp-2 text-[11px] text-danger" title={r.erp_error}>{r.erp_error}</div>
            )}
            {rv != null && (
              <div className={`mt-0.5 text-[11px] ${rvLoi ? 'font-semibold text-warning' : 'text-ink-soft'}`}
                title={rvLoi ? 'Stored procedure trả về mã khác 0 — ERP nhận nhưng proc không xử lý bình thường' : ''}>
                returnValue: {String(rv)}{rvLoi ? ' ⚠' : ''}
              </div>
            )}
          </div>
        );
      },
    },
    {
      key: 'loi',
      header: 'Lỗi (phía MES)',
      render: (r) => (r.loi
        ? <span className="line-clamp-2 text-xs text-danger" title={r.loi}>{r.loi}</span>
        : <span className="text-ink-soft">—</span>),
    },
    ...(guiLaiDuoc ? [{
      key: 'gui_lai', header: '', className: 'text-right',
      render: (r) => (
        <div className="flex justify-end gap-1">
          {/* Sửa & gửi lại: chỉ dòng có lưu thân đã gửi (dòng "chưa gửi" chỉ có 1 trường thì backend báo 409). */}
          {(r.chi_tiet?.gui || r.chi_tiet?.payload) && (
            <Button variant="ghost" icon="pencil" className="whitespace-nowrap px-2.5 py-1 text-xs"
              disabled={!!dangGui} onClick={(e) => { e.stopPropagation(); setDongSua(r); }}>
              Sửa & gửi
            </Button>
          )}
          <Button variant={r.thanh_cong ? 'ghost' : 'secondary'} icon="rotate-cw" className="whitespace-nowrap px-2.5 py-1 text-xs"
            loading={dangGui === r.id} disabled={!!dangGui}
            title="Gửi lại cùng ID kết nối — giữ ĐÚNG ngày giờ (Ngày CT, ngày ca, từ giờ / đến giờ…) của lần gửi cũ"
            onClick={(e) => { e.stopPropagation(); guiLai(r); }}>
            Gửi lại ERP
          </Button>
        </div>
      ),
    }] : []),
  ];

  return (
    <SidePanel open={open} onClose={onClose} width="max-w-6xl"
      title={`Lịch sử: ${ten || ''}`}
      subtitle={laGhiInTem
        ? 'Mỗi dòng = 1 lượt MES gửi lên ERP. Bấm 1 dòng để xem đủ 20 trường đã gửi và phản hồi nhận về.'
        : 'Mỗi dòng = 1 lần MES xin mã tem từ ERP. Mỗi lần gọi là TIÊU một mã của ERP.'}>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs text-ink-soft">
            <span>Ngày</span>
            <NgayInput value={date} onChange={(e) => { setDate(e.target.value); setPage(1); }}
              className="h-9 rounded-input border border-line bg-surface px-2 text-sm outline-none focus:border-primary" />
            {date && (
              <button type="button" onClick={() => { setDate(''); setPage(1); }}
                className="text-ink-soft hover:text-danger" aria-label="Xóa lọc ngày">
                <Icon name="x" size={14} />
              </button>
            )}
          </div>
          <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder={`Tìm theo ID kết nối hoặc ${nhanMa.toLowerCase()}…`} className={`${inputClass} max-w-xs`} />
          {/* KẾT QUẢ (06/11/2026) — theo lần gửi MỚI NHẤT của lượt; "Đang lỗi" = IDMES chưa gửi lại được (đỏ + vàng). */}
          <div className="w-48">
            <Select value={ketQua} onChange={(e) => { setKetQua(e.target.value); setPage(1); }} aria-label="Lọc theo kết quả gửi ERP">
              {KET_QUA_LOC.map((k) => <option key={k.v} value={k.v}>{k.label}</option>)}
            </Select>
          </div>
          <FilterToggle open={moLoc} count={soLoc} onClick={() => setMoLoc((v) => !v)} />
          <Badge tone={ketQua === 'LOI' && meta.total ? 'danger' : 'info'}>{meta.total} lượt</Badge>
          <Button chiXemOk variant="secondary" icon="loader" loading={loading} onClick={load} className="ml-auto px-3 py-1.5">
            Tải lại
          </Button>
        </div>
        <FieldFilters fields={truongLoc} values={loc} open={moLoc}
          onField={(k, v) => { setLoc((s) => ({ ...s, [k]: v })); setPage(1); }}
          onClear={() => { setLoc({}); setPage(1); }} />

        <DataTable columns={columns} rows={rows} loading={loading} rowKey="id"
          pageSize={0} onRowClick={setChon}
          sttStart={(meta.page - 1) * 20}
          emptyText={date || search || soLoc || ketQua
            ? 'Không có lượt gọi nào khớp bộ lọc'
            : 'Chưa có lượt gọi nào được ghi lại'} />
        <Pagination page={meta.page} totalPages={meta.totalPages} total={meta.total} onPage={setPage} />

        {chon && (
          <div className="space-y-3 rounded-card border border-line bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-sm font-semibold text-ink">Chi tiết lượt gọi</h4>
                <KetQuaLuot r={chon} hang={hang} />
                <span className="text-xs text-ink-soft">{fmtDt(chon.thoi_gian)}</span>
              </div>
              <button type="button" onClick={() => setChon(null)} className="text-ink-soft hover:text-danger">
                <Icon name="x" size={16} />
              </button>
            </div>

            <div className="grid gap-2 text-sm sm:grid-cols-2">
              <div><span className="text-ink-soft">ID kết nối: </span><MaCopy v={chon.id_mes} manh /></div>
              <div><span className="text-ink-soft">{nhanMa}: </span><MaCopy v={chon.ma_tem} /></div>
            </div>
            {chon.url && <p className="break-all font-mono text-xs text-ink-soft">{chon.url}</p>}

            <CacLanGui r={chon} />

            {/* Lượt "Sửa & gửi lại" (21/10/2026): ai sửa (cột Người) · lý do · trường nào cũ → mới. */}
            {chon.chi_tiet?.sua_tay && (
              <div className="rounded-control border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                <div className="text-xs uppercase tracking-wide text-amber-700">Sửa tay rồi gửi lại · {chon.nguoi || '—'}</div>
                <div className="mt-0.5">Lý do: {chon.chi_tiet.sua_tay.ly_do}</div>
                <ul className="mt-1 space-y-0.5 font-mono text-xs">
                  {Object.entries(chon.chi_tiet.sua_tay.doi || {}).map(([k, v]) => (
                    <li key={k} className="break-all">
                      {k}: {v?.cu == null || v.cu === '' ? '(trống)' : String(v.cu)} → {v?.moi == null || v.moi === '' ? '(trống)' : String(v.moi)}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* ⚠ ERP TRẢ LỜI — hiện ở CẢ 2 nhánh. `returnValue` khác 0 nghĩa là ERP nhận được nhưng
                stored procedure không xử lý bình thường, mà router ERP vẫn báo success=true. */}
            {(chon.erp_message || chon.erp_error || chon.erp_return_value != null) && (
              <div className={`rounded-control border px-3 py-2 text-sm ${
                chon.erp_return_value != null && String(chon.erp_return_value) !== '0'
                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                  : 'border-line bg-surface-muted text-ink'}`}>
                <div className="text-xs uppercase tracking-wide text-ink-soft">ERP trả lời</div>
                {chon.erp_message && <div className="mt-0.5 font-medium">{chon.erp_message}</div>}
                {chon.erp_error && <div className="mt-0.5 break-all text-danger">{chon.erp_error}</div>}
                {chon.erp_return_value != null && (
                  <div className="mt-0.5 text-xs">
                    returnValue = <b>{String(chon.erp_return_value)}</b>
                    {String(chon.erp_return_value) !== '0'
                      && ' — stored procedure trả mã khác 0, cần đối chiếu với ERP'}
                  </div>
                )}
              </div>
            )}

            {chon.loi && (
              <div className="flex items-start gap-2 rounded-control border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                <Icon name="alert-triangle" size={16} className="mt-0.5 shrink-0" />
                <span className="break-all">{chon.loi}</span>
              </div>
            )}

            <KhoiJson nhan="Đã gửi lên ERP" giaTri={chon.chi_tiet?.gui} />
            <KhoiJson nhan="ERP trả về" giaTri={chon.chi_tiet?.nhan} />
            {/* Dòng ghi TRƯỚC 15/08/2026 có hình dạng cũ (payload nằm ở khóa `payload`) — vẫn xem được. */}
            <KhoiJson nhan="Dữ liệu gốc (bản ghi cũ)" giaTri={chon.chi_tiet?.payload} />
          </div>
        )}

        {loading && !rows.length && <div className="flex justify-center py-8"><Spinner size={24} /></div>}
      </div>
    {/* Đóng hộp cũng tải lại: lượt gửi lỗi vẫn để 1 dòng lịch sử mới. */}
    <SuaGuiLaiModal ma={ma} dong={dongSua} onClose={() => { setDongSua(null); load(); }}
      onXong={(msg) => { setDongSua(null); show(msg); load(); }} />
    <Toast toast={toast} />
    </SidePanel>
  );
}
