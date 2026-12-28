import { useEffect, useMemo, useState, useCallback } from 'react';
import Toolbar from '../../../components/common/Toolbar';
import DataTable from '../../../components/common/DataTable';
import Pagination from '../../../components/common/Pagination';
import Badge from '../../../components/common/Badge';
import GomBadge from '../../../components/common/GomBadge';
import Icon from '../../../components/common/Icon';
import Button from '../../../components/common/Button';
import Modal from '../../../components/common/Modal';
import ConfirmDialog from '../../../components/common/ConfirmDialog';
import Toast from '../../../components/common/Toast';
import { Field, Textarea, Select } from '../../../components/common/controls';
import useToast from '../../../hooks/useToast';
import usePermissions from '../../../hooks/usePermissions';
import { QUYEN_XEM_HE_THONG } from '../../../constants/modules';
import { listConfirmHistory, cancelReadyItem, listReopenReadyCandidates, reopenReady } from '../../../services/readyService';
import { searchPhanInForCancel, huyPhanIn, listDeletedPhanIn, moPhanIn,
  searchDotVaiForCancel, huyDotVai, listDeletedDotVai, moDotVai } from '../../../services/orderService';
import { listCancelableLenh, cancelLenh, listLanTestChoHuy, giaCongTemCancelable, huyGiaCongTem,
  listLanTestCancelable, huyLanTest, listKeHoachTamHuy, huyKeHoachTam } from '../../../services/planningService';
import taiHetTrang, { LIMIT_TAI_LON } from '../../../utils/taiHetTrang';
import { listNgungChoHuy, huyNgungChuyen, listCancelableTem, cancelPrintTem, listReopenableTem, moLaiTem, listCloseCandidates, closeProduction, listReopenCandidates, reopenProduction, listUndoStartCandidates, undoStartProduction,
  dsGopCuaLenh, tachLenhGop } from '../../../services/productionService';
import { listCancelKcs, cancelKcs, listCancelSua, cancelSua, listCancelOqc, cancelOqc,
  listTemSuaCancelable, listTemSuaDeleted, huyTemSua, moTemSua,
  listMoLaiKcs, moLaiKcs, listMoLaiSua, moLaiSua,
  xemDonDenGiao, donDenGiao, listLuotDonDenGiao, hoanTacDonDenGiao } from '../../../services/qualityService';
import { listPhanLoaiLoi, huyPhanLoaiLoi, listMoLaiPhanLoai, moLaiPhanLoai } from '../../../services/phanLoaiLoiService';
import LuotNhanSuaBang from '../../quality/components/LuotNhanSuaBang';
import { listPhieuGiaoCancelable, huyPhieuGiao, listTemChoTich, boTichTemGiao } from '../../../services/deliveryService';
import { fmtNum, fmtDate, fmtDateTime, ngayLocalISO } from '../../../utils/format';
import Spinner from '../../../components/common/Spinner';
import HanGiaoCell from '../../../components/common/HanGiaoCell';
import { khopNhieu, chuanTuKhoa } from '../../../utils/timKiem';
import NgayInput from '../../../components/common/NgayInput';

const todayStr = () => ngayLocalISO(new Date());
const fmtTime = (t) => (t ? new Date(t).toLocaleString('vi-VN') : '—');

// ─── CỘT "NGÀY XÁC NHẬN" DÙNG CHUNG MỌI TAB (02/10/2026) ─────────────────────────────────────
// Người dùng chốt: tab nào của trang này cũng phải thấy NGÀY XÁC NHẬN của thứ sắp bị hủy/mở — đặt ĐẦU
// bảng, cùng tên cột ở mọi tab. `layTg` = mốc · `layBuoc` (tùy chọn) = dòng chữ nhỏ nói đó là xác nhận
// gì (Release 1 · Test Run · Xác nhận chạy · In tem · QC READY…), vì mỗi tab hủy một bước khác nhau.
// Tab "Mở …" thì thứ đã xác nhận là LẦN HỦY ⇒ mốc = lúc hủy, kèm người + lý do.
const cotNgayXacNhan = (layTg, layBuoc) => ({
  key: 'ngay_xac_nhan', header: 'Ngày xác nhận', className: 'whitespace-nowrap tabular-nums',
  render: (r) => {
    const tg = layTg(r);
    const buoc = layBuoc ? layBuoc(r) : null;
    return (
      <div className="leading-tight">
        <div className={tg ? 'text-ink' : 'text-ink-soft'}>{fmtTime(tg)}</div>
        {buoc ? <div className="mt-0.5 max-w-[220px] truncate text-[11px] text-ink-soft" title={buoc}>{buoc}</div> : null}
      </div>
    );
  },
});
const buocHuy = (r) => `Hủy · ${r.nguoi_huy || '—'}${r.ly_do ? ` · ${r.ly_do}` : ''}`;

// ─── Tab 1: Hủy (xóa mềm) xác nhận READY đã thực hiện ───────────────────────
function ReadyCancelSection({ show }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState(todayStr);
  const [search, setSearch] = useState('');
  const [confirm, setConfirm] = useState(null); // row cần xóa mềm
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listConfirmHistory({ date, search });
      setRows(res.data);
    } catch (e) {
      show(e.message || 'Lỗi tải', 'error');
    } finally {
      setLoading(false);
    }
  }, [date, search, show]);

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const doCancel = async () => {
    setBusy(true);
    try {
      await cancelReadyItem(confirm.phan_in_id, confirm.ma_checkpoint, confirm.dot_vai_ve_id || null);
      show(`Đã hủy xác nhận ${confirm.muc_label} — ${confirm.ma_phan}${confirm.dot_label ? ` (đợt ${confirm.dot_label})` : ''}. Người phụ trách có thể xác nhận lại.`);
      setConfirm(null);
      load();
    } catch (e) {
      show(e.message || 'Hủy thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    cotNgayXacNhan((r) => r.tg_xac_nhan),
    { key: 'ten_khach_hang', header: 'Khách hàng', className: 'font-medium text-ink', render: (r) => r.ten_khach_hang || '—' },
    { key: 'ma_don_hang', header: 'Đơn hàng', render: (r) => r.ma_don_hang || '—' },
    { key: 'ma_hang', header: 'Mã hàng', render: (r) => r.ma_hang || '—' },
    { key: 'mau_vai', header: 'Màu · Kích', render: (r) => [r.mau_vai, r.kich_vai, r.kich_phim].filter(Boolean).join(' · ') || '—' },
    // Dòng THEO ĐỢT VẢI (09/10/2026): phần in đã Ready từ đợt cũ ⇒ xác nhận đợt mới chỉ ghi theo đợt — hủy chỉ đợt đó.
    { key: 'muc_label', header: 'Mục xác nhận', render: (r) => (
      <div>
        <div className="flex items-center gap-1.5">
          <Badge tone="info">{r.muc_label}</Badge>
          {r.gia_tri_text ? <span className="text-xs text-ink-soft">{r.gia_tri_text}</span> : null}
        </div>
        {r.dot_vai_ve_id && <div className="mt-0.5 text-xs text-ink-soft">Theo đợt vải {r.dot_label || ''}</div>}
      </div>
    ) },
    { key: 'nguoi_xac_nhan', header: 'Người xác nhận', render: (r) => r.nguoi_xac_nhan || '—' },
    { key: 'actions', header: '', className: 'text-right', render: (r) =>
      <Button variant="danger" className="px-3 py-1.5" onClick={(e) => { e.stopPropagation(); setConfirm(r); }}>
        Hủy xác nhận
      </Button> },
  ];

  return (
    <div>
      <Toolbar title="Hủy xác nhận READY"
        subtitle="Các xác nhận READY (Khuôn/Film/Mực/HSKT/QC) đã thực hiện — bấm nhầm thì hủy để người phụ trách xác nhận lại"
        search={search} onSearch={setSearch} searchPlaceholder="Code phần (mọi ngày), mã hàng, màu/kích...">
        <NgayInput value={date} onChange={(e) => setDate(e.target.value)} title="Ngày xác nhận — ô tìm là code phần thì tìm mọi ngày"
          className="h-10 rounded-input border border-line px-3 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/10" />
        <Badge tone="default">{rows.length} lượt</Badge>
      </Toolbar>

      <DataTable columns={columns} rows={rows} loading={loading} rowKey="ket_qua_id"
        emptyText={search.trim() ? 'Không có xác nhận nào khớp (đã tìm code phần ở mọi ngày)' : 'Không có xác nhận nào trong ngày'} />

      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        onConfirm={doCancel}
        loading={busy}
        title="Hủy xác nhận READY"
        message={confirm
          ? `Hủy xác nhận "${confirm.muc_label}" của phần in ${confirm.ma_phan}${confirm.dot_vai_ve_id ? ` — CHỈ đợt vải ${confirm.dot_label || ''}` : ''} (do ${confirm.nguoi_xac_nhan || '—'} xác nhận)? Mục này sẽ trở lại trạng thái CHƯA xác nhận để người phụ trách làm lại.`
          : ''}
        confirmText="Hủy xác nhận"
        variant="danger"
      />
    </div>
  );
}

// ─── Tab 2: Hủy lệnh sản xuất (hoàn tác chuyển trạm, pre-production) ─────────
const TT = {
  RELEASE_1: { tone: 'info', label: 'Test Run (Release 1)' },
  RELEASE_2: { tone: 'warning', label: 'Release 2 (chờ sản xuất)' },
  GIA_CONG: { tone: 'default', label: 'Gia công (chờ chuyển OQC)' },
  // Chỉ xuất hiện ở chế độ HỦY TÙY CHỌN (quyền LENH_CANCEL_ANY) — các trạng thái đã vào sản xuất.
  SAN_XUAT: { tone: 'danger', label: 'Đang sản xuất' },
  HOAN_TAT: { tone: 'success', label: 'Đã hoàn tất SX' },
  CHO_IN_XONG: { tone: 'default', label: 'Ép ủi (chờ in xong)' },
};

// Các checkpoint đích có thể đưa về, tùy trạng thái hiện tại của lệnh.
// ⚠⚠ Nhận CẢ HÀNG (không chỉ `trang_thai`) để biết lệnh đã có kết quả Test Run chưa (`co_test`):
//   bấm nhầm "Test Run đạt" thì lệnh VẪN `RELEASE_1` nhưng đã rời màn Test Run (có `TEST_QA` DAT) ⇒
//   vẫn phải cho chọn "Về Test Run" để gỡ kết quả và test lại. Trước 04/09/2026 chỉ `RELEASE_2` mới
//   có lựa chọn này nên ca bấm nhầm không có đường sửa.
function targetsFor(row) {
  const trangThai = typeof row === 'string' ? row : row?.trang_thai;
  const coTest = typeof row === 'object' && !!row?.co_test;
  const READY = { v: 'READY', label: 'Về READY kỹ thuật', desc: 'Hủy lệnh + hủy QC → phần in làm lại từ kỹ thuật/QC' };
  const REL1 = { v: 'RELEASE_1', label: 'Về "chờ release" (Release 1)', desc: 'Hủy lệnh, giữ QC → sẵn sàng release lại' };
  const TEST = { v: 'TEST_RUN', label: 'Về Test Run (test lại)',
    desc: 'GIỮ lệnh · bỏ duyệt Release 2 · GỠ kết quả Test Run đã xác nhận → lệnh hiện lại ở màn Test Run - QA' };
  if (trangThai === 'RELEASE_2') return [TEST, REL1, READY];
  // RELEASE_1 mà ĐÃ có kết quả test (bấm nhầm "đạt") ⇒ cũng cho gỡ về Test Run.
  if (trangThai === 'RELEASE_1' && coTest) return [TEST, REL1, READY];
  // GIA_CONG (lỡ chọn chuyền gia công ở Release 1) & RELEASE_1 chưa test: không có gì để gỡ.
  return [REL1, READY];
}

// Bước đã xác nhận đưa lệnh vào trạng thái đang đứng (`xn_buoc`, backend `listCancelableLenh`).
const XN_BUOC_LENH = {
  RELEASE_1: 'Release 1', TEST_RUN: 'Test Run (QA)', RELEASE_2: 'Release 2',
  XAC_NHAN_CHAY: 'Xác nhận chạy', CHAY_HOAN_TAT: 'Chạy hoàn tất',
};

const KQ_TEST = {
  DAT: { tone: 'success', label: 'Đạt' },
  CO_LOI: { tone: 'danger', label: 'Test lỗi' },
  KHONG_DAT_CHO_IN: { tone: 'info', label: 'Không đạt (cho IN)' },
};

// ─── LỆNH ĐANG GỘP NHIỀU KẾ HOẠCH (19/11/2026) ─────────────────────────────────────────────────────────────
// Xác nhận chạy chung các lệnh cùng code phần + cùng chuyền ⇒ 1 lệnh mang SL của nhiều ngày kế hoạch; "Hủy lệnh" hủy CẢ
//   lệnh. Khối này liệt kê từng kế hoạch đang chạy chung (`GET /production/lenh/:id/gop`) và cho TÁCH riêng 1 kế hoạch
//   (`production.service tachLenhGop`): hủy luôn (đợt về chờ release) hoặc chỉ tách thành lệnh riêng ở Chờ chạy.
const gioGop = (t) => (t ? new Date(t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '');
function KeHoachGopKhoi({ lenhId, show, onDaTach }) {
  const [gop, setGop] = useState(null); // null = đang tải
  const [chon, setChon] = useState(null); // kế hoạch nguồn đang tách
  const [huyLuon, setHuyLuon] = useState(true);
  const [lyDo, setLyDo] = useState('');
  const [busy, setBusy] = useState(false);

  const tai = useCallback(async () => {
    setGop(null);
    try {
      const res = await dsGopCuaLenh(lenhId);
      setGop(res.data);
    } catch (e) {
      setGop({ loi: e.message || 'Lỗi tải các kế hoạch gộp' });
    }
  }, [lenhId]);
  useEffect(() => { tai(); setChon(null); }, [tai]);

  if (gop === null) {
    return <div className="mb-3 flex items-center gap-2 text-xs text-ink-soft"><Spinner size={14} /> Đang tải các kế hoạch gộp…</div>;
  }
  if (gop.loi) return <p className="mb-3 text-xs text-danger">{gop.loi}</p>;
  if (!gop.nguon || !gop.nguon.length) return null;

  const tong = gop.lenh.sl;
  const doTach = async () => {
    if (!lyDo.trim()) { show('Nhập lý do tách lệnh', 'error'); return; }
    setBusy(true);
    try {
      const res = await tachLenhGop(lenhId, { nguonId: chon.lenh_id, lyDo: lyDo.trim(), huyLuon });
      show(res.message || `Đã tách ${chon.ma_lenh}`, res.data?.huy_loi ? 'error' : 'success');
      setChon(null); setLyDo('');
      onDaTach(res.data);
      tai();
    } catch (e) {
      show(e.message || 'Tách lệnh thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mb-3 rounded-control border border-amber-300 bg-amber-50 px-3 py-2.5">
      <div className="text-sm font-semibold text-amber-800">
        Lệnh này đang chạy chung {gop.nguon.length + 1} kế hoạch — tổng {fmtNum(tong)}
      </div>
      <p className="mt-0.5 text-xs text-amber-700">
        Nút "Xác nhận hủy lệnh" bên dưới hủy <b>CẢ {fmtNum(tong)}</b>. Muốn bỏ 1 kế hoạch thì bấm <b>Tách riêng</b> ở kế hoạch đó.
      </p>
      <div className="mt-2 divide-y divide-amber-200 rounded-control border border-amber-200 bg-white">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-2.5 py-2 text-xs">
          <Badge tone="info">{gop.lenh.ma_lenh}</Badge>
          <span className="text-ink-soft">lệnh đang giữ · KH {fmtDate(gop.lenh.ngay_ke_hoach)}</span>
          <span className="ml-auto tabular-nums font-medium text-ink">{fmtNum(gop.sl_rieng)}</span>
        </div>
        {gop.nguon.map((s) => (
          <div key={s.lenh_id} className="px-2.5 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <Badge tone="default">{s.ma_lenh}</Badge>
              <span className="text-ink-soft">
                KH {fmtDate(s.ngay_ke_hoach)}{s.tg_bd_kh ? ` · ${gioGop(s.tg_bd_kh)}–${gioGop(s.tg_kt_kh)}` : ''}
              </span>
              <span className="ml-auto tabular-nums font-medium text-ink">{fmtNum(s.sl)}</span>
              {s.tach_duoc ? (
                <Button variant="secondary" className="px-2.5 py-1 text-xs" disabled={busy}
                  onClick={() => { setChon(s); setHuyLuon(true); setLyDo(''); }}>
                  Tách riêng
                </Button>
              ) : null}
            </div>
            {!s.tach_duoc && <div className="mt-1 text-[11px] text-ink-soft">{s.ly_do_khong}</div>}
            {chon?.lenh_id === s.lenh_id && (
              <div className="mt-2 space-y-2 rounded-control border border-line bg-surface-muted/60 p-2.5">
                <div className="text-ink">
                  Tách <b>{s.ma_lenh}</b> ({fmtNum(s.sl)}) ra khỏi <b>{gop.lenh.ma_lenh}</b> ⇒ {gop.lenh.ma_lenh} còn <b>{fmtNum(tong - s.sl)}</b>.
                </div>
                {[
                  { v: true, label: 'Hủy luôn kế hoạch này', desc: 'Đợt vải có lại số này ở "chờ release" (Release 1)' },
                  { v: false, label: 'Chỉ tách thành lệnh riêng', desc: `Về Chờ chạy, giữ kế hoạch ngày ${fmtDate(s.ngay_ke_hoach)}` },
                ].map((o) => (
                  <label key={String(o.v)} className={`flex cursor-pointer items-start gap-2 rounded-control border p-2 ${huyLuon === o.v ? 'border-primary bg-primary-wash/40' : 'border-line bg-white'}`}>
                    <input type="radio" name={`tach-${s.lenh_id}`} checked={huyLuon === o.v} onChange={() => setHuyLuon(o.v)} className="mt-0.5" />
                    <span>
                      <span className="block font-medium text-ink">{o.label}</span>
                      <span className="block text-ink-soft">{o.desc}</span>
                    </span>
                  </label>
                ))}
                <Textarea rows={2} value={lyDo} onChange={(e) => setLyDo(e.target.value)} placeholder="Lý do (bắt buộc)" />
                <div className="flex justify-end gap-2">
                  <Button chiXemOk variant="ghost" className="px-2.5 py-1 text-xs" onClick={() => setChon(null)}>Thôi</Button>
                  <Button variant={huyLuon ? 'danger' : 'primary'} className="px-2.5 py-1 text-xs" loading={busy} onClick={doTach}>
                    {huyLuon ? `Tách & hủy ${s.ma_lenh}` : `Tách ${s.ma_lenh}`}
                  </Button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function LenhCancelSection({ show }) {
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [target, setTargetRow] = useState(null); // lệnh đang hoàn tác
  const [chon, setChon] = useState('RELEASE_1');
  const [lyDo, setLyDo] = useState('');
  const [busy, setBusy] = useState(false);
  // HỦY TÙY CHỌN (quyền `LENH_CANCEL_ANY`, mig 065): mở danh sách ra MỌI trạng thái, kể cả lệnh đã in
  // tem. `choPhep` do SERVER trả (khỏi đoán từ danh sách permission ở FE).
  const [moRong, setMoRong] = useState(false);
  const [choPhep, setChoPhep] = useState(false);
  // ĐÍCH TEST_RUN (22/09/2026): danh sách LƯỢT TEST của lệnh + tập id người dùng GIỮ LẠI. Lượt bị bỏ tích
  // (vd bấm nhầm "Đạt") được gỡ — backend đánh `ket_qua='HUY'` + ghi vết, không xóa cứng.
  const [lanTest, setLanTest] = useState(null); // null = chưa tải
  const [giu, setGiu] = useState(new Set());

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listCancelableLenh({ search, page, limit: 20, moRong });
      setRows(res.data.items);
      setMeta(res.data.meta);
      setChoPhep(!!res.data.cho_phep_tuy_chon);
      if (!res.data.cho_phep_tuy_chon) setMoRong(false); // hết quyền thì tự tắt
    } catch (e) {
      show(e.message || 'Lỗi tải', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, page, moRong, show]);

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const targetId = target?.id;
  useEffect(() => {
    if (!targetId || chon !== 'TEST_RUN') return undefined;
    let huy = false;
    setLanTest(null);
    listLanTestChoHuy(targetId)
      .then((res) => {
        if (huy) return;
        const ds = res.data || [];
        setLanTest(ds);
        setGiu(new Set(ds.map((x) => x.id))); // mặc định GIỮ hết — người dùng tự bỏ tích lượt nhầm
      })
      .catch((e) => { if (!huy) { setLanTest([]); show(e.message || 'Lỗi tải lượt test', 'error'); } });
    return () => { huy = true; };
  }, [targetId, chon, show]);

  const openRow = (r) => {
    const opts = targetsFor(r);
    setTargetRow(r);
    setChon(opts[0].v);
    setLyDo('');
  };

  // Lệnh cần chế độ TÙY CHỌN: ngoài 3 trạng thái an toàn, hoặc đã có phiếu/tem.
  const canForce = (r) => !!r && (!['RELEASE_1', 'RELEASE_2', 'GIA_CONG'].includes(r.trang_thai) || r.co_phieu);

  const doRollback = async () => {
    const force = canForce(target);
    if (force && !lyDo.trim()) { show('Hủy tùy chọn phải nhập lý do', 'error'); return; }
    setBusy(true);
    try {
      const boTestRunIds = chon === 'TEST_RUN' && lanTest ? lanTest.filter((x) => !giu.has(x.id)).map((x) => x.id) : [];
      const res = await cancelLenh(target.id, { target: chon, lyDo: lyDo.trim() || null, force, boTestRunIds });
      const map = { READY: 'về READY kỹ thuật', RELEASE_1: 'về chờ release (Release 1)', TEST_RUN: 'về Test Run' };
      show(`Đã hủy lệnh ${target.ma_lenh_san_xuat} — ${map[res.data.target] || res.data.target}`
        + (res.data.so_tem_huy ? ` · hủy kèm ${res.data.so_tem_huy} tem` : '')
        + (res.data.so_lan_test_go ? ` · gỡ ${res.data.so_lan_test_go} lượt test` : '')
        + (res.data.tu_set ? ' (set đã mở lại)' : ''));
      setTargetRow(null); setLyDo('');
      load();
    } catch (e) {
      show(e.message || 'Hủy lệnh thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  // "Ngày xác nhận" hiện ở CẢ 2 chế độ (thường + Hủy tùy chọn) — mốc của bước đưa lệnh vào trạng thái
  // đang đứng, tức đúng bước sẽ bị hoàn tác.
  const columns = [
    cotNgayXacNhan((r) => r.tg_xac_nhan, (r) => XN_BUOC_LENH[r.xn_buoc] || null),
    { key: 'ma_lenh_san_xuat', header: 'Mã lệnh', render: (r) => (
      <div className="flex flex-col items-start gap-1">
        <Badge tone="info">{r.ma_lenh_san_xuat}</Badge>
        {r.co_gop && <span className="text-[11px] font-medium text-amber-700" title="Lệnh khác đã gộp vào lệnh này khi chạy chung — mở để tách riêng">có gộp lệnh</span>}
      </div>
    ) },
    { key: 'trang_thai', header: 'Đang ở', render: (r) => {
      const s = TT[r.trang_thai] || { tone: 'default', label: r.trang_thai };
      return (
        <div className="flex flex-col gap-1">
          <Badge tone={s.tone}>{s.label}</Badge>
          {r.co_test && <span className="text-xs text-amber-600">Đã có xác nhận test</span>}
        </div>
      );
    } },
    { key: 'ten_khach_hang', header: 'Khách hàng', className: 'font-medium text-ink', render: (r) => r.ten_khach_hang || '—' },
    { key: 'ma_don_hang', header: 'Đơn hàng', render: (r) => r.ma_don_hang || '—' },
    { key: 'ma_hang', header: 'Mã hàng', render: (r) => (
      <div>{r.ma_hang || '—'}{r.so_dot_vai > 1 && <div className="mt-0.5"><GomBadge soDotVai={r.so_dot_vai} soPhanIn={r.so_phan_in} /></div>}</div>
    ) },
    { key: 'mau_vai', header: 'Màu vải', render: (r) => r.mau_vai || '—' },
    { key: 'kich_vai', header: 'Kích vải', render: (r) => r.kich_vai || '—' },
    { key: 'kich_phim', header: 'Kích phim', render: (r) => r.kich_phim || '—' },
    { key: 'so_luong_release', header: 'SL release', className: 'text-right tabular-nums', render: (r) => fmtNum(r.so_luong_release) },
    // Chỉ có nghĩa ở chế độ tùy chọn (lệnh đã in tem mới lọt vào danh sách).
    ...(moRong ? [{ key: 'tem', header: 'Tem đã in', className: 'text-right tabular-nums', render: (r) => (
      r.so_tem ? (
        <div className="leading-tight">
          <div className="tabular-nums text-ink">{fmtNum(r.so_tem)}</div>
          {r.tem_da_xu_ly && <div className="text-xs font-medium text-danger">đã KCS/OQC</div>}
        </div>
      ) : <span className="text-ink-soft">0</span>
    ) }] : []),
    { key: 'actions', header: '', className: 'text-right whitespace-nowrap', render: (r) => (
      r.tem_da_xu_ly
        ? <span className="text-xs text-ink-soft" title="Tem đã qua KCS/Sửa/OQC hoặc đã giao — hủy sẽ sai sổ cái">Không hủy được</span>
        : <Button variant="danger" className="px-2.5 py-1 text-xs" onClick={() => openRow(r)}>Hủy lệnh</Button>
    ) },
  ];

  const options = target ? targetsFor(target) : [];

  return (
    <div>
      <Toolbar title="Hủy lệnh sản xuất"
        subtitle="Lỡ release/chuyển qua Test Run, Release 2 hoặc Gia công — hủy lệnh để đưa về checkpoint mong muốn (chỉ khi CHƯA in tem)"
        search={search} onSearch={(v) => { setSearch(v); setPage(1); }}
        searchPlaceholder="Tìm mã lệnh, code phần, mã hàng, màu/kích...">
        {choPhep && (
          <label className="flex cursor-pointer items-center gap-1.5 rounded-control border border-line px-2 py-1 text-xs font-medium text-ink-soft">
            <input type="checkbox" checked={moRong}
              onChange={(e) => { setMoRong(e.target.checked); setPage(1); }} />
            Hủy tùy chọn (mọi trạng thái)
          </label>
        )}
        <Badge tone="info">{meta.total} lệnh hủy được</Badge>
      </Toolbar>

      {moRong ? (
        <div className="mb-3 rounded-control border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          <b>Chế độ HỦY TÙY CHỌN</b> — đang hiện <b>MỌI lệnh chưa hủy</b>, kể cả đang sản xuất / đã hoàn tất.
          Hủy lệnh đã in tem sẽ <b>hủy luôn tem + phiếu sản xuất</b> của lệnh đó và gỡ tem khỏi xe phơi.
          Lệnh có tem <b>đã qua KCS/Sửa/OQC hoặc đã giao</b> vẫn KHÔNG hủy được (sẽ làm sai sổ cái số lượng) —
          muốn gỡ thì hủy xác nhận từng công đoạn ở các tab KCS/Sửa/OQC trước. <b>Lý do bắt buộc.</b>
        </div>
      ) : (
        <div className="mb-3 rounded-control border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-700">
          Hủy lệnh an toàn cho các bước <b>trước sản xuất</b> (READY · Release 1 · Test Run · Release 2 · <b>Gia công</b> chưa
          chuyển OQC). Lệnh <b>đã in tem</b> chỉ hủy được ở <b>chế độ "Hủy tùy chọn"</b> (cần quyền riêng).
        </div>
      )}

      <DataTable columns={columns} rows={rows} loading={loading} sttStart={(meta.page - 1) * 50}
        emptyText="Không có lệnh nào hủy được (chỉ lệnh chưa in tem)" />
      <Pagination page={meta.page} totalPages={meta.totalPages} total={meta.total} onPage={setPage} />

      <Modal
        open={!!target}
        onClose={() => setTargetRow(null)}
        title={`Hủy lệnh ${target?.ma_lenh_san_xuat || ''}${target ? ` · SL ${fmtNum(target.so_luong_release)}` : ''}`}
        footer={
          <>
            <Button chiXemOk variant="ghost" onClick={() => setTargetRow(null)}>Đóng</Button>
            <Button variant="danger" onClick={doRollback} loading={busy}>Xác nhận hủy lệnh</Button>
          </>
        }
      >
        {target?.co_gop && (
          <KeHoachGopKhoi lenhId={target.id} show={show}
            onDaTach={(d) => { setTargetRow((p) => (p ? { ...p, so_luong_release: d.so_luong_release } : p)); load(); }} />
        )}
        <Field label="Đưa về checkpoint">
          <div className="space-y-2">
            {options.map((o) => (
              <label key={o.v} className={`flex cursor-pointer items-start gap-2 rounded-control border p-2.5 ${chon === o.v ? 'border-primary bg-primary-wash/40' : 'border-line'}`}>
                <input type="radio" name="target" checked={chon === o.v} onChange={() => setChon(o.v)} className="mt-0.5" />
                <span>
                  <span className="block text-sm font-medium text-ink">{o.label}</span>
                  <span className="block text-xs text-ink-soft">{o.desc}</span>
                </span>
              </label>
            ))}
          </div>
        </Field>
        <div className="mb-3 rounded-control border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
          {chon === 'TEST_RUN'
            ? 'Giữ lệnh + giữ đợt vải; bỏ duyệt Release 2 và GỠ kết quả Test Run đã xác nhận ⇒ lệnh hiện lại ở màn Test Run - QA để test lại từ đầu.'
            : chon === 'READY'
              ? 'Hủy lệnh + hủy xác nhận QC → phần in về màn READY (làm lại kỹ thuật/QC). Xác nhận test (nếu có) bị hủy.'
              : 'Hủy lệnh → đợt vải về "chờ release" (giữ QC), có thể release lại.'}
          {target?.so_dot_vai > 1 && ' Set gom sẽ được mở lại.'}
        </div>
        {chon === 'TEST_RUN' && (
          <Field label="Lượt test giữ lại (bỏ tích lượt xác nhận nhầm)">
            {lanTest === null ? (
              <div className="flex items-center gap-2 py-2 text-xs text-ink-soft"><Spinner size={14} /> Đang tải lượt test…</div>
            ) : lanTest.length === 0 ? (
              <p className="text-xs text-ink-soft">Lệnh chưa có lượt test nào được ghi.</p>
            ) : (
              <div className="space-y-1.5">
                {lanTest.map((x) => {
                  const kq = KQ_TEST[x.ket_qua] || { tone: 'default', label: x.ket_qua || '—' };
                  const coGiu = giu.has(x.id);
                  return (
                    <label key={x.id} className={`flex cursor-pointer items-start gap-2 rounded-control border p-2 text-xs ${coGiu ? 'border-line' : 'border-rose-200 bg-rose-50/60'}`}>
                      <input type="checkbox" className="mt-0.5" checked={coGiu}
                        onChange={() => setGiu((prev) => { const n = new Set(prev); if (n.has(x.id)) n.delete(x.id); else n.add(x.id); return n; })} />
                      <span className="flex-1">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <b className="text-ink">Lần {x.lan_test}</b>
                          <Badge tone={kq.tone}>{kq.label}</Badge>
                          {!coGiu && <span className="font-medium text-danger">sẽ gỡ</span>}
                        </span>
                        <span className="block text-ink-soft">
                          {fmtDateTime(x.created_date)} · {x.nguoi || '—'}{x.so_luong ? ` · SL ${fmtNum(x.so_luong)}` : ''}
                        </span>
                        {x.ghi_chu && <span className="block text-ink-soft">{x.ghi_chu}</span>}
                      </span>
                    </label>
                  );
                })}
                <p className="text-[11px] text-ink-soft">
                  Xác nhận CNSP/QA của lệnh luôn được gỡ để lệnh hiện lại ở màn Test Run - QA. Lượt bỏ tích bị đánh dấu đã gỡ
                  (không còn tính vào số lần test / cột "Lần test" ở Đã hoàn thành), vẫn tra được ở lịch sử.
                </p>
              </div>
            )}
          </Field>
        )}
        {canForce(target) && (
          <div className="mb-3 rounded-control border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            <b>Hủy tùy chọn</b> — lệnh đang ở <b>{TT[target.trang_thai]?.label || target.trang_thai}</b>
            {target.so_tem > 0
              ? <> và đã in <b>{fmtNum(target.so_tem)} tem</b>. Toàn bộ tem + phiếu sản xuất của lệnh sẽ bị <b>HỦY</b> và gỡ khỏi xe phơi.</>
              : <>. Lệnh sẽ bị hủy dù đã qua bước sản xuất.</>}
            {' '}Thao tác này không tự phục hồi.
          </div>
        )}
        <Field label={canForce(target) ? 'Lý do (BẮT BUỘC)' : 'Lý do (khuyến nghị)'}>
          <Textarea rows={2} value={lyDo} onChange={(e) => setLyDo(e.target.value)}
            placeholder="Vd: bấm nhầm qua Test Run, cần điều chỉnh..." />
        </Field>
      </Modal>
    </div>
  );
}

// ─── Tab: Hủy test run (02/10/2026) ───────────────────────────────────────────────────────────
// QA xác nhận NHẦM phần in ở Test Run ⇒ gỡ đúng LƯỢT TEST đó. Lượt đang đứng sau kết quả đạt (`dang_hieu_luc`)
// thì lệnh QUAY LẠI màn Test Run (backend gọi lại `rollbackLenh` đích TEST_RUN); lượt khác chỉ bị đánh dấu
// đã gỡ. Chỉ lệnh chưa vào sản xuất.
function TestRunCancelSection({ show }) {
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [target, setTargetRow] = useState(null);
  const [lyDo, setLyDo] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listLanTestCancelable({ search, page, limit: 20 });
      setRows(res.data.items);
      setMeta(res.data.meta);
    } catch (e) {
      show(e.message || 'Lỗi tải', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, page, show]);

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const doHuy = async () => {
    if (!lyDo.trim()) { show('Nhập lý do hủy lần test', 'error'); return; }
    setBusy(true);
    try {
      const res = await huyLanTest(target.id, { lyDo: lyDo.trim() });
      show(res.message || `Đã hủy lần test ${target.lan_test}`);
      setTargetRow(null); setLyDo('');
      load();
    } catch (e) {
      show(e.message || 'Hủy lần test thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    cotNgayXacNhan((r) => r.tg_test, (r) => `Test Run (QA) · ${r.nguoi_xac_nhan || '—'}`),
    { key: 'ma_lenh_san_xuat', header: 'Mã lệnh', render: (r) => <Badge tone="info">{r.ma_lenh_san_xuat}</Badge> },
    { key: 'lan_test', header: 'Lần test', className: 'text-right tabular-nums', render: (r) => r.lan_test },
    { key: 'ket_qua', header: 'Kết quả', render: (r) => {
      const kq = KQ_TEST[r.ket_qua] || { tone: 'default', label: r.ket_qua || '—' };
      return (
        <div className="flex flex-col gap-1">
          <Badge tone={kq.tone}>{kq.label}</Badge>
          {r.owner_cho_in && <span className="text-xs text-ink-soft">{r.owner_cho_in} cho IN</span>}
        </div>
      );
    } },
    { key: 'trang_thai', header: 'Đang ở', render: (r) => {
      const s = r.trang_thai === 'RELEASE_2'
        ? { tone: 'success', label: 'Release 2' }
        : r.dang_hieu_luc ? { tone: 'warning', label: 'Chờ Release 2' } : { tone: 'info', label: 'Test Run' };
      return <Badge tone={s.tone}>{s.label}</Badge>;
    } },
    { key: 'ten_khach_hang', header: 'Khách hàng', className: 'font-medium text-ink', render: (r) => r.ten_khach_hang || '—' },
    { key: 'ma_hang', header: 'Mã hàng', render: (r) => r.ma_hang || '—' },
    { key: 'ma_phan', header: 'Code phần', render: (r) => (
      <div>{r.ma_phan || '—'}{r.so_phan_in > 1 && <div className="text-xs text-ink-soft">+{r.so_phan_in - 1} phần in</div>}</div>
    ) },
    { key: 'mau_vai', header: 'Màu · Kích', render: (r) => [r.mau_vai, r.kich_vai, r.kich_phim].filter(Boolean).join(' · ') || '—' },
    { key: 'ghi_chu', header: 'Ghi chú', render: (r) => <span className="text-xs text-ink-soft">{r.ghi_chu || '—'}</span> },
    { key: 'actions', header: '', className: 'text-right whitespace-nowrap', render: (r) => (
      <Button variant="danger" className="px-2.5 py-1 text-xs" onClick={() => { setTargetRow(r); setLyDo(''); }}>Hủy lần test</Button>
    ) },
  ];

  return (
    <div>
      <Toolbar title="Hủy test run"
        search={search} onSearch={(v) => { setSearch(v); setPage(1); }}
        searchPlaceholder="Tìm mã lệnh, code phần, mã hàng, màu/kích...">
        <Badge tone="info">{meta.total} lần test</Badge>
      </Toolbar>

      <DataTable columns={columns} rows={rows} loading={loading} pageSize={0} sttStart={(meta.page - 1) * 20}
        emptyText="Không có lần test nào hủy được (chỉ lệnh chưa vào sản xuất)" />
      <Pagination page={meta.page} totalPages={meta.totalPages} total={meta.total} onPage={setPage} />

      <Modal
        open={!!target}
        onClose={() => setTargetRow(null)}
        title={`Hủy lần test ${target?.lan_test || ''} · ${target?.ma_lenh_san_xuat || ''}`}
        footer={
          <>
            <Button chiXemOk variant="ghost" onClick={() => setTargetRow(null)}>Đóng</Button>
            <Button variant="danger" onClick={doHuy} loading={busy}>Xác nhận hủy</Button>
          </>
        }
      >
        <div className="mb-3 rounded-control border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
          {target?.dang_hieu_luc
            ? <>Đây là lần test <b>đang cho lệnh đi tiếp</b>. Hủy ⇒ gỡ xác nhận CNSP/QA
              {target?.trang_thai === 'RELEASE_2' ? <>, bỏ duyệt <b>Release 2</b></> : null} và lệnh
              <b> quay lại màn Test Run</b> để QA test lại đúng phần in.</>
            : <>Lần test này chỉ bị <b>đánh dấu đã gỡ</b> (không còn tính vào cột "Lần test"); lệnh vẫn đứng nguyên chỗ cũ.</>}
        </div>
        <Field label="Lý do (bắt buộc)">
          <Textarea rows={2} value={lyDo} onChange={(e) => setLyDo(e.target.value)}
            placeholder="Vd: QA xác nhận nhầm phần in, test nhầm lệnh..." />
        </Field>
      </Modal>
    </div>
  );
}

// ─── Tab 3: Hủy lệnh in tem (xóa tem CHƯA kiểm + gỡ xe phơi, trả SL về) ──────
const TEM_TT = {
  IN: { tone: 'info', label: 'Đã in (chờ phơi)' },
  DANG_PHOI: { tone: 'warning', label: 'Đang phơi' },
  DA_KHO: { tone: 'success', label: 'Đã khô (chờ kiểm)' },
  CHO_CD_SAU: { tone: 'success', label: 'Đã khô (ẩn — kiểm ở công đoạn kia)' },
};

function TemCancelSection({ show }) {
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [target, setTargetRow] = useState(null); // tem đang hủy
  const [lyDo, setLyDo] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listCancelableTem({ search, page, limit: 20 });
      setRows(res.data.items);
      setMeta(res.data.meta);
    } catch (e) {
      show(e.message || 'Lỗi tải', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, page, show]);

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const openRow = (r) => { setTargetRow(r); setLyDo(''); };

  const doCancel = async () => {
    setBusy(true);
    try {
      const res = await cancelPrintTem(target.id, lyDo.trim() || null);
      show(`Đã hủy lệnh in tem ${res.data.ma_tem} (${fmtNum(res.data.so_luong)} cái) — đã gỡ khỏi xe phơi, trả SL về lệnh ${res.data.ma_lenh_san_xuat}.`);
      setTargetRow(null); setLyDo('');
      load();
    } catch (e) {
      show(e.message || 'Hủy lệnh in tem thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    cotNgayXacNhan((r) => r.created_date, () => 'In tem'),
    { key: 'ma_tem', header: 'Mã tem', render: (r) => <Badge tone="info">{r.ma_tem}</Badge> },
    { key: 'trang_thai', header: 'Trạng thái', render: (r) => {
      const s = TEM_TT[r.trang_thai] || { tone: 'default', label: r.trang_thai };
      return <Badge tone={s.tone}>{s.label}</Badge>;
    } },
    { key: 'so_luong', header: 'SL in', className: 'text-right tabular-nums', render: (r) => fmtNum(r.so_luong) },
    { key: 'ma_lenh_san_xuat', header: 'Mã lệnh', render: (r) => r.ma_lenh_san_xuat || '—' },
    { key: 'ten_khach_hang', header: 'Khách hàng', className: 'font-medium text-ink', render: (r) => r.ten_khach_hang || '—' },
    { key: 'ma_hang', header: 'Mã hàng', render: (r) => r.ma_hang || '—' },
    { key: 'ma_phan', header: 'Code phần', render: (r) => r.ma_phan || '—' },
    { key: 'mau_vai', header: 'Màu · Kích', render: (r) => [r.mau_vai, r.kich_vai, r.kich_phim].filter(Boolean).join(' · ') || '—' },
    { key: 'nguoi_in', header: 'Người in', render: (r) => r.nguoi_in || '—' },
    { key: 'actions', header: '', className: 'text-right whitespace-nowrap', render: (r) =>
      <Button variant="danger" className="px-2.5 py-1 text-xs" onClick={() => openRow(r)}>Hủy lệnh in tem</Button> },
  ];

  return (
    <div>
      <Toolbar title="Hủy lệnh in tem"
        subtitle="In nhầm tem — hủy để xóa tem đó, gỡ khỏi xe phơi và trả SL về lệnh (chỉ tem CHƯA kiểm)"
        search={search} onSearch={(v) => { setSearch(v); setPage(1); }}
        searchPlaceholder="Tìm mã tem, mã lệnh, code phần, mã hàng, màu/kích...">
        <Badge tone="info">{meta.total} tem hủy được</Badge>
      </Toolbar>

      <div className="mb-3 rounded-control border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-700">
        Chỉ hủy được tem <b>chưa kiểm</b> (đang chờ phơi / đang phơi / đã khô). Tem đã KCS/OQC/giao sẽ không hiện ở đây
        để tránh hỏng sổ cái số lượng. Hủy xong tem bị loại khỏi tổng đã in ⇒ <b>SL release được trả về</b> để in lại.
      </div>

      <DataTable columns={columns} rows={rows} loading={loading} rowKey="id" sttStart={(meta.page - 1) * 50}
        emptyText="Không có tem nào hủy được (chỉ tem chưa kiểm)" />
      <Pagination page={meta.page} totalPages={meta.totalPages} total={meta.total} onPage={setPage} />

      <Modal
        open={!!target}
        onClose={() => setTargetRow(null)}
        title={`Hủy lệnh in tem ${target?.ma_tem || ''}`}
        footer={
          <>
            <Button chiXemOk variant="ghost" onClick={() => setTargetRow(null)}>Đóng</Button>
            <Button variant="danger" onClick={doCancel} loading={busy}>Xác nhận hủy in tem</Button>
          </>
        }
      >
        <div className="mb-3 rounded-control border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
          Tem <b>{target?.ma_tem}</b> ({fmtNum(target?.so_luong)} cái) sẽ bị <b>hủy</b> và <b>gỡ khỏi xe phơi</b>.
          Số lượng này được trả về lệnh <b>{target?.ma_lenh_san_xuat}</b> để có thể in lại. Hủy nhầm thì khôi phục ở tab
          <b> Mở lại tem in</b>.
        </div>
        <Field label="Lý do (khuyến nghị)">
          <Textarea rows={2} value={lyDo} onChange={(e) => setLyDo(e.target.value)}
            placeholder="Vd: in nhầm số lượng, sai phần in..." />
        </Field>
      </Modal>
    </div>
  );
}

// ─── Hủy ngừng chuyền (05/11/2026) ──────────────────────────────────────────
// Ghi nhầm lần ngừng chuyền / sai lý do ⇒ hủy (lý do bắt buộc): không còn tính vào phút ngừng + Báo cáo dừng chuyền; lần đang
// ngừng bị hủy thì chuyền về đang chạy. Không gửi ERP. Cùng route gốc với nút "Hủy" ở sidebar Sản xuất.
function NgungChuyenCancelSection({ show }) {
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [target, setTargetRow] = useState(null);
  const [lyDo, setLyDo] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listNgungChoHuy({ search, page, limit: 20 });
      setRows(res.data.items);
      setMeta(res.data.meta);
    } catch (e) {
      show(e.message || 'Lỗi tải', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, page, show]);

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const doCancel = async () => {
    if (!lyDo.trim()) return;
    setBusy(true);
    try {
      await huyNgungChuyen(target.id, lyDo.trim());
      show(`Đã hủy lần ngừng chuyền của lệnh ${target.ma_lenh_san_xuat || ''}.`);
      setTargetRow(null); setLyDo('');
      load();
    } catch (e) {
      show(e.message || 'Hủy lần ngừng chuyền thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    cotNgayXacNhan((r) => r.tg_bd_ngung, (r) => `Ngừng chuyền${r.nguoi ? ` · ${r.nguoi}` : ''}`),
    { key: 'tg_kt_ngung', header: 'Hoạt động lại', className: 'whitespace-nowrap tabular-nums', render: (r) => (
      r.trang_thai === 'DANG_NGUNG' ? <Badge tone="danger">Đang ngừng</Badge> : fmtTime(r.tg_kt_ngung)) },
    { key: 'so_phut', header: 'Số phút', className: 'text-right tabular-nums', render: (r) => (r.so_phut != null ? fmtNum(r.so_phut) : '—') },
    { key: 'ly_do', header: 'Lý do ngừng', render: (r) => r.ly_do || '—' },
    { key: 'ten_chuyen', header: 'Chuyền', render: (r) => r.ten_chuyen || r.ma_chuyen || '—' },
    { key: 'ma_lenh_san_xuat', header: 'Mã lệnh', render: (r) => r.ma_lenh_san_xuat || '—' },
    { key: 'ten_khach_hang', header: 'Khách hàng', className: 'font-medium text-ink', render: (r) => r.ten_khach_hang || '—' },
    { key: 'ma_don_hang', header: 'Đơn hàng', render: (r) => r.ma_don_hang || '—' },
    { key: 'ma_phan', header: 'Code phần', render: (r) => r.ma_phan || '—' },
    { key: 'actions', header: '', className: 'text-right whitespace-nowrap', render: (r) =>
      <Button variant="danger" className="px-2.5 py-1 text-xs" onClick={() => { setTargetRow(r); setLyDo(''); }}>Hủy ngừng chuyền</Button> },
  ];

  return (
    <div>
      <Toolbar title="Hủy ngừng chuyền"
        search={search} onSearch={(v) => { setSearch(v); setPage(1); }}
        searchPlaceholder="Tìm lý do, chuyền, mã lệnh, code phần...">
        <Badge tone="info">{meta.total} lần ngừng</Badge>
      </Toolbar>

      <DataTable columns={columns} rows={rows} loading={loading} rowKey="id" sttStart={(meta.page - 1) * 20}
        emptyText="Không có lần ngừng chuyền nào" />
      <Pagination page={meta.page} totalPages={meta.totalPages} total={meta.total} onPage={setPage} />

      <Modal
        open={!!target}
        onClose={() => setTargetRow(null)}
        title="Hủy lần ngừng chuyền"
        footer={
          <>
            <Button chiXemOk variant="ghost" onClick={() => setTargetRow(null)}>Đóng</Button>
            <Button variant="danger" onClick={doCancel} loading={busy} disabled={!lyDo.trim()}>Xác nhận hủy</Button>
          </>
        }
      >
        <div className="mb-3 rounded-control border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
          Lần ngừng trên <b>{target?.ten_chuyen || target?.ma_chuyen || '—'}</b> lúc <b>{fmtTime(target?.tg_bd_ngung)}</b> sẽ không
          còn tính vào phút ngừng và Báo cáo dừng chuyền.{target?.trang_thai === 'DANG_NGUNG' ? ' Chuyền đang ngừng sẽ chuyển về đang chạy.' : ''}
        </div>
        <Field label="Lý do hủy" required>
          <Textarea rows={2} value={lyDo} onChange={(e) => setLyDo(e.target.value)}
            placeholder="Vd: bấm nhầm, ghi sai lý do..." />
        </Field>
      </Modal>
    </div>
  );
}

// ─── Mở lại tem in (14/10/2026) ─────────────────────────────────────────────
// Tem bị hủy bằng "Hủy lệnh in tem" / nút Hủy ở "Tem đã in" (và chưa bị đụng sau đó, lệnh/phiếu còn sống) ⇒ mở lại về
// trạng thái trước khi hủy, SL tính lại vào đã in (≤ 110% SL release), phiếu in tem bên ERP được gửi lại cùng IDMES.
// Danh sách + guard do backend tính (`production.repository MO_LAI_DUOC_SQL`) — không tự suy ở đây.
function TemReopenSection({ show }) {
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [target, setTargetRow] = useState(null);
  const [lyDo, setLyDo] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listReopenableTem({ search, page, limit: 20 });
      setRows(res.data.items);
      setMeta(res.data.meta);
    } catch (e) {
      show(e.message || 'Lỗi tải', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, page, show]);

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const doReopen = async () => {
    if (!lyDo.trim()) return;
    setBusy(true);
    try {
      const res = await moLaiTem(target.id, lyDo.trim());
      const d = res.data || {};
      show(`Đã mở lại tem ${d.ma_tem} (${fmtNum(d.so_luong)} cái) — tính lại vào lệnh ${d.ma_lenh_san_xuat}${d.gui_lai_erp ? ', đang gửi lại phiếu in tem sang ERP' : ''}.`);
      setTargetRow(null); setLyDo('');
      load();
    } catch (e) {
      show(e.message || 'Mở lại tem thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    cotNgayXacNhan((r) => r.tg_huy, () => 'Hủy in tem'),
    { key: 'ma_tem', header: 'Mã tem', render: (r) => <Badge tone="default">{r.ma_tem}</Badge> },
    { key: 'so_luong', header: 'SL in', className: 'text-right tabular-nums', render: (r) => fmtNum(r.so_luong) },
    { key: 'ma_lenh_san_xuat', header: 'Mã lệnh', render: (r) => r.ma_lenh_san_xuat || '—' },
    { key: 'ten_khach_hang', header: 'Khách hàng', className: 'font-medium text-ink', render: (r) => r.ten_khach_hang || '—' },
    { key: 'ma_hang', header: 'Mã hàng', render: (r) => r.ma_hang || '—' },
    { key: 'ma_phan', header: 'Code phần', render: (r) => r.ma_phan || '—' },
    { key: 'mau_vai', header: 'Màu · Kích', render: (r) => [r.mau_vai, r.kich_vai, r.kich_phim].filter(Boolean).join(' · ') || '—' },
    { key: 'nguoi_huy', header: 'Người hủy', render: (r) => r.nguoi_huy || '—' },
    { key: 'ly_do_huy', header: 'Lý do hủy', render: (r) => r.ly_do_huy || '—' },
    { key: 'actions', header: '', className: 'text-right whitespace-nowrap', render: (r) =>
      <Button className="px-2.5 py-1 text-xs" onClick={() => { setTargetRow(r); setLyDo(''); }}>Mở lại tem</Button> },
  ];

  return (
    <div>
      <Toolbar title="Mở lại tem in (khôi phục tem đã hủy)"
        search={search} onSearch={(v) => { setSearch(v); setPage(1); }}
        searchPlaceholder="Tìm mã tem, mã lệnh, code phần, mã hàng, màu/kích...">
        <Badge tone="default">{meta.total} tem mở lại được</Badge>
      </Toolbar>

      <DataTable columns={columns} rows={rows} loading={loading} rowKey="id" sttStart={(meta.page - 1) * 20}
        emptyText="Không có tem in nào đã hủy mà mở lại được" />
      <Pagination page={meta.page} totalPages={meta.totalPages} total={meta.total} onPage={setPage} />

      <Modal
        open={!!target}
        onClose={() => setTargetRow(null)}
        title={`Mở lại tem ${target?.ma_tem || ''}`}
        footer={
          <>
            <Button chiXemOk variant="ghost" onClick={() => setTargetRow(null)}>Đóng</Button>
            <Button onClick={doReopen} loading={busy} disabled={!lyDo.trim()}>Xác nhận mở lại tem</Button>
          </>
        }
      >
        <div className="mb-3 rounded-control border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-700">
          Tem <b>{target?.ma_tem}</b> ({fmtNum(target?.so_luong)} cái) về lại trạng thái <b>trước khi hủy</b> (đang phơi / chờ
          kiểm) và tính lại vào số đã in của lệnh <b>{target?.ma_lenh_san_xuat}</b> — không được vượt 110% SL release (lệnh
          đã in bù tem khác thì hủy bớt tem đó trước). Phiếu in tem bên ERP được gửi lại cùng IDMES.
        </div>
        <Field label="Lý do mở lại" required>
          <Textarea rows={2} value={lyDo} onChange={(e) => setLyDo(e.target.value)}
            placeholder="Vd: hủy nhầm tem..." />
        </Field>
      </Modal>
    </div>
  );
}

// ─── Hủy tem gia công ───────────────────────────────────────────────────────
// Hàng gia công về NHIỀU LẦN, mỗi lần "Chuyển OQC" tạo 1 tem riêng. Bấm nhầm / nhập sai SL thì hủy
// tem đó: SL quay lại phần CHƯA nhận của lệnh (KHÔNG cộng thêm vào SL release) và lệnh hiện lại ở
// màn Kế hoạch > Gia công để nhận tiếp.
function GiaCongTemCancelSection({ show }) {
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [target, setTargetRow] = useState(null);
  const [lyDo, setLyDo] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await giaCongTemCancelable({ search, page, limit: 20 });
      setRows(res.data.items);
      setMeta(res.data.meta);
    } catch (e) {
      show(e.message || 'Lỗi tải', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, page, show]);

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const doCancel = async () => {
    if (!lyDo.trim()) { show('Nhập lý do hủy tem gia công', 'error'); return; }
    setBusy(true);
    try {
      const res = await huyGiaCongTem(target.tem_id, lyDo.trim());
      const d = res.data || {};
      show(`Đã hủy tem ${d.ma_tem} (${fmtNum(d.so_luong)} cái) — lệnh ${d.ma_lenh} còn lại ${fmtNum(d.con_lai)} chờ nhận.`);
      setTargetRow(null); setLyDo('');
      load();
    } catch (e) {
      show(e.message || 'Hủy tem gia công thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    cotNgayXacNhan((r) => r.tg_chuyen, () => 'Nhận hàng về'),
    { key: 'ma_tem', header: 'Mã tem', render: (r) => <Badge tone="info">{r.ma_tem}</Badge> },
    { key: 'so_luong', header: 'SL đã chuyển', className: 'text-right tabular-nums', render: (r) => fmtNum(r.so_luong) },
    { key: 'ma_lenh_san_xuat', header: 'Mã đợt SX', render: (r) => r.ma_lenh_san_xuat || '—' },
    { key: 'so_luong_release', header: 'SL release', className: 'text-right tabular-nums', render: (r) => fmtNum(r.so_luong_release) },
    { key: 'da_chuyen', header: 'Đã nhận', className: 'text-right tabular-nums', render: (r) => fmtNum(r.da_chuyen) },
    { key: 'ten_chuyen', header: 'Chuyền gia công', render: (r) => r.ten_chuyen || '—' },
    { key: 'ten_khach_hang', header: 'Khách hàng', className: 'font-medium text-ink', render: (r) => r.ten_khach_hang || '—' },
    { key: 'ma_hang', header: 'Mã hàng', render: (r) => r.ma_hang || '—' },
    { key: 'ma_phan', header: 'Code phần', render: (r) => r.ma_phan || '—' },
    { key: 'mau_vai', header: 'Màu · Kích', render: (r) => [r.mau_vai, r.kich_vai, r.kich_phim].filter(Boolean).join(' · ') || '—' },
    { key: 'nguoi_chuyen', header: 'Người chuyển', render: (r) => r.nguoi_chuyen || '—' },
    { key: 'actions', header: '', className: 'text-right whitespace-nowrap', render: (r) =>
      <Button variant="danger" className="px-2.5 py-1 text-xs"
        onClick={() => { setTargetRow(r); setLyDo(''); }}>Hủy tem gia công</Button> },
  ];

  return (
    <div>
      <Toolbar title="Hủy tem gia công"
        subtitle="Bấm 'Chuyển OQC' nhầm hoặc nhập sai số lượng nhận về — hủy tem để trả số lượng đó về phần chờ nhận của lệnh"
        search={search} onSearch={(v) => { setSearch(v); setPage(1); }}
        searchPlaceholder="Tìm mã tem, mã đợt SX, code phần, mã hàng...">
        <Badge tone="info">{meta.total} tem hủy được</Badge>
      </Toolbar>

      <div className="mb-3 rounded-control border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-700">
        Chỉ hủy được tem gia công <b>chưa qua OQC và chưa giao</b>. Hủy xong: số lượng của tem quay lại phần
        <b> chờ nhận</b> của lệnh (SL release <b>giữ nguyên</b>, không cộng thêm) và lệnh hiện lại ở màn
        <b> Kế hoạch → Gia công</b> để nhận tiếp.
      </div>

      <DataTable columns={columns} rows={rows} loading={loading} rowKey="tem_id" sttStart={(meta.page - 1) * 20}
        emptyText="Không có tem gia công nào hủy được" />
      <Pagination page={meta.page} totalPages={meta.totalPages} total={meta.total} onPage={setPage} />

      <Modal
        open={!!target}
        onClose={() => setTargetRow(null)}
        title={`Hủy tem gia công ${target?.ma_tem || ''}`}
        footer={
          <>
            <Button chiXemOk variant="ghost" onClick={() => setTargetRow(null)}>Đóng</Button>
            <Button variant="danger" onClick={doCancel} loading={busy}>Xác nhận hủy tem</Button>
          </>
        }
      >
        <div className="mb-3 rounded-control border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
          Tem <b>{target?.ma_tem}</b> ({fmtNum(target?.so_luong)} cái) sẽ bị <b>hủy</b> và rời khỏi màn OQC.
          Lệnh <b>{target?.ma_lenh_san_xuat}</b> quay lại màn Gia công với phần còn lại là
          <b> {fmtNum((Number(target?.so_luong_release) || 0) - (Number(target?.da_chuyen) || 0) + (Number(target?.so_luong) || 0))}</b>.
        </div>
        <Field label="Lý do (bắt buộc)">
          <Textarea rows={2} value={lyDo} onChange={(e) => setLyDo(e.target.value)}
            placeholder="Vd: bấm nhầm, nhập sai số lượng nhận về..." />
        </Field>
      </Modal>
    </div>
  );
}

// ─── Tab 4: Đóng lệnh sản xuất (= Chạy hoàn tất khi lệch SL không bấm được) ──
function CloseProductionSection({ show }) {
  const [rows, setRows] = useState([]);
  const [reopenRows, setReopenRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [target, setTargetRow] = useState(null); // phiếu đang đóng
  const [reopen, setReopen] = useState(null);     // phiếu đang mở lại
  const [lyDo, setLyDo] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [res, resReopen] = await Promise.all([listCloseCandidates(), listReopenCandidates()]);
      setRows(res.data);
      setReopenRows(resReopen.data);
    } catch (e) {
      show(e.message || 'Lỗi tải', 'error');
    } finally {
      setLoading(false);
    }
  }, [show]);

  useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [load]);

  const kw = chuanTuKhoa(search);
  const view = kw
    ? rows.filter((r) => khopNhieu([r.ma_lenh_san_xuat, r.ma_phan, r.ma_hang, r.mau_vai, r.kich_vai, r.kich_phim, r.ten_khach_hang], kw))
    : rows;

  const doClose = async () => {
    setBusy(true);
    try {
      const res = await closeProduction(target.phieu_id, lyDo.trim() || null);
      show(`Đã đóng lệnh sản xuất ${res.data.ma_lenh_san_xuat || ''} (đã in ${fmtNum(res.data.printed)}) — chuyển sang Chờ khô.`);
      setTargetRow(null); setLyDo('');
      load();
    } catch (e) {
      show(e.message || 'Đóng lệnh thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  const doReopen = async () => {
    setBusy(true);
    try {
      const res = await reopenProduction(reopen.phieu_id);
      show(`Đã mở lại lệnh sản xuất ${res.data.ma_lenh_san_xuat || ''} — tiếp tục in, giữ nguyên số lượng đã có.`);
      setReopen(null);
      load();
    } catch (e) {
      show(e.message || 'Mở lại lệnh thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  const pct = (r) => (r.target > 0 ? Math.round((Number(r.printed) / Number(r.target)) * 100) : null);

  const columns = [
    cotNgayXacNhan((r) => r.tg_bd, () => 'Xác nhận chạy'),
    { key: 'ma_lenh_san_xuat', header: 'Mã lệnh', render: (r) => <Badge tone="info">{r.ma_lenh_san_xuat}</Badge> },
    { key: 'ten_khach_hang', header: 'Khách hàng', className: 'font-medium text-ink', render: (r) => r.ten_khach_hang || '—' },
    { key: 'ma_hang', header: 'Mã hàng', render: (r) => r.ma_hang || '—' },
    { key: 'ma_phan', header: 'Code phần', render: (r) => r.ma_phan || '—' },
    { key: 'mau_vai', header: 'Màu · Kích', render: (r) => [r.mau_vai, r.kich_vai, r.kich_phim].filter(Boolean).join(' · ') || '—' },
    { key: 'chuyen', header: 'Chuyền', render: (r) => r.ten_chuyen || r.ma_chuyen || '—' },
    { key: 'printed', header: 'Đã in / SL', className: 'text-right tabular-nums', render: (r) => {
      const p = pct(r);
      const low = p != null && p < 90;
      return (
        <span className={low ? 'font-semibold text-amber-600' : ''}>
          {fmtNum(r.printed)} / {fmtNum(r.target)}{p != null ? ` (${p}%)` : ''}
        </span>
      );
    } },
    { key: 'actions', header: '', className: 'text-right whitespace-nowrap', render: (r) =>
      <Button variant="danger" className="px-2.5 py-1 text-xs" onClick={() => { setTargetRow(r); setLyDo(''); }}>Đóng lệnh</Button> },
  ];

  const reopenCols = [
    cotNgayXacNhan((r) => r.tg_kt, () => 'Đóng lệnh / chạy hoàn tất'),
    { key: 'ma_lenh_san_xuat', header: 'Mã lệnh', render: (r) => <Badge tone="info">{r.ma_lenh_san_xuat}</Badge> },
    { key: 'ten_khach_hang', header: 'Khách hàng', className: 'font-medium text-ink', render: (r) => r.ten_khach_hang || '—' },
    { key: 'ma_hang', header: 'Mã hàng', render: (r) => r.ma_hang || '—' },
    { key: 'ma_phan', header: 'Code phần', render: (r) => r.ma_phan || '—' },
    { key: 'mau_vai', header: 'Màu · Kích', render: (r) => [r.mau_vai, r.kich_vai, r.kich_phim].filter(Boolean).join(' · ') || '—' },
    { key: 'chuyen', header: 'Chuyền', render: (r) => r.ten_chuyen || r.ma_chuyen || '—' },
    { key: 'printed', header: 'Đã in / SL', className: 'text-right tabular-nums', render: (r) =>
      `${fmtNum(r.printed)} / ${fmtNum(r.target)}` },
    { key: 'actions', header: '', className: 'text-right whitespace-nowrap', render: (r) =>
      <Button className="px-2.5 py-1 text-xs" onClick={() => setReopen(r)}>Mở lại</Button> },
  ];
  const reopenView = kw
    ? reopenRows.filter((r) => khopNhieu([r.ma_lenh_san_xuat, r.ma_phan, r.ma_hang, r.mau_vai, r.kich_vai, r.kich_phim, r.ten_khach_hang], kw))
    : reopenRows;

  return (
    <div>
      <Toolbar title="Đóng lệnh sản xuất"
        subtitle="Lệnh đang chạy nhưng lệch SL nên không bấm được 'Chạy hoàn tất' — đóng tại đây (tương đương Chạy hoàn tất) để chuyển sang Chờ khô/kiểm"
        search={search} onSearch={setSearch} searchPlaceholder="Tìm mã lệnh, code phần, mã hàng, màu/kích...">
        <Badge tone="info">{view.length} lệnh đang chạy</Badge>
      </Toolbar>

      <div className="mb-3 rounded-control border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
        Đóng lệnh = <b>Chạy hoàn tất</b> cho phiếu đang chạy (không cần đủ 50% SL release — đã in + vải hủy). Sau khi đóng, tem đã in đi tiếp
        <b> Chờ khô → KCS</b> bình thường. Thao tác được ghi <b>audit</b> (người, giờ, SL đã in, lý do).
      </div>

      <DataTable columns={columns} rows={view} loading={loading} rowKey="phieu_id" sttStart={0}
        emptyText="Không có lệnh nào đang chạy" />

      {/* Mở lại lệnh sản xuất đã đóng/hoàn tất (trong 2 ngày) */}
      <div className="mt-8 mb-2 flex items-center gap-2">
        <h3 className="text-sm font-semibold text-ink">Mở lại lệnh sản xuất</h3>
        <Badge tone="default">{reopenView.length} lệnh (2 ngày gần nhất)</Badge>
      </div>
      <div className="mb-3 rounded-control border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-700">
        Lệnh đã <b>đóng / chạy hoàn tất</b> trong <b>2 ngày</b> gần nhất — mở lại để <b>in tiếp</b> (đóng nhầm hoặc cần in thêm).
        Mở lại <b>giữ nguyên số lượng đã in</b>; phiếu quay lại <b>đang chạy</b> để in tiếp trên màn Sản xuất.
      </div>
      <DataTable columns={reopenCols} rows={reopenView} loading={loading} rowKey="phieu_id" sttStart={0}
        emptyText="Không có lệnh nào đóng trong 2 ngày gần nhất" />

      <ConfirmDialog
        open={!!reopen}
        onClose={() => setReopen(null)}
        onConfirm={doReopen}
        loading={busy}
        title="Mở lại lệnh sản xuất"
        message={reopen
          ? `Mở lại lệnh ${reopen.ma_lenh_san_xuat} (đã in ${fmtNum(reopen.printed)}/${fmtNum(reopen.target)}, đóng lúc ${fmtTime(reopen.tg_kt)})? Phiếu quay lại "đang chạy" để in tiếp — số lượng đã in được giữ nguyên.`
          : ''}
        confirmText="Mở lại lệnh"
      />

      <Modal
        open={!!target}
        onClose={() => setTargetRow(null)}
        title={`Đóng lệnh sản xuất ${target?.ma_lenh_san_xuat || ''}`}
        footer={
          <>
            <Button chiXemOk variant="ghost" onClick={() => setTargetRow(null)}>Đóng</Button>
            <Button variant="danger" onClick={doClose} loading={busy}>Xác nhận đóng lệnh</Button>
          </>
        }
      >
        <div className="mb-3 rounded-control border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
          Lệnh <b>{target?.ma_lenh_san_xuat}</b> đã in <b>{fmtNum(target?.printed)}</b> / {fmtNum(target?.target)}
          {target && pct(target) != null ? ` (${pct(target)}%)` : ''}. Xác nhận <b>đóng lệnh</b> (= Chạy hoàn tất) —
          phiếu chuyển sang hoàn tất, tem đi tiếp Chờ khô/kiểm. Không tự hoàn tác.
        </div>
        <Field label="Lý do (khuyến nghị)">
          <Textarea rows={2} value={lyDo} onChange={(e) => setLyDo(e.target.value)}
            placeholder="Vd: lệch số lượng do vải hủy, không đủ 50% nhưng đã chạy xong..." />
        </Field>
      </Modal>
    </div>
  );
}

// ─── Tab 5: Hủy lệnh ĐANG CHẠY (bấm nhầm Xác nhận chạy) → về chờ chạy ────────
function UndoStartSection({ show }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [confirm, setConfirm] = useState(null); // lệnh đang hủy chạy
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listUndoStartCandidates();
      setRows(res.data);
    } catch (e) {
      show(e.message || 'Lỗi tải', 'error');
    } finally {
      setLoading(false);
    }
  }, [show]);

  useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [load]);

  const kw = chuanTuKhoa(search);
  const view = kw
    ? rows.filter((r) => khopNhieu([r.ma_lenh_san_xuat, r.ma_phan, r.ma_hang, r.mau_vai, r.kich_vai, r.kich_phim, r.ten_khach_hang], kw))
    : rows;

  const doUndo = async () => {
    setBusy(true);
    try {
      const res = await undoStartProduction(confirm.phieu_id);
      show(`Đã hủy lệnh đang chạy ${res.data.ma_lenh_san_xuat || ''} — quay về danh sách chờ chạy.`);
      setConfirm(null);
      load();
    } catch (e) {
      show(e.message || 'Hủy lệnh chạy thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    cotNgayXacNhan((r) => r.tg_bd, () => 'Xác nhận chạy'),
    { key: 'ma_lenh_san_xuat', header: 'Mã lệnh', render: (r) => <Badge tone="info">{r.ma_lenh_san_xuat}</Badge> },
    { key: 'ten_khach_hang', header: 'Khách hàng', className: 'font-medium text-ink', render: (r) => r.ten_khach_hang || '—' },
    { key: 'ma_hang', header: 'Mã hàng', render: (r) => r.ma_hang || '—' },
    { key: 'ma_phan', header: 'Code phần', render: (r) => r.ma_phan || '—' },
    { key: 'mau_vai', header: 'Màu · Kích', render: (r) => [r.mau_vai, r.kich_vai, r.kich_phim].filter(Boolean).join(' · ') || '—' },
    { key: 'chuyen', header: 'Chuyền', render: (r) => r.ten_chuyen || r.ma_chuyen || '—' },
    { key: 'actions', header: '', className: 'text-right whitespace-nowrap', render: (r) =>
      <Button variant="danger" className="px-2.5 py-1 text-xs" onClick={() => setConfirm(r)}>Hủy lệnh chạy</Button> },
  ];

  return (
    <div>
      <Toolbar title="Hủy lệnh đang chạy"
        subtitle="Lỡ bấm nhầm 'Xác nhận chạy' (chưa in tem) — hủy để lệnh quay lại danh sách chờ chạy"
        search={search} onSearch={setSearch} searchPlaceholder="Tìm mã lệnh, code phần, mã hàng, màu/kích...">
        <Badge tone="info">{view.length} lệnh (chưa in tem)</Badge>
      </Toolbar>

      <div className="mb-3 rounded-control border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-700">
        Chỉ hủy được lệnh <b>chưa in tem nào</b>. Sau khi hủy, lệnh trở lại <b>chờ chạy</b> để bấm Xác nhận chạy lại.
        Lệnh đã in tem thì dùng <b>Hủy lệnh in tem</b> hoặc <b>Đóng lệnh sản xuất</b>.
      </div>

      <DataTable columns={columns} rows={view} loading={loading} rowKey="phieu_id" sttStart={0}
        emptyText="Không có lệnh đang chạy nào (chưa in tem)" />

      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        onConfirm={doUndo}
        loading={busy}
        title="Hủy lệnh đang chạy"
        message={confirm
          ? `Hủy xác nhận chạy lệnh ${confirm.ma_lenh_san_xuat} (chuyền ${confirm.ten_chuyen || confirm.ma_chuyen || '—'})? Lệnh sẽ quay lại danh sách chờ chạy để bấm Xác nhận chạy lại.`
          : ''}
        confirmText="Hủy lệnh chạy"
        variant="danger"
      />
    </div>
  );
}

// ─── Tab 6-8: Hủy xác nhận KCS / Sửa / OQC (đảo sổ cái tem, đánh dấu audit) ──
const QC_CANCEL_CFG = {
  kcs: {
    short: 'KCS', title: 'Hủy xác nhận KCS',
    subtitle: 'Lỡ xác nhận KCS lộn / nhập sai số — hủy để đảo sổ cái về trước, tem quay lại chờ KCS',
    list: listCancelKcs, cancel: cancelKcs, ketQua: true,
    detail: (r) => `Đạt ${fmtNum(r.so_luong_dat)} · Hư ${fmtNum(r.so_luong_loi)} · Hủy ${fmtNum(r.so_luong_huy)}`
      + (r.so_luong_chenh_lech ? ` · Chênh ${r.so_luong_chenh_lech > 0 ? '+' : ''}${r.so_luong_chenh_lech}` : ''),
    hint: 'Chỉ hủy được khi phần ĐẠT của lần đó chưa đi tiếp OQC và phần SỬA chưa xử lý ở màn Sửa. Tem quay lại chờ KCS.',
  },
  sua: {
    short: 'Sửa', title: 'Hủy xác nhận Sửa',
    subtitle: 'Lỡ xác nhận Sửa lộn / nhập sai số — hủy để đảo sổ cái về trước, phần quay lại chờ sửa',
    list: listCancelSua, cancel: cancelSua,
    detail: (r) => `Sửa ${fmtNum(r.so_luong_sua)} · Đạt ${fmtNum(r.so_luong_sua_dat)} · Hủy ${fmtNum(r.so_luong_sua_huy)}`,
    hint: 'Chỉ hủy được khi phần SỬA ĐẠT của lần đó chưa đi tiếp OQC. Phần này quay lại chờ sửa.',
  },
  oqc: {
    short: 'OQC', title: 'Hủy xác nhận OQC',
    subtitle: 'Lỡ xác nhận OQC lộn / nhập sai số — hủy để đảo sổ cái về trước, tem quay lại chờ OQC',
    list: listCancelOqc, cancel: cancelOqc, ketQua: true, choGiao: true,
    detail: (r) => `Kiểm ${fmtNum(r.so_luong_kiem)} · Đạt ${fmtNum(r.so_luong_dat)} · Lỗi ${fmtNum(r.so_luong_loi)}`,
    hint: 'Chỉ hủy được khi phần OQC ĐẠT của lần đó chưa được GIAO. Tem quay lại chờ OQC.',
  },
};

// Ô tìm khớp MÃ TEM / CODE PHẦN ⇒ tìm ở server, MỌI NGÀY (28/12/2026: "nhập mã tem rồi thì không cần lọc theo ngày"); khách, mã hàng,
//   màu / kích ⇒ lọc trong danh sách của ngày đang chọn. Hai tập gộp lại, mới nhất trước.
function QcCancelSection({ show, kind }) {
  const cfg = QC_CANCEL_CFG[kind];
  const [rows, setRows] = useState([]);
  const [timThay, setTimThay] = useState([]); // lượt khớp mã tem / code phần, mọi ngày
  const [dangTim, setDangTim] = useState(false);
  const [lanTai, setLanTai] = useState(0); // +1 sau khi hủy ⇒ tìm lại
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState(todayStr);
  const [search, setSearch] = useState('');
  const [target, setTargetRow] = useState(null);
  const [lyDo, setLyDo] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await cfg.list({ date });
      setRows(res.data);
    } catch (e) {
      show(e.message || 'Lỗi tải', 'error');
    } finally {
      setLoading(false);
    }
  }, [date, show, cfg]);

  useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [load]);

  const maTim = search.trim().length >= 3 ? search.trim() : '';
  useEffect(() => {
    if (!maTim) { setTimThay([]); setDangTim(false); return undefined; }
    let bo = false; // ô tìm đã đổi ⇒ bỏ kết quả của lượt cũ
    setDangTim(true);
    const t = setTimeout(async () => {
      try {
        const res = await cfg.list({ q: maTim });
        if (!bo) setTimThay(res.data || []);
      } catch (e) {
        if (!bo) { setTimThay([]); show(e.message || 'Lỗi tìm', 'error'); }
      } finally {
        if (!bo) setDangTim(false);
      }
    }, 300);
    return () => { bo = true; clearTimeout(t); };
  }, [maTim, cfg, show, lanTai]);

  const kw = chuanTuKhoa(search);
  const view = useMemo(() => {
    if (!kw) return rows;
    const trongNgay = rows.filter((r) => khopNhieu([r.ma_tem, r.ma_phan, r.ma_hang, r.mau_vai, r.kich_vai, r.kich_phim, r.ten_khach_hang], kw));
    const theoId = new Map([...(maTim ? timThay : []), ...trongNgay].map((r) => [r.id, r]));
    return [...theoId.values()].sort((a, b) => new Date(b.tg) - new Date(a.tg));
  }, [rows, timThay, maTim, kw]);

  const doCancel = async () => {
    setBusy(true);
    try {
      await cfg.cancel(target.id, lyDo.trim() || null);
      show(`Đã hủy xác nhận ${cfg.short} — tem ${target.ma_tem} đã đảo về trước lần xác nhận.`);
      setTargetRow(null); setLyDo('');
      load();
      setLanTai((n) => n + 1);
    } catch (e) {
      show(e.message || 'Hủy xác nhận thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    cotNgayXacNhan((r) => r.tg),
    { key: 'ma_tem', header: 'Tem', render: (r) => <Badge tone="info">{r.ma_tem}</Badge> },
    { key: 'ten_khach_hang', header: 'Khách hàng', className: 'font-medium text-ink', render: (r) => r.ten_khach_hang || '—' },
    { key: 'ma_hang', header: 'Mã hàng', render: (r) => r.ma_hang || '—' },
    { key: 'ma_phan', header: 'Code phần', render: (r) => r.ma_phan || '—' },
    { key: 'mau_vai', header: 'Màu · Kích', render: (r) => [r.mau_vai, r.kich_vai, r.kich_phim].filter(Boolean).join(' · ') || '—' },
    ...(cfg.ketQua ? [{ key: 'ket_qua', header: 'Kết quả', render: (r) => (
      <div className="flex items-center gap-1">
        <Badge tone={r.ket_qua === 'DAT' ? 'success' : 'danger'}>{r.ket_qua === 'DAT' ? 'Đạt' : (r.ket_qua === 'KHONG_DAT' ? 'Không đạt' : (r.ket_qua || '—'))}</Badge>
        {cfg.choGiao && r.cho_giao ? <Badge tone="warning">Cho giao</Badge> : null}
      </div>
    ) }] : []),
    { key: 'detail', header: 'Số lượng', render: (r) => <span className="text-xs text-ink-soft">{cfg.detail(r)}</span> },
    { key: 'nguoi', header: 'Người xác nhận', render: (r) => r.nguoi || '—' },
    { key: 'actions', header: '', className: 'text-right whitespace-nowrap', render: (r) =>
      <Button variant="danger" className="px-2.5 py-1 text-xs" onClick={() => { setTargetRow(r); setLyDo(''); }}>Hủy xác nhận</Button> },
  ];

  return (
    <div>
      <Toolbar title={cfg.title} subtitle={cfg.subtitle}
        search={search} onSearch={setSearch} searchPlaceholder="Mã tem / code phần (mọi ngày), khách, mã hàng...">
        <NgayInput value={date} onChange={(e) => setDate(e.target.value)} title="Ngày xác nhận — ô tìm là mã tem / code phần thì tìm mọi ngày"
          className="h-10 rounded-input border border-line px-3 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/10" />
        <Badge tone="info">{view.length} lượt</Badge>
      </Toolbar>

      <div className="mb-3 rounded-control border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-700">
        {cfg.hint} Thao tác được ghi <b>audit</b> (người, giờ, lý do) và loại bản ghi khỏi lịch sử/hành trình.
      </div>

      <DataTable columns={columns} rows={view} loading={loading || (dangTim && !view.length)} rowKey="id" sttStart={0}
        emptyText={kw ? 'Không có lượt xác nhận nào khớp (đã tìm mã tem / code phần ở mọi ngày)' : 'Không có lượt xác nhận nào trong ngày'} />

      <Modal
        open={!!target}
        onClose={() => setTargetRow(null)}
        title={`Hủy xác nhận ${cfg.short} — ${target?.ma_tem || ''}`}
        footer={
          <>
            <Button chiXemOk variant="ghost" onClick={() => setTargetRow(null)}>Đóng</Button>
            <Button variant="danger" onClick={doCancel} loading={busy}>Xác nhận hủy</Button>
          </>
        }
      >
        <div className="mb-3 rounded-control border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
          Hủy lần xác nhận {cfg.short} của tem <b>{target?.ma_tem}</b> ({target ? cfg.detail(target) : ''}).
          Sổ cái số lượng của tem sẽ <b>đảo về trước</b> lần này. {cfg.hint}
        </div>
        <Field label="Lý do (khuyến nghị)">
          <Textarea rows={2} value={lyDo} onChange={(e) => setLyDo(e.target.value)}
            placeholder="Vd: nhập sai số lượng, xác nhận nhầm tem..." />
        </Field>
      </Modal>
    </div>
  );
}

// ─── Tab: MỞ LẠI xác nhận KCS / Sửa đã hủy (25/11/2026, người dùng: "kcs, phân loại lỗi, sửa khi hủy vẫn cho mở lại") ───
// Danh sách = lượt ĐANG bị hủy, theo NGÀY HỦY (hoặc ô tìm mã tem / code phần — mọi ngày, tìm ở server). Mở lại = trả đúng số
//   của lượt vào tem (kể cả tem 17 của lượt), gửi lại ERP cùng IDMES — backend `quality.service moLaiKcs / moLaiSua`, lý do
//   BẮT BUỘC. Bị chặn khi phần hàng đã được kiểm / sửa lại bằng lượt khác (thông báo nói rõ).
const QC_MO_LAI_CFG = {
  kcs: {
    short: 'KCS', title: 'Mở lại xác nhận KCS',
    subtitle: 'Lượt KCS đã bị hủy xác nhận — mở lại để trả đúng số của lượt vào tem (kể cả tem 17 giao trước)',
    list: listMoLaiKcs, moLai: moLaiKcs, detail: QC_CANCEL_CFG.kcs.detail,
    hint: 'Chỉ mở lại được khi phần hàng của lượt CHƯA được kiểm lại bằng lượt khác. Lượt tự hủy do OQC trả về KCS thì kiểm lại ở màn KCS.',
  },
  sua: {
    short: 'Sửa', title: 'Mở lại xác nhận Sửa',
    subtitle: 'Lượt Sửa đã bị hủy xác nhận — mở lại để trả đúng số sửa đạt / hủy vào tem (kể cả tem 17 sửa đạt)',
    list: listMoLaiSua, moLai: moLaiSua, detail: QC_CANCEL_CFG.sua.detail,
    hint: 'Chỉ mở lại được khi phần chờ sửa của tem còn đủ (chưa sửa lại bằng lượt khác / chưa hủy tem sửa).',
  },
};
function QcReopenSection({ show, kind }) {
  const cfg = QC_MO_LAI_CFG[kind];
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState(todayStr);
  const [search, setSearch] = useState('');
  const [target, setTargetRow] = useState(null);
  const [lyDo, setLyDo] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await cfg.list(date, search.trim());
      setRows(res.data || []);
    } catch (e) {
      show(e.message || 'Lỗi tải', 'error');
    } finally {
      setLoading(false);
    }
  }, [date, search, show, cfg]);
  useEffect(() => { const t = setTimeout(load, 300); return () => clearTimeout(t); }, [load]);

  const doMoLai = async () => {
    if (!lyDo.trim()) { show('Phải nhập lý do mở lại', 'error'); return; }
    setBusy(true);
    try {
      const res = await cfg.moLai(target.id, lyDo.trim());
      const d = res.data || {};
      show(`Đã mở lại lượt ${cfg.short} của tem ${target.ma_tem}${d.ma_tem_17 ? ` (tem 17 ${d.ma_tem_17} trở lại)` : ''}.`);
      setTargetRow(null); setLyDo('');
      load();
    } catch (e) {
      show(e.message || 'Mở lại thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  const tuDong = (r) => r.nguon_huy === 'OQC_TRA_VE_KCS';
  const columns = [
    cotNgayXacNhan((r) => r.tg_huy, (r) => [r.nguoi_huy, r.ly_do_huy].filter(Boolean).join(' — ') || 'Hủy xác nhận'),
    { key: 'ma_tem', header: 'Tem', render: (r) => <Badge tone="info">{r.ma_tem}</Badge> },
    { key: 'ten_khach_hang', header: 'Khách hàng', className: 'font-medium text-ink', render: (r) => r.ten_khach_hang || '—' },
    { key: 'ma_phan', header: 'Code phần', render: (r) => r.ma_phan || '—' },
    { key: 'mau_vai', header: 'Màu · Kích', render: (r) => [r.mau_vai, r.kich_vai, r.kich_phim].filter(Boolean).join(' · ') || '—' },
    { key: 'detail', header: 'Số lượng của lượt', render: (r) => <span className="text-xs text-ink-soft">{cfg.detail(r)}</span> },
    { key: 'xac_nhan', header: 'Xác nhận lúc', render: (r) => <span className="whitespace-nowrap text-xs">{fmtTime(r.tg)} · {r.nguoi || '—'}</span> },
    { key: 'actions', header: '', className: 'text-right whitespace-nowrap', render: (r) => (
      tuDong(r)
        ? <span className="text-xs text-ink-soft" title="Lượt tự hủy vì OQC trả về KCS — kiểm lại ở màn KCS">Tự hủy (OQC trả về)</span>
        : <Button variant="secondary" className="px-2.5 py-1 text-xs" onClick={() => { setTargetRow(r); setLyDo(''); }}>Mở lại</Button>
    ) },
  ];

  return (
    <div>
      <Toolbar title={cfg.title} subtitle={cfg.subtitle}
        search={search} onSearch={setSearch} searchPlaceholder="Tìm mã tem / code phần (mọi ngày)...">
        <NgayInput value={date} onChange={(e) => setDate(e.target.value)} disabled={!!search.trim()}
          title={search.trim() ? 'Đang tìm mọi ngày theo ô tìm' : 'Ngày HỦY xác nhận'}
          className="h-10 rounded-input border border-line px-3 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 disabled:opacity-50" />
        <Badge tone="info">{rows.length} lượt</Badge>
      </Toolbar>

      <div className="mb-3 rounded-control border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-700">
        {cfg.hint} Ngày lọc = ngày HỦY. Mở lại ghi <b>audit</b> (người, giờ, lý do) và gửi lại ERP cùng phiếu cũ.
      </div>

      <DataTable columns={columns} rows={rows} loading={loading} rowKey="id" sttStart={0}
        emptyText={search.trim() ? 'Không có lượt đã hủy nào khớp ô tìm' : 'Không có lượt nào bị hủy trong ngày'} />

      <Modal
        open={!!target}
        onClose={() => setTargetRow(null)}
        title={`Mở lại xác nhận ${cfg.short} — ${target?.ma_tem || ''}`}
        footer={
          <>
            <Button chiXemOk variant="ghost" onClick={() => setTargetRow(null)}>Đóng</Button>
            <Button onClick={doMoLai} loading={busy} disabled={!lyDo.trim()}>Xác nhận mở lại</Button>
          </>
        }
      >
        <div className="mb-3 rounded-control border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
          Mở lại lượt {cfg.short} của tem <b>{target?.ma_tem}</b> ({target ? cfg.detail(target) : ''}), đã hủy lúc {fmtTime(target?.tg_huy)}
          {target?.ly_do_huy ? ` — lý do hủy: ${target.ly_do_huy}` : ''}. Sổ cái của tem nhận lại <b>đúng số của lượt</b>. {cfg.hint}
        </div>
        <Field label="Lý do mở lại *">
          <Textarea rows={2} value={lyDo} onChange={(e) => setLyDo(e.target.value)} placeholder="Vd: hủy nhầm lượt, xác nhận lại đúng số cũ..." />
        </Field>
      </Modal>
    </div>
  );
}

// ─── Tab: HỦY / MỞ LẠI PHÂN LOẠI LỖI (25/11/2026) — trước chỉ hủy được ở màn Phân loại lỗi, không lấy lại được ───────────
// Hủy = CHÍNH `POST /quality/phan-loai-loi/:temId/huy` của màn Phân loại lỗi (tem về chưa phân loại, hư dồn về sửa, báo ERP
//   hủy SU6). Mở lại = lưu lại ĐÚNG phiếu đã hủy (ảnh chụp ở lần hủy) — `phanloailoi.service moLai`.
const tomTatPhieu = (anh) => {
  const ds = (anh && Array.isArray(anh.dong)) ? anh.dong : [];
  const sua = ds.reduce((a, d) => a + (Number(d.so_luong_sua) || 0), 0);
  const huy = ds.reduce((a, d) => a + (Number(d.so_luong_huy) || 0), 0);
  return { sua, huy, soDong: ds.length, maLoi: [...new Set(ds.map((d) => d.ma_loi).filter(Boolean))].join(', ') };
};
function PhanLoaiCancelSection({ show }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState(todayStr);
  const [search, setSearch] = useState('');
  const [target, setTargetRow] = useState(null);
  const [lyDo, setLyDo] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listPhanLoaiLoi({ ngay: date, search: search.trim() || undefined, moiNgay: 1, tinhTrang: 'DA', page: 1, limit: 200 });
      setRows((res.data && res.data.rows) || []);
    } catch (e) {
      show(e.message || 'Lỗi tải', 'error');
    } finally {
      setLoading(false);
    }
  }, [date, search, show]);
  useEffect(() => { const t = setTimeout(load, 300); return () => clearTimeout(t); }, [load]);

  const doHuy = async () => {
    if (!lyDo.trim()) { show('Phải nhập lý do hủy', 'error'); return; }
    setBusy(true);
    try {
      await huyPhanLoaiLoi(target.tem_id, lyDo.trim());
      show(`Đã hủy phân loại lỗi tem ${target.ma_tem} — tem về chưa phân loại (mở lại ở tab "Mở lại phân loại lỗi").`);
      setTargetRow(null); setLyDo('');
      load();
    } catch (e) {
      show(e.message || 'Hủy phân loại thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    cotNgayXacNhan((r) => r.created_date, (r) => (r.nguoi ? `Phân loại: ${r.nguoi}` : 'Phân loại lỗi')),
    { key: 'ma_tem', header: 'Tem', render: (r) => <Badge tone="info">{r.ma_tem}</Badge> },
    { key: 'ten_khach_hang', header: 'Khách hàng', className: 'font-medium text-ink', render: (r) => r.ten_khach_hang || '—' },
    { key: 'ma_phan', header: 'Code phần', render: (r) => r.ma_phan || '—' },
    { key: 'mau_vai', header: 'Màu · Kích', render: (r) => [r.mau_vai, r.kich_vai, r.kich_phim].filter(Boolean).join(' · ') || '—' },
    { key: 'chia', header: 'Hư → Sửa / Hủy', render: (r) => <span className="text-xs text-ink-soft">Hư {fmtNum(r.sl_hu)} → Sửa {fmtNum(r.sl_kcs_sua)} · Hủy {fmtNum(r.sl_kcs_huy)}</span> },
    { key: 'cac_loi', header: 'Lỗi', render: (r) => <span className="text-xs">{r.cac_loi || '—'}</span> },
    { key: 'actions', header: '', className: 'text-right whitespace-nowrap', render: (r) => (
      Number(r.sl_da_xac_nhan_sua) > 0
        ? <span className="text-xs text-ink-soft" title="Hủy xác nhận Sửa của tem trước">Đã xác nhận sửa</span>
        : <Button variant="danger" className="px-2.5 py-1 text-xs" onClick={() => { setTargetRow(r); setLyDo(''); }}>Hủy phân loại</Button>
    ) },
  ];

  return (
    <div>
      <Toolbar title="Hủy phân loại lỗi" subtitle="Phân loại lỗi nhầm — hủy để tem về chưa phân loại (hư dồn về sửa), báo ERP hủy phiếu phân loại"
        search={search} onSearch={setSearch} searchPlaceholder="Mã tem / code phần (mọi ngày), khách...">
        <NgayInput value={date} onChange={(e) => setDate(e.target.value)} title="Ngày KCS của tem"
          className="h-10 rounded-input border border-line px-3 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/10" />
        <Badge tone="info">{rows.length} tem</Badge>
      </Toolbar>
      <div className="mb-3 rounded-control border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-700">
        Ngày lọc = ngày KCS của tem (như màn Phân loại lỗi); ô tìm là mã tem / code phần thì tìm mọi ngày. Tem đã xác nhận sửa / đã nhận sửa phải
        hủy phần đó trước. Hủy xong mở lại được ở tab <b>Mở lại phân loại lỗi</b>.
      </div>
      <DataTable columns={columns} rows={rows} loading={loading} rowKey="tem_id" sttStart={0}
        emptyText="Không có tem đã phân loại lỗi nào" />
      <Modal open={!!target} onClose={() => setTargetRow(null)} title={`Hủy phân loại lỗi — ${target?.ma_tem || ''}`}
        footer={<>
          <Button chiXemOk variant="ghost" onClick={() => setTargetRow(null)}>Đóng</Button>
          <Button variant="danger" onClick={doHuy} loading={busy} disabled={!lyDo.trim()}>Xác nhận hủy</Button>
        </>}>
        <div className="mb-3 rounded-control border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
          Tem <b>{target?.ma_tem}</b> về <b>chưa phân loại</b>: xóa phiếu ({target?.cac_loi || '—'}), phần hư dồn lại về sửa như trước lần
          phân loại, báo ERP hủy phiếu phân loại đã gửi.
        </div>
        <Field label="Lý do hủy *">
          <Textarea rows={2} value={lyDo} onChange={(e) => setLyDo(e.target.value)} placeholder="Vd: chọn nhầm mã lỗi, chia sai sửa / hủy..." />
        </Field>
      </Modal>
    </div>
  );
}

function PhanLoaiReopenSection({ show }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState(todayStr);
  const [search, setSearch] = useState('');
  const [target, setTargetRow] = useState(null);
  const [lyDo, setLyDo] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listMoLaiPhanLoai(date, search.trim());
      setRows(res.data || []);
    } catch (e) {
      show(e.message || 'Lỗi tải', 'error');
    } finally {
      setLoading(false);
    }
  }, [date, search, show]);
  useEffect(() => { const t = setTimeout(load, 300); return () => clearTimeout(t); }, [load]);

  const doMoLai = async () => {
    if (!lyDo.trim()) { show('Phải nhập lý do mở lại', 'error'); return; }
    setBusy(true);
    try {
      await moLaiPhanLoai(target.huy_id, lyDo.trim());
      show(`Đã mở lại phân loại lỗi tem ${target.ma_tem} — phiếu như trước lần hủy.`);
      setTargetRow(null); setLyDo('');
      load();
    } catch (e) {
      show(e.message || 'Mở lại thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  const lechHu = (r) => { const t = tomTatPhieu(r.anh_chup); return t.sua + t.huy !== Number(r.sl_hu_nay); };
  const columns = [
    cotNgayXacNhan((r) => r.tg_huy, (r) => [r.nguoi_huy, r.ly_do_huy].filter(Boolean).join(' — ') || 'Hủy phân loại'),
    { key: 'ma_tem', header: 'Tem', render: (r) => <Badge tone="info">{r.ma_tem}</Badge> },
    { key: 'ten_khach_hang', header: 'Khách hàng', className: 'font-medium text-ink', render: (r) => r.ten_khach_hang || '—' },
    { key: 'ma_phan', header: 'Code phần', render: (r) => r.ma_phan || '—' },
    { key: 'mau_vai', header: 'Màu · Kích', render: (r) => [r.mau_vai, r.kich_vai, r.kich_phim].filter(Boolean).join(' · ') || '—' },
    { key: 'phieu', header: 'Phiếu đã hủy', render: (r) => {
      const t = tomTatPhieu(r.anh_chup);
      return (
        <span className="text-xs text-ink-soft">
          Sửa {fmtNum(t.sua)} · Hủy {fmtNum(t.huy)} · {t.soDong} dòng{t.maLoi ? ` (${t.maLoi})` : ''}
          {lechHu(r) && <span className="ml-1 text-danger" title="SL hư của tem đã đổi từ lần hủy — mở lại sẽ bị chặn">· hư nay {fmtNum(r.sl_hu_nay)}</span>}
        </span>
      );
    } },
    { key: 'actions', header: '', className: 'text-right whitespace-nowrap', render: (r) => (
      r.mo_duoc
        ? <Button variant="secondary" className="px-2.5 py-1 text-xs" onClick={() => { setTargetRow(r); setLyDo(''); }}>Mở lại</Button>
        : <span className="text-xs text-ink-soft" title="Sau lần hủy này tem đã được phân loại lại / mở lại">{r.da_phan_loai_lai ? 'Đã phân loại lại' : 'Đã có thao tác sau'}</span>
    ) },
  ];

  return (
    <div>
      <Toolbar title="Mở lại phân loại lỗi" subtitle="Phân loại lỗi đã bị hủy — mở lại để lưu lại đúng phiếu cũ (mã lỗi, biện pháp, chia sửa / hủy)"
        search={search} onSearch={setSearch} searchPlaceholder="Tìm mã tem / code phần (mọi ngày)...">
        <NgayInput value={date} onChange={(e) => setDate(e.target.value)} disabled={!!search.trim()} title="Ngày HỦY phân loại"
          className="h-10 rounded-input border border-line px-3 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 disabled:opacity-50" />
        <Badge tone="info">{rows.length} lần hủy</Badge>
      </Toolbar>
      <div className="mb-3 rounded-control border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-700">
        Ngày lọc = ngày HỦY. Chỉ mở lại được lần hủy CUỐI của tem khi tem chưa được phân loại lại; SL hư của tem phải còn như lúc hủy.
        Mở lại gửi lại phiếu phân loại sang ERP.
      </div>
      <DataTable columns={columns} rows={rows} loading={loading} rowKey="huy_id" sttStart={0}
        emptyText={search.trim() ? 'Không có lần hủy nào khớp ô tìm' : 'Không có lần hủy phân loại nào trong ngày'} />
      <Modal open={!!target} onClose={() => setTargetRow(null)} title={`Mở lại phân loại lỗi — ${target?.ma_tem || ''}`}
        footer={<>
          <Button chiXemOk variant="ghost" onClick={() => setTargetRow(null)}>Đóng</Button>
          <Button onClick={doMoLai} loading={busy} disabled={!lyDo.trim()}>Xác nhận mở lại</Button>
        </>}>
        <div className="mb-3 rounded-control border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
          Lưu lại phiếu phân loại của tem <b>{target?.ma_tem}</b> như trước lần hủy lúc {fmtTime(target?.tg_huy)}
          {target ? ` (Sửa ${fmtNum(tomTatPhieu(target.anh_chup).sua)} · Hủy ${fmtNum(tomTatPhieu(target.anh_chup).huy)})` : ''}.
        </div>
        <Field label="Lý do mở lại *">
          <Textarea rows={2} value={lyDo} onChange={(e) => setLyDo(e.target.value)} placeholder="Vd: hủy nhầm phiếu..." />
        </Field>
      </Modal>
    </div>
  );
}

// ─── Trang gộp: Hủy lệnh xác nhận ───────────────────────────────────────────
// ─── Tab: Mở READY — phần in đi tắt READY (đợt mới tự vào Release 1) → ép quay lại READY ───
function ReopenReadySection({ show }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [confirm, setConfirm] = useState(null); // phần in cần mở lại READY
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listReopenReadyCandidates({ search });
      setRows(res.data);
    } catch (e) {
      show(e.message || 'Lỗi tải', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, show]);

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const doReopen = async () => {
    setBusy(true);
    try {
      await reopenReady(confirm.phan_in_id);
      show(`Đã mở lại READY cho phần in ${confirm.ma_phan} — quay lại Chuẩn bị kỹ thuật để xác nhận Khuôn/Film/Mực + QC.`);
      setConfirm(null);
      load();
    } catch (e) {
      show(e.message || 'Mở lại READY thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    cotNgayXacNhan((r) => r.tg_xac_nhan, () => 'QC READY'),
    { key: 'ten_khach_hang', header: 'Khách hàng', className: 'font-medium text-ink', render: (r) => r.ten_khach_hang || '—' },
    { key: 'ma_don_hang', header: 'Đơn hàng', render: (r) => r.ma_don_hang || '—' },
    { key: 'ma_hang', header: 'Mã hàng', render: (r) => r.ma_hang || '—' },
    { key: 'ma_phan', header: 'Code phần', className: 'font-medium text-ink', render: (r) => r.ma_phan || '—' },
    { key: 'mau_vai', header: 'Màu · Kích', render: (r) => [r.mau_vai, r.kich_vai, r.kich_phim].filter(Boolean).join(' · ') || '—' },
    { key: 'lenh_da_co', header: 'Đợt SX đã có', render: (r) => <span className="text-xs text-ink-soft">{r.lenh_da_co || '—'}</span> },
    { key: 'dot_moi', header: 'Đợt vải mới (chưa release)', render: (r) => (
      <div className="flex items-center gap-1.5">
        <Badge tone="warning">{r.so_dot_moi} đợt</Badge>
        <span className="text-xs text-ink-soft">{r.dot_moi || '—'}</span>
      </div>
    ) },
    { key: 'actions', header: '', className: 'text-right', render: (r) =>
      <Button variant="danger" className="px-3 py-1.5" onClick={(e) => { e.stopPropagation(); setConfirm(r); }}>
        Mở lại READY
      </Button> },
  ];

  return (
    <div>
      <Toolbar title="Mở READY"
        subtitle="Phần in đã qua READY + có đợt SX trước, nay có đợt vải MỚI tự vào Release 1 (không qua READY). Ép quay lại READY khi cần làm lại kỹ thuật/QC."
        search={search} onSearch={setSearch} searchPlaceholder="Tìm code phần, mã hàng, màu...">
        <Badge tone="default">{rows.length} phần in</Badge>
      </Toolbar>

      <DataTable columns={columns} rows={rows} loading={loading} rowKey="phan_in_id"
        emptyText="Không có phần in nào đi tắt READY" />

      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        onConfirm={doReopen}
        loading={busy}
        title="Mở lại READY"
        message={confirm
          ? `Mở lại READY cho phần in ${confirm.ma_phan} (${confirm.so_dot_moi} đợt vải mới)? Hệ sẽ HỦY xác nhận READY (Khuôn/Film/Mực/QC) và đánh dấu các đợt mới phải làm lại READY/Test Run. Đợt đã sản xuất trước KHÔNG bị ảnh hưởng.`
          : ''}
        confirmText="Mở lại READY"
        variant="danger"
      />
    </div>
  );
}

// Chip lọc theo TRẠM HIỆN TẠI (dominant stage) — khớp chip màn "Danh sách phần in vải về".
const HUY_STAGES = [
  { code: '', label: 'Tất cả' },
  { code: 'READY', label: 'READY' },
  { code: 'RELEASE_1', label: 'Release 1' },
  { code: 'TEST_RUN', label: 'Test Run' },
  { code: 'RELEASE_2', label: 'Release 2' },
  { code: 'CHO_SAN_XUAT', label: 'Chờ sản xuất' },
  { code: 'SAN_XUAT', label: 'Đang sản xuất' },
  { code: 'CHO_KHO', label: 'Chờ khô' },
  { code: 'KCS', label: 'KCS' },
  { code: 'SUA', label: 'Sửa' },
  { code: 'OQC', label: 'OQC' },
  { code: 'GIAO', label: 'Đang giao' },
  { code: 'DA_GIAO', label: 'Đã giao' },
];
// Nhãn hiển thị stage nội bộ (giai_doan trả về từ backend) → tiếng Việt.
const STAGE_LABEL = {
  READY_KT: 'READY (Kỹ thuật)', READY_QA: 'READY (QA)', RELEASE_1: 'Release 1',
  TESTRUN_CNSP: 'Test Run (CNSP)', TESTRUN_QA: 'Test Run (QA)', RELEASE_2: 'Release 2',
  CHO_SAN_XUAT: 'Chờ sản xuất', SAN_XUAT: 'Đang sản xuất', CHO_KHO: 'Chờ khô',
  KCS: 'KCS', SUA: 'Sửa', OQC: 'OQC', DANG_GIAO: 'Đang giao', DA_GIAO: 'Đã giao',
};

// ─── Tab: Hủy phần in (xóa mềm) — nhập/tìm code phần, chọn nhiều rồi hủy ───────
function PhanInCancelSection({ show }) {
  const [q, setQ] = useState('');
  const [stage, setStage] = useState(''); // lọc theo trạm hiện tại
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState(() => new Map()); // id -> row (giữ qua nhiều lần tìm)
  const [lyDo, setLyDo] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await searchPhanInForCancel(q, stage);
      setResults(res.data);
    } catch (e) {
      show(e.message || 'Lỗi tìm kiếm', 'error');
    } finally {
      setLoading(false);
    }
  }, [q, stage, show]);
  useEffect(() => { const t = setTimeout(load, 300); return () => clearTimeout(t); }, [load]);

  const toggle = (row) => setSelected((m) => {
    const next = new Map(m);
    if (next.has(row.phan_in_id)) next.delete(row.phan_in_id); else next.set(row.phan_in_id, row);
    return next;
  });
  const selArr = [...selected.values()];
  const allChecked = results.length > 0 && results.every((r) => selected.has(r.phan_in_id));
  const toggleAll = () => setSelected((m) => {
    if (allChecked) { const next = new Map(m); results.forEach((r) => next.delete(r.phan_in_id)); return next; }
    const next = new Map(m); results.forEach((r) => next.set(r.phan_in_id, r)); return next;
  });

  const doHuy = async () => {
    setBusy(true);
    try {
      const res = await huyPhanIn(selArr.map((r) => r.phan_in_id), lyDo.trim() || null);
      show(`Đã hủy (xóa mềm) ${res.data.count} phần in`);
      setSelected(new Map()); setLyDo(''); setConfirm(false);
      load();
    } catch (e) {
      show(e.message || 'Hủy thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    { key: 'sel', className: 'w-10', selection: true,
      header: <input type="checkbox" checked={allChecked} onChange={toggleAll} aria-label="Chọn tất cả" />,
      render: (r) => (
        <input type="checkbox" checked={selected.has(r.phan_in_id)}
          onClick={(e) => e.stopPropagation()} onChange={() => toggle(r)} aria-label="Chọn phần in" />
      ) },
    cotNgayXacNhan((r) => r.tg_xac_nhan, (r) => (r.tg_xac_nhan ? 'QC READY' : 'Chưa QC READY')),
    { key: 'ma_phan', header: 'Code phần', className: 'font-medium text-ink', render: (r) => r.ma_phan },
    { key: 'ten_khach_hang', header: 'Khách hàng', render: (r) => r.ten_khach_hang || '—' },
    { key: 'ma_don_hang', header: 'Đơn hàng', render: (r) => r.ma_don_hang || '—' },
    { key: 'ma_hang', header: 'Mã hàng', render: (r) => r.ma_hang || '—' },
    { key: 'mau_vai', header: 'Màu · Kích', render: (r) => [r.mau_vai, r.kich_vai, r.kich_phim].filter(Boolean).join(' · ') || '—' },
    { key: 'giai_doan', header: 'Trạm hiện tại', render: (r) => <Badge tone="info">{STAGE_LABEL[r.giai_doan] || r.giai_doan || '—'}</Badge> },
    { key: 'han_giao_hang', header: 'Hạn giao', render: (r) => <HanGiaoCell value={r.han_giao_hang} /> },
    // Thời điểm đợt vải ĐẦU TIÊN của phần in được ERP đẩy lên MES (min dot_vai_ve.created_date).
    { key: 'tg_len_mes', header: 'Ngày/giờ lên từ ERP', className: 'whitespace-nowrap',
      render: (r) => fmtTime(r.tg_len_mes) },
    { key: 'so_dot_vai', header: 'Đợt vải', className: 'text-right tabular-nums', render: (r) => r.so_dot_vai },
    { key: 'da_san_xuat', header: 'SX', render: (r) => (r.da_san_xuat ? <Badge tone="warning">Đã có SX</Badge> : <Badge tone="default">Chưa</Badge>) },
  ];

  return (
    <div>
      <Toolbar title="Hủy phần in (xóa mềm)"
        subtitle="Tìm theo code phần / mã hàng / màu / khách → chọn nhiều → hủy. Xóa mềm phần in + đợt vải/lệnh/tem liên quan (ẩn khỏi hệ thống, không xóa cứng)."
        search={q} onSearch={setQ} searchPlaceholder="Nhập/tìm code phần, mã hàng, màu, khách...">
        <Badge tone="default">{results.length} kết quả</Badge>
      </Toolbar>

      {/* Lọc theo TRẠM HIỆN TẠI (giai đoạn dominant của phần in) */}
      <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1">
        {HUY_STAGES.map((s) => (
          <button key={s.code || 'all'} onClick={() => setStage(s.code)}
            className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
              stage === s.code ? 'border-primary bg-primary text-white' : 'border-line text-ink-soft hover:bg-surface-muted'
            }`}>
            {s.label}
          </button>
        ))}
      </div>

      {selArr.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-card border border-line bg-surface p-3">
          <span className="text-xs font-semibold text-ink-soft">Đã chọn {selArr.length}:</span>
          {selArr.map((r) => (
            <span key={r.phan_in_id} className="inline-flex items-center gap-1 rounded-full bg-primary-wash px-3 py-1 text-xs font-medium text-primary">
              {r.ma_phan}
              <button onClick={() => toggle(r)} className="ml-0.5 hover:text-danger" aria-label="Bỏ chọn"><Icon name="x" size={12} /></button>
            </span>
          ))}
          <div className="ml-auto flex items-center gap-2">
            <input value={lyDo} onChange={(e) => setLyDo(e.target.value)} placeholder="Lý do (tùy chọn)"
              className="h-9 w-52 rounded-input border border-line px-3 text-sm focus:border-primary focus:outline-none" />
            <Button variant="danger" onClick={() => setConfirm(true)}>Hủy {selArr.length} phần in</Button>
          </div>
        </div>
      )}

      <DataTable columns={columns} rows={results} loading={loading} rowKey="phan_in_id"
        onRowClick={(r) => toggle(r)} emptyText="Không tìm thấy phần in còn hoạt động" />

      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={doHuy}
        loading={busy}
        title="Hủy phần in (xóa mềm)"
        message={`Xóa mềm ${selArr.length} phần in: ${selArr.map((r) => r.ma_phan).join(', ')}? Toàn bộ đợt vải, lệnh sản xuất, tem liên quan sẽ bị ẩn khỏi hệ thống (không xóa cứng — có thể khôi phục ở DB nếu cần).`}
        confirmText="Hủy phần in"
        variant="danger"
      />
    </div>
  );
}

// ─── Tab: Mở phần in (khôi phục xóa mềm) — danh sách phần in đã hủy, mở lại nhiều cái ───
function PhanInReopenSection({ show }) {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(() => new Map());
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listDeletedPhanIn(q);
      setRows(res.data);
    } catch (e) {
      show(e.message || 'Lỗi tải', 'error');
    } finally {
      setLoading(false);
    }
  }, [q, show]);
  useEffect(() => { const t = setTimeout(load, 300); return () => clearTimeout(t); }, [load]);

  const toggle = (row) => setSelected((m) => {
    const next = new Map(m);
    if (next.has(row.phan_in_id)) next.delete(row.phan_in_id); else next.set(row.phan_in_id, row);
    return next;
  });
  const selArr = [...selected.values()];

  const doReopen = async () => {
    setBusy(true);
    try {
      const res = await moPhanIn(selArr.map((r) => r.phan_in_id));
      show(`Đã mở lại ${res.data.count} phần in`);
      setSelected(new Map()); setConfirm(false);
      load();
    } catch (e) {
      show(e.message || 'Mở lại thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    { key: 'sel', className: 'w-10', render: (r) => (
      <input type="checkbox" checked={selected.has(r.phan_in_id)}
        onClick={(e) => e.stopPropagation()} onChange={() => toggle(r)} aria-label="Chọn phần in" />
    ) },
    cotNgayXacNhan((r) => r.tg_huy, buocHuy),
    { key: 'ma_phan', header: 'Code phần', className: 'font-medium text-ink', render: (r) => r.ma_phan },
    { key: 'ten_khach_hang', header: 'Khách hàng', render: (r) => r.ten_khach_hang || '—' },
    { key: 'ma_don_hang', header: 'Đơn hàng', render: (r) => r.ma_don_hang || '—' },
    { key: 'ma_hang', header: 'Mã hàng', render: (r) => r.ma_hang || '—' },
    { key: 'mau_vai', header: 'Màu · Kích', render: (r) => [r.mau_vai, r.kich_vai, r.kich_phim].filter(Boolean).join(' · ') || '—' },
    { key: 'so_dot_vai', header: 'Đợt vải', className: 'text-right tabular-nums', render: (r) => r.so_dot_vai },
    { key: 'co_snapshot', header: 'Khôi phục', render: (r) => (r.co_snapshot
      ? <Badge tone="success">Trọn vẹn</Badge>
      : <Badge tone="warning" title="Phần in xóa trước khi hỗ trợ snapshot — chỉ khôi phục phần in + đợt vải">Một phần</Badge>) },
  ];

  return (
    <div>
      <Toolbar title="Mở phần in (khôi phục đã hủy)"
        subtitle="Danh sách phần in đã hủy (xóa mềm). Chọn để mở lại — khôi phục phần in, đợt vải, lệnh, tem về đúng trạng thái trước khi hủy."
        search={q} onSearch={setQ} searchPlaceholder="Tìm code phần, mã hàng, màu, khách...">
        <Badge tone="default">{rows.length} đã hủy</Badge>
      </Toolbar>

      {selArr.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-card border border-line bg-surface p-3">
          <span className="text-xs font-semibold text-ink-soft">Đã chọn {selArr.length}:</span>
          {selArr.map((r) => (
            <span key={r.phan_in_id} className="inline-flex items-center gap-1 rounded-full bg-primary-wash px-3 py-1 text-xs font-medium text-primary">
              {r.ma_phan}
              <button onClick={() => toggle(r)} className="ml-0.5 hover:text-danger" aria-label="Bỏ chọn"><Icon name="x" size={12} /></button>
            </span>
          ))}
          <div className="ml-auto">
            <Button onClick={() => setConfirm(true)}>Mở lại {selArr.length} phần in</Button>
          </div>
        </div>
      )}

      <DataTable columns={columns} rows={rows} loading={loading} rowKey="phan_in_id"
        onRowClick={(r) => toggle(r)} emptyText="Không có phần in nào đã hủy" />

      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={doReopen}
        loading={busy}
        title="Mở lại phần in"
        message={`Khôi phục ${selArr.length} phần in: ${selArr.map((r) => r.ma_phan).join(', ')}? Phần in + đợt vải + lệnh + tem sẽ trở lại đúng trạng thái trước khi hủy.`}
        confirmText="Mở lại phần in"
      />
    </div>
  );
}

// ─── Tab: Hủy ĐỢT VẢI (xóa mềm ở mức đợt, KHÔNG đụng phần in) ────────────────
// Dùng khi ERP đẩy lên đợt vải sai/thừa (vd đợt BỔ SUNG bị tính SL = 0): bỏ đúng đợt đó, giữ nguyên
// phần in + các đợt còn lại. Hủy cả phần in là quá tay — kéo theo mọi đợt/lệnh/tem của nó.
function DotVaiCancelSection({ show }) {
  const [q, setQ] = useState('');
  const [stage, setStage] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState(() => new Map());
  const [lyDo, setLyDo] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await searchDotVaiForCancel(q, stage);
      setResults(res.data);
    } catch (e) {
      show(e.message || 'Lỗi tìm kiếm', 'error');
    } finally {
      setLoading(false);
    }
  }, [q, stage, show]);
  useEffect(() => { const t = setTimeout(load, 300); return () => clearTimeout(t); }, [load]);

  // Đợt ĐÃ RELEASE không chọn được (phải hủy lệnh trước) — khóa ngay ở FE cho rõ, BE vẫn chặn thật.
  const toggle = (row) => {
    if (row.da_release) return;
    setSelected((m) => {
      const next = new Map(m);
      if (next.has(row.dot_vai_id)) next.delete(row.dot_vai_id); else next.set(row.dot_vai_id, row);
      return next;
    });
  };
  const selArr = [...selected.values()];
  const chonDuoc = results.filter((r) => !r.da_release);
  const allChecked = chonDuoc.length > 0 && chonDuoc.every((r) => selected.has(r.dot_vai_id));
  const toggleAll = () => setSelected((m) => {
    const next = new Map(m);
    if (allChecked) chonDuoc.forEach((r) => next.delete(r.dot_vai_id));
    else chonDuoc.forEach((r) => next.set(r.dot_vai_id, r));
    return next;
  });

  const doHuy = async () => {
    setBusy(true);
    try {
      const res = await huyDotVai(selArr.map((r) => r.dot_vai_id), lyDo.trim() || null);
      const loi = res.data?.loi || [];
      show(`Đã hủy ${res.data.count} đợt vải`
        + (loi.length ? ` · ${loi.length} đợt không hủy được: ${loi[0].ly_do}` : ''),
      loi.length ? 'warning' : 'success');
      setSelected(new Map()); setLyDo(''); setConfirm(false);
      load();
    } catch (e) {
      show(e.message || 'Hủy thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    { key: 'sel', className: 'w-10', selection: true,
      header: <input type="checkbox" checked={allChecked} onChange={toggleAll} aria-label="Chọn tất cả" />,
      render: (r) => (
        <input type="checkbox" checked={selected.has(r.dot_vai_id)} disabled={r.da_release}
          title={r.da_release ? 'Đợt đã release — hủy lệnh sản xuất trước' : ''}
          onClick={(e) => e.stopPropagation()} onChange={() => toggle(r)} aria-label="Chọn đợt vải" />
      ) },
    cotNgayXacNhan((r) => r.tg_xac_nhan, (r) => (r.tg_xac_nhan ? 'QC READY (đợt)' : 'Chưa QC READY')),
    { key: 'ma_dot_vai', header: 'Mã đợt vải', className: 'font-medium text-ink', render: (r) => r.ma_dot_vai },
    { key: 'loai_dot_vai', header: 'Loại đợt', render: (r) => <Badge tone="default">{r.loai_dot_vai || '—'}</Badge> },
    { key: 'so_luong_vai_ve', header: 'SL nhận vải', className: 'text-right tabular-nums',
      render: (r) => (Number(r.so_luong_vai_ve) === 0
        ? <span className="font-semibold text-danger" title="SL = 0 — thường do ERP gửi số không phải lũy kế">0</span>
        : fmtNum(r.so_luong_vai_ve)) },
    { key: 'ma_phan', header: 'Code phần', render: (r) => r.ma_phan },
    { key: 'ten_khach_hang', header: 'Khách hàng', render: (r) => r.ten_khach_hang || '—' },
    { key: 'ma_hang', header: 'Mã hàng', render: (r) => r.ma_hang || '—' },
    { key: 'mau_vai', header: 'Màu · Kích', render: (r) => [r.mau_vai, r.kich_vai, r.kich_phim].filter(Boolean).join(' · ') || '—' },
    { key: 'giai_doan', header: 'Trạm hiện tại', render: (r) => <Badge tone="info">{STAGE_LABEL[r.giai_doan] || r.giai_doan || '—'}</Badge> },
    { key: 'han_giao_hang', header: 'Hạn giao', render: (r) => <HanGiaoCell value={r.han_giao_hang} /> },
    { key: 'tg_len_mes', header: 'Ngày/giờ lên từ ERP', className: 'whitespace-nowrap', render: (r) => fmtTime(r.tg_len_mes) },
    { key: 'so_dot_cua_phan_in', header: 'Số đợt của phần in', className: 'text-right tabular-nums', render: (r) => r.so_dot_cua_phan_in },
    { key: 'da_release', header: 'Release', render: (r) => (r.da_release
      ? <Badge tone="warning">Đã release</Badge> : <Badge tone="default">Chưa</Badge>) },
  ];

  return (
    <div>
      <Toolbar title="Hủy đợt vải (xóa mềm)"
        subtitle="Bỏ ĐÚNG đợt vải sai/thừa do ERP đẩy lên, GIỮ NGUYÊN phần in và các đợt còn lại. Đợt đã release phải hủy lệnh sản xuất trước."
        search={q} onSearch={setQ} searchPlaceholder="Tìm code phần, mã đợt vải, mã hàng, màu, khách...">
        <Badge tone="default">{results.length} kết quả</Badge>
      </Toolbar>

      <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1">
        {HUY_STAGES.map((s) => (
          <button key={s.code || 'all'} onClick={() => setStage(s.code)}
            className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
              stage === s.code ? 'border-primary bg-primary text-white' : 'border-line text-ink-soft hover:bg-surface-muted'
            }`}>
            {s.label}
          </button>
        ))}
      </div>

      {selArr.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-card border border-line bg-surface p-3">
          <span className="text-xs font-semibold text-ink-soft">Đã chọn {selArr.length}:</span>
          {selArr.map((r) => (
            <span key={r.dot_vai_id} className="inline-flex items-center gap-1 rounded-full bg-primary-wash px-3 py-1 text-xs font-medium text-primary">
              {r.ma_phan} · {r.loai_dot_vai || 'đợt'} ({fmtNum(r.so_luong_vai_ve)})
              <button onClick={() => toggle(r)} className="ml-0.5 hover:text-danger" aria-label="Bỏ chọn"><Icon name="x" size={12} /></button>
            </span>
          ))}
          <div className="ml-auto flex items-center gap-2">
            <input value={lyDo} onChange={(e) => setLyDo(e.target.value)} placeholder="Lý do (tùy chọn)"
              className="h-9 w-52 rounded-input border border-line px-3 text-sm focus:border-primary focus:outline-none" />
            <Button variant="danger" onClick={() => setConfirm(true)}>Hủy {selArr.length} đợt vải</Button>
          </div>
        </div>
      )}

      <DataTable columns={columns} rows={results} loading={loading} rowKey="dot_vai_id"
        onRowClick={(r) => toggle(r)} emptyText="Không tìm thấy đợt vải còn hoạt động" />

      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={doHuy}
        loading={busy}
        title="Hủy đợt vải (xóa mềm)"
        message={`Xóa mềm ${selArr.length} đợt vải: ${selArr.map((r) => `${r.ma_phan} (${r.loai_dot_vai || 'đợt'})`).join(', ')}? Phần in và các đợt vải KHÁC giữ nguyên. Mở lại được ở tab "Mở đợt vải".`}
        confirmText="Hủy đợt vải"
        variant="danger"
      />
    </div>
  );
}

// ─── Tab: Mở đợt vải (khôi phục đợt đã hủy mềm) ──────────────────────────────
function DotVaiReopenSection({ show }) {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(() => new Map());
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listDeletedDotVai(q);
      setRows(res.data);
    } catch (e) {
      show(e.message || 'Lỗi tải', 'error');
    } finally {
      setLoading(false);
    }
  }, [q, show]);
  useEffect(() => { const t = setTimeout(load, 300); return () => clearTimeout(t); }, [load]);

  // Phần in đang bị hủy thì đợt vải không mở lại được (sẽ thành dữ liệu mồ côi) — khóa chọn.
  // ⚠⚠ NGOẠI LỆ `pin_huy_theo_dot`: phần in bị xóa mềm CHÍNH DO lần hủy đợt này (đợt cuối cùng của nó
  //   — chốt 04/09/2026) ⇒ mở đợt là backend bật lại phần in luôn, không bắt chạy sang tab "Mở phần in".
  const moDuoc = (r) => !!(r.phan_in_con_hoat_dong || r.pin_huy_theo_dot);
  const toggle = (row) => {
    if (!moDuoc(row)) return;
    setSelected((m) => {
      const next = new Map(m);
      if (next.has(row.dot_vai_id)) next.delete(row.dot_vai_id); else next.set(row.dot_vai_id, row);
      return next;
    });
  };
  const selArr = [...selected.values()];

  const doReopen = async () => {
    setBusy(true);
    try {
      const res = await moDotVai(selArr.map((r) => r.dot_vai_id));
      const loi = res.data?.loi || [];
      show(`Đã mở lại ${res.data.count} đợt vải`
        + (loi.length ? ` · ${loi.length} đợt không mở được: ${loi[0].ly_do}` : ''),
      loi.length ? 'warning' : 'success');
      setSelected(new Map()); setConfirm(false);
      load();
    } catch (e) {
      show(e.message || 'Mở lại thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    { key: 'sel', className: 'w-10', selection: true, render: (r) => (
      <input type="checkbox" checked={selected.has(r.dot_vai_id)} disabled={!moDuoc(r)}
        title={moDuoc(r) ? '' : 'Phần in đang bị hủy — mở phần in trước'}
        onClick={(e) => e.stopPropagation()} onChange={() => toggle(r)} aria-label="Chọn đợt vải" />
    ) },
    cotNgayXacNhan((r) => r.tg_huy, buocHuy),
    { key: 'ma_dot_vai', header: 'Mã đợt vải', className: 'font-medium text-ink', render: (r) => r.ma_dot_vai },
    { key: 'loai_dot_vai', header: 'Loại đợt', render: (r) => <Badge tone="default">{r.loai_dot_vai || '—'}</Badge> },
    { key: 'so_luong_vai_ve', header: 'SL nhận vải', className: 'text-right tabular-nums', render: (r) => fmtNum(r.so_luong_vai_ve) },
    { key: 'ma_phan', header: 'Code phần', render: (r) => r.ma_phan },
    { key: 'ten_khach_hang', header: 'Khách hàng', render: (r) => r.ten_khach_hang || '—' },
    { key: 'ma_hang', header: 'Mã hàng', render: (r) => r.ma_hang || '—' },
    { key: 'mau_vai', header: 'Màu · Kích', render: (r) => [r.mau_vai, r.kich_vai, r.kich_phim].filter(Boolean).join(' · ') || '—' },
    { key: 'phan_in_con_hoat_dong', header: 'Phần in', render: (r) => {
      if (r.phan_in_con_hoat_dong) return <Badge tone="success">Còn hoạt động</Badge>;
      // Hủy THEO đợt vải này (hết vải) — mở đợt ra là phần in sống lại, khác hẳn ca người dùng cố ý
      // hủy phần in ở tab riêng (ca đó vẫn phải "Mở phần in" trước).
      if (r.pin_huy_theo_dot) return <Badge tone="info" title="Phần in bị hủy theo đợt vải này — mở đợt là phần in tự hoạt động lại">Hủy theo đợt</Badge>;
      return <Badge tone="warning" title="Mở phần in trước rồi mới mở được đợt vải">Đang bị hủy</Badge>;
    } },
  ];

  return (
    <div>
      <Toolbar title="Mở đợt vải (khôi phục đã hủy)"
        subtitle="Danh sách đợt vải đã hủy mềm. Mở lại sẽ trả đợt về đúng trạng thái trước khi hủy — không đụng phần in."
        search={q} onSearch={setQ} searchPlaceholder="Tìm code phần, mã đợt vải, mã hàng, màu, khách...">
        <Badge tone="default">{rows.length} đã hủy</Badge>
      </Toolbar>

      {selArr.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-card border border-line bg-surface p-3">
          <span className="text-xs font-semibold text-ink-soft">Đã chọn {selArr.length}:</span>
          {selArr.map((r) => (
            <span key={r.dot_vai_id} className="inline-flex items-center gap-1 rounded-full bg-primary-wash px-3 py-1 text-xs font-medium text-primary">
              {r.ma_phan} · {r.loai_dot_vai || 'đợt'}
              <button onClick={() => toggle(r)} className="ml-0.5 hover:text-danger" aria-label="Bỏ chọn"><Icon name="x" size={12} /></button>
            </span>
          ))}
          <div className="ml-auto">
            <Button onClick={() => setConfirm(true)}>Mở lại {selArr.length} đợt vải</Button>
          </div>
        </div>
      )}

      <DataTable columns={columns} rows={rows} loading={loading} rowKey="dot_vai_id"
        onRowClick={(r) => toggle(r)} emptyText="Không có đợt vải nào đã hủy" />

      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={doReopen}
        loading={busy}
        title="Mở lại đợt vải"
        message={`Khôi phục ${selArr.length} đợt vải: ${selArr.map((r) => `${r.ma_phan} (${r.loai_dot_vai || 'đợt'})`).join(', ')}? Đợt sẽ trở lại đúng trạng thái trước khi hủy.`}
        confirmText="Mở lại đợt vải"
      />
    </div>
  );
}

// ─── Tab: Hủy tem sửa (xóa mềm) — ẩn phần chờ sửa khỏi màn Sửa, GIỮ NGUYÊN mọi số lượng ───
// "Tem sửa" (nhãn 16-) = phần chờ sửa của 1 tem (con_sua), không phải dòng tem riêng.
function TemSuaCancelSection({ show }) {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(() => new Map());
  const [lyDo, setLyDo] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listTemSuaCancelable(q);
      setRows(res.data);
    } catch (e) {
      show(e.message || 'Lỗi tải', 'error');
    } finally {
      setLoading(false);
    }
  }, [q, show]);
  useEffect(() => { const t = setTimeout(load, 300); return () => clearTimeout(t); }, [load]);

  const toggle = (row) => setSelected((m) => {
    const next = new Map(m);
    if (next.has(row.tem_id)) next.delete(row.tem_id); else next.set(row.tem_id, row);
    return next;
  });
  const selArr = [...selected.values()];
  const allChecked = rows.length > 0 && rows.every((r) => selected.has(r.tem_id));
  const toggleAll = () => setSelected((m) => {
    const next = new Map(m);
    if (allChecked) rows.forEach((r) => next.delete(r.tem_id)); else rows.forEach((r) => next.set(r.tem_id, r));
    return next;
  });

  const doHuy = async () => {
    setBusy(true);
    try {
      const res = await huyTemSua(selArr.map((r) => r.tem_id), lyDo.trim());
      show(`Đã hủy (xóa mềm) ${res.data.so_tem} tem sửa`);
      setSelected(new Map()); setLyDo(''); setConfirm(false);
      load();
    } catch (e) {
      show(e.message || 'Hủy thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    { key: 'sel', className: 'w-10', selection: true,
      header: <input type="checkbox" checked={allChecked} onChange={toggleAll} aria-label="Chọn tất cả" />,
      render: (r) => (
        <input type="checkbox" checked={selected.has(r.tem_id)}
          onClick={(e) => e.stopPropagation()} onChange={() => toggle(r)} aria-label="Chọn tem sửa" />
      ) },
    cotNgayXacNhan((r) => r.tg_xac_nhan, () => 'KCS ghi hư'),
    { key: 'ma_tem', header: 'Tem sửa', render: (r) => <Badge tone="warning">{`16-${r.ma_tem}`}</Badge> },
    { key: 'ma_lenh_san_xuat', header: 'Mã lệnh', render: (r) => r.ma_lenh_san_xuat || '—' },
    { key: 'ten_khach_hang', header: 'Khách hàng', className: 'font-medium text-ink', render: (r) => r.ten_khach_hang || '—' },
    { key: 'ma_don_hang', header: 'Đơn hàng', render: (r) => r.ma_don_hang || '—' },
    { key: 'ma_hang', header: 'Mã hàng', render: (r) => r.ma_hang || '—' },
    { key: 'mau_vai', header: 'Màu · Kích', render: (r) => [r.mau_vai, r.kich_vai, r.kich_phim].filter(Boolean).join(' · ') || '—' },
    { key: 'ten_chuyen', header: 'Chuyền', render: (r) => r.ten_chuyen || '—' },
    { key: 'so_luong', header: 'SL in', className: 'text-right tabular-nums', render: (r) => fmtNum(r.so_luong) },
    { key: 'sl_kcs_dat', header: 'KCS đạt', className: 'text-right tabular-nums', render: (r) => fmtNum(r.sl_kcs_dat) },
    { key: 'con_sua', header: 'SL chờ sửa', className: 'text-right tabular-nums font-semibold',
      render: (r) => <span className="text-amber-600">{fmtNum(r.con_sua)}</span> },
    // Kết quả hủy phụ thuộc KCS đạt: có đạt → SL sửa thành HỦY · chưa đạt → SL sửa quay lại chờ kiểm.
    { key: 'ket_qua', header: 'Hủy thì SL sửa đi đâu?', render: (r) => (Number(r.sl_kcs_dat) > 0
      ? <Badge tone="danger">{`→ Hủy (${fmtNum(r.con_sua)})`}</Badge>
      : <Badge tone="info">{`→ Về KCS chờ kiểm lại (${fmtNum(r.con_sua)})`}</Badge>) },
  ];

  return (
    <div>
      <Toolbar title="Hủy tem sửa"
        subtitle="Tem sửa = nhãn 16- (phần chờ sửa của tem). Hủy = xóa SL sửa: KCS đã có SL đạt → SL sửa chuyển thành HỦY; chưa có SL đạt → SL sửa quay lại KCS chờ kiểm lại. Mở lại được ở tab bên cạnh."
        search={q} onSearch={setQ} searchPlaceholder="Tìm mã tem, mã lệnh, code phần, màu...">
        <Badge tone="default">{rows.length} tem sửa</Badge>
      </Toolbar>

      {selArr.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-card border border-line bg-surface p-3">
          <span className="text-xs font-semibold text-ink-soft">Đã chọn {selArr.length}:</span>
          {selArr.map((r) => (
            <span key={r.tem_id} className="inline-flex items-center gap-1 rounded-full bg-primary-wash px-3 py-1 text-xs font-medium text-primary">
              {`16-${r.ma_tem}`}
              <button onClick={() => toggle(r)} className="ml-0.5 hover:text-danger" aria-label="Bỏ chọn"><Icon name="x" size={12} /></button>
            </span>
          ))}
          <div className="ml-auto flex items-center gap-2">
            <input value={lyDo} onChange={(e) => setLyDo(e.target.value)} placeholder="Lý do (bắt buộc)"
              className="h-9 w-52 rounded-input border border-line px-3 text-sm focus:border-primary focus:outline-none" />
            <Button variant="danger" onClick={() => setConfirm(true)} disabled={!lyDo.trim()}>Hủy {selArr.length} tem sửa</Button>
          </div>
        </div>
      )}

      <DataTable columns={columns} rows={rows} loading={loading} rowKey="tem_id"
        onRowClick={(r) => toggle(r)} emptyText="Không có tem sửa nào đang chờ sửa" />

      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={doHuy}
        loading={busy}
        title="Hủy tem sửa"
        message={`Xóa SL sửa của ${selArr.length} tem: ${selArr.map((r) => `16-${r.ma_tem}`).join(', ')}?\n`
          + `· ${selArr.filter((r) => Number(r.sl_kcs_dat) > 0).length} tem đã có KCS đạt → SL sửa chuyển thành HỦY.\n`
          + `· ${selArr.filter((r) => !(Number(r.sl_kcs_dat) > 0)).length} tem chưa có KCS đạt → SL sửa quay lại KCS chờ kiểm lại.\n`
          + 'Mở lại được ở tab "Mở lại tem sửa".'}
        confirmText="Hủy tem sửa"
        variant="danger"
      />
    </div>
  );
}

// ─── Tab: Mở lại tem sửa (khôi phục xóa mềm) ───
function TemSuaReopenSection({ show }) {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(() => new Map());
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listTemSuaDeleted(q);
      setRows(res.data);
    } catch (e) {
      show(e.message || 'Lỗi tải', 'error');
    } finally {
      setLoading(false);
    }
  }, [q, show]);
  useEffect(() => { const t = setTimeout(load, 300); return () => clearTimeout(t); }, [load]);

  const toggle = (row) => setSelected((m) => {
    const next = new Map(m);
    if (next.has(row.tem_id)) next.delete(row.tem_id); else next.set(row.tem_id, row);
    return next;
  });
  const selArr = [...selected.values()];

  const doReopen = async () => {
    setBusy(true);
    try {
      const res = await moTemSua(selArr.map((r) => r.tem_id));
      show(`Đã mở lại ${res.data.so_tem} tem sửa`);
      setSelected(new Map()); setConfirm(false);
      load();
    } catch (e) {
      show(e.message || 'Mở lại thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    { key: 'sel', className: 'w-10', render: (r) => (
      <input type="checkbox" checked={selected.has(r.tem_id)}
        onClick={(e) => e.stopPropagation()} onChange={() => toggle(r)} aria-label="Chọn tem sửa" />
    ) },
    cotNgayXacNhan((r) => r.tg_huy, buocHuy),
    { key: 'ma_tem', header: 'Tem sửa', render: (r) => <Badge tone="warning">{`16-${r.ma_tem}`}</Badge> },
    { key: 'ten_khach_hang', header: 'Khách hàng', className: 'font-medium text-ink', render: (r) => r.ten_khach_hang || '—' },
    { key: 'ma_hang', header: 'Mã hàng', render: (r) => r.ma_hang || '—' },
    { key: 'mau_vai', header: 'Màu · Kích', render: (r) => [r.mau_vai, r.kich_vai, r.kich_phim].filter(Boolean).join(' · ') || '—' },
    { key: 'sl_huy', header: 'SL sửa đã xóa', className: 'text-right tabular-nums font-semibold',
      render: (r) => <span className="text-amber-600">{fmtNum(r.sl_huy)}</span> },
    { key: 'da_cong_huy', header: 'Lúc hủy SL đi đâu', render: (r) => (r.da_cong_huy
      ? <Badge tone="danger">Cộng vào Hủy</Badge>
      : <Badge tone="info">Về KCS chờ kiểm</Badge>) },
    { key: 'tu_dong', header: 'Nguồn hủy', render: (r) => (r.tu_dong
      ? <Badge tone="info" title="OQC trả tem về KCS → tự động hủy tem sửa">Tự động (OQC trả về)</Badge>
      : <Badge tone="default">Thủ công</Badge>) },
  ];

  return (
    <div>
      <Toolbar title="Mở lại tem sửa (khôi phục đã hủy)"
        subtitle="Tem sửa đã hủy. Mở lại = đảo đúng sổ cái của lần hủy (trả SL về chờ sửa) → tem hiện lại ở màn Sửa."
        search={q} onSearch={setQ} searchPlaceholder="Tìm mã tem, mã lệnh, code phần, màu...">
        <Badge tone="default">{rows.length} đã hủy</Badge>
      </Toolbar>

      {selArr.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-card border border-line bg-surface p-3">
          <span className="text-xs font-semibold text-ink-soft">Đã chọn {selArr.length}:</span>
          {selArr.map((r) => (
            <span key={r.tem_id} className="inline-flex items-center gap-1 rounded-full bg-primary-wash px-3 py-1 text-xs font-medium text-primary">
              {`16-${r.ma_tem}`}
              <button onClick={() => toggle(r)} className="ml-0.5 hover:text-danger" aria-label="Bỏ chọn"><Icon name="x" size={12} /></button>
            </span>
          ))}
          <div className="ml-auto">
            <Button onClick={() => setConfirm(true)}>Mở lại {selArr.length} tem sửa</Button>
          </div>
        </div>
      )}

      <DataTable columns={columns} rows={rows} loading={loading} rowKey="tem_id"
        onRowClick={(r) => toggle(r)} emptyText="Không có tem sửa nào đã hủy" />

      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={doReopen}
        loading={busy}
        title="Mở lại tem sửa"
        message={`Khôi phục ${selArr.length} tem sửa: ${selArr.map((r) => `16-${r.ma_tem}`).join(', ')}? SL sẽ trả về "chờ sửa" đúng như trước khi hủy và tem hiện lại ở màn Sửa.`}
        confirmText="Mở lại tem sửa"
      />
    </div>
  );
}

// ─── Tab: Hủy phiếu giao ─────────────────────────────────────────────────────
// Đảo sổ cái đã giao ⇒ tem quay lại *Giao hàng › Danh sách tem giao* (vẫn giữ cờ đã tích, bán hàng
// KHÔNG phải tích lại). Phiếu chuyển `HUY` nhưng GIỮ dòng tem làm dấu vết.
// ⚠ Hủy được cả phiếu ĐÃ GIAO lẫn phiếu mới lập chưa xác nhận — phiếu chưa xác nhận thì sổ cái chưa
//   cộng nên backend KHÔNG trừ (trừ là làm âm số của tem).
function PhieuGiaoCancelSection({ show }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [target, setTargetRow] = useState(null);
  const [lyDo, setLyDo] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listPhieuGiaoCancelable({ search });
      setRows(res.data);
    } catch (e) {
      show(e.message || 'Lỗi tải', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, show]);

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const doCancel = async () => {
    if (!lyDo.trim()) { show('Nhập lý do hủy phiếu giao', 'error'); return; }
    setBusy(true);
    try {
      const res = await huyPhieuGiao(target.id, lyDo.trim());
      const d = res.data || {};
      show(`Đã hủy phiếu ${d.ma_phieu_giao || target.ma_phieu_giao} — ${fmtNum(target.so_tem)} tem quay lại Danh sách tem giao`);
      setTargetRow(null); setLyDo('');
      load();
    } catch (e) {
      show(e.message || 'Hủy phiếu giao thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  // In phiếu = xác nhận giao (cùng 1 lần bấm) ⇒ mốc xác nhận = lúc lập phiếu; phiếu `TAO` cũ thì chưa xác nhận.
  const columns = [
    cotNgayXacNhan((r) => r.created_date,
      (r) => (r.trang_thai === 'DA_GIAO' ? `Xác nhận giao · ${r.nguoi_tao || '—'}` : `Lập phiếu (chưa xác nhận) · ${r.nguoi_tao || '—'}`)),
    { key: 'ma_phieu_giao', header: 'Mã phiếu', render: (r) => <Badge tone="info">{r.ma_phieu_giao}</Badge> },
    { key: 'trang_thai', header: 'Trạng thái', render: (r) => (r.trang_thai === 'DA_GIAO'
      ? <Badge tone="success">Đã giao</Badge> : <Badge tone="warning">Chờ giao</Badge>) },
    { key: 'ten_khach_hang', header: 'Khách hàng', className: 'font-medium text-ink', render: (r) => r.ten_khach_hang || '—' },
    { key: 'ma_don_hang', header: 'Đơn hàng', render: (r) => r.ma_don_hang || '—' },
    { key: 'so_tem', header: 'Số tem', className: 'text-right tabular-nums', render: (r) => fmtNum(r.so_tem) },
    { key: 'tong_sl', header: 'Tổng SL giao', className: 'text-right tabular-nums', render: (r) => fmtNum(r.tong_sl) },
    { key: 'actions', header: '', className: 'text-right whitespace-nowrap', render: (r) =>
      <Button variant="danger" className="px-2.5 py-1 text-xs"
        onClick={() => { setTargetRow(r); setLyDo(''); }}>Hủy phiếu giao</Button> },
  ];

  return (
    <div>
      <Toolbar title="Hủy phiếu giao"
        subtitle="Lập/in nhầm phiếu — hủy để trả tem về Giao hàng › Danh sách tem giao"
        search={search} onSearch={setSearch}
        searchPlaceholder="Tìm mã phiếu, khách, đơn, mã tem, code phần...">
        <Badge tone="info">{rows.length} phiếu hủy được</Badge>
      </Toolbar>

      <div className="mb-3 rounded-control border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-700">
        Hủy phiếu = <b>đảo sổ cái đã giao</b>: số lượng của từng tem trong phiếu được trả lại phần
        <b> chờ giao</b>, tem hiện lại ở <b>Giao hàng › Danh sách tem giao</b> (vẫn giữ cờ đã tích nên
        bán hàng không phải tích lại). Phiếu vẫn còn trong hệ thống với trạng thái <b>Đã hủy</b>.
        ⚠ Chưa có API báo hủy phiếu sang ERP — phiếu đã đẩy sang ERP thì báo bên đó bằng tay.
      </div>

      <DataTable columns={columns} rows={rows} loading={loading} rowKey="id"
        emptyText="Không có phiếu giao nào hủy được" />

      <Modal
        open={!!target}
        onClose={() => setTargetRow(null)}
        title={`Hủy phiếu giao ${target?.ma_phieu_giao || ''}`}
        footer={
          <>
            <Button chiXemOk variant="ghost" onClick={() => setTargetRow(null)}>Đóng</Button>
            <Button variant="danger" onClick={doCancel} loading={busy}>Xác nhận hủy phiếu</Button>
          </>
        }
      >
        <div className="mb-3 rounded-control border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
          Phiếu <b>{target?.ma_phieu_giao}</b> ({fmtNum(target?.so_tem)} tem · tổng
          <b> {fmtNum(target?.tong_sl)}</b>) sẽ chuyển sang <b>Đã hủy</b>.
          {target?.trang_thai === 'DA_GIAO'
            ? ' Sổ cái đã giao được TRỪ LẠI và tem quay về danh sách tem giao.'
            : ' Phiếu chưa xác nhận giao nên sổ cái chưa cộng — chỉ gỡ phiếu, số lượng không đổi.'}
        </div>
        <Field label="Lý do (bắt buộc)">
          <Textarea rows={2} value={lyDo} onChange={(e) => setLyDo(e.target.value)}
            placeholder="Vd: lập nhầm phiếu, khách đổi chuyến, in sai số lượng..." />
        </Field>
      </Modal>
    </div>
  );
}

// ─── Tab: Hủy tích tem giao ──────────────────────────────────────────────────
// Bỏ cờ `tem.da_tich_giao` (mig 092) ⇒ tem RỜI *Giao hàng › Danh sách tem giao*, quay về hàng đợi
// *Hệ thống › Chờ GN tích*. Dùng khi bán hàng tích nhầm chuyến.
//
// ⚠ CỐ Ý KHÔNG viết endpoint mới: dùng lại ĐÚNG 2 API mà trang *Chờ GN tích* đang dùng
//   (`/giao-hang/tich/cho?daTich=1` + `/giao-hang/tich/bo`) — 2 nơi cùng một luật, không thể lệch.
//   Tab này chỉ là lối vào thứ hai, gom về chỗ người dùng quen tìm mọi thao tác HỦY.
// ⚠⚠ Tem ĐÃ vào phiếu giao thì KHÔNG bỏ tích được (backend trả `vuong_phieu`) — phải nói RÕ vướng
//   phiếu nào, im lặng bỏ qua thì người dùng bấm mãi không hiểu vì sao không có gì xảy ra.
function TichGiaoCancelSection({ show }) {
  const [rows, setRows] = useState([]);
  const [coCot, setCoCot] = useState(true);     // đã chạy mig 092 chưa
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [sel, setSel] = useState(() => new Set());
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listTemChoTich({ search: search || undefined, daTich: 1 });
      setRows(res.data.items || []);
      setCoCot(res.data.co_cot !== false);
      setSel(new Set());
    } catch (e) {
      show(e.message || 'Lỗi tải', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, show]);

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const toggle = (r) => setSel((s) => {
    const n = new Set(s);
    if (n.has(r.tem_id)) n.delete(r.tem_id); else n.add(r.tem_id);
    return n;
  });
  const allChecked = rows.length > 0 && rows.every((r) => sel.has(r.tem_id));
  const toggleAll = () => setSel(() => (allChecked ? new Set() : new Set(rows.map((r) => r.tem_id))));

  const doBoTich = async () => {
    const ids = [...sel];
    if (!ids.length) return;
    setBusy(true);
    try {
      const res = await boTichTemGiao(ids);
      const d = res.data || {};
      if (d.vuong_phieu && d.vuong_phieu.length) {
        show(`Bỏ tích ${d.da_bo} tem. ${d.vuong_phieu.length} tem đã nằm trong phiếu giao (${
          d.vuong_phieu.slice(0, 3).map((x) => x.phieu).join(', ')}) — hủy phiếu đó trước ở tab "Hủy phiếu giao"`, 'error');
      } else {
        show(`Đã bỏ tích ${d.da_bo} tem — quay lại hàng đợi Chờ GN tích`);
      }
      load();
    } catch (e) {
      show(e.message || 'Bỏ tích thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    { key: 'sel', header: (
      <input type="checkbox" checked={allChecked} onChange={toggleAll} disabled={!rows.length}
        className="h-4 w-4 rounded border-line text-primary focus:ring-primary" />
    ), className: 'w-10', selection: true, render: (r) => (
      <input type="checkbox" checked={sel.has(r.tem_id)} onChange={() => toggle(r)}
        className="h-4 w-4 rounded border-line text-primary focus:ring-primary" />
    ) },
    cotNgayXacNhan((r) => r.tg_tich_giao, (r) => `Tích tem · ${r.nguoi_tich_giao || '—'}`),
    { key: 'ma_tem', header: 'Mã tem', render: (r) => (
      <Badge tone={r.la_tem_sua ? 'warning' : 'info'}>{r.ma_tem}</Badge>
    ) },
    { key: 'nguon', header: 'Loại', render: (r) => (r.la_tem_sua ? 'Hàng sửa (tem 17)' : `KCS đạt (tem ${/^17/.test(r.ma_tem || '') ? 17 : 15})`) },
    { key: 'ten_khach_hang', header: 'Khách hàng', className: 'font-medium text-ink', render: (r) => r.khach_list || '—' },
    { key: 'ma_don_hang', header: 'Đơn hàng', render: (r) => r.don_list || '—' },
    { key: 'ma_hang', header: 'Mã hàng', render: (r) => r.ma_hang || '—' },
    { key: 'ma_phan', header: 'Code phần', render: (r) => r.phan_list || '—' },
    { key: 'mau_vai', header: 'Màu · Kích', render: (r) => [r.mau_vai, r.kich_vai, r.kich_phim].filter(Boolean).join(' · ') || '—' },
    { key: 'con_giao', header: 'Chờ giao', className: 'text-right tabular-nums font-medium text-primary', render: (r) => fmtNum(r.con_giao) },
  ];

  return (
    <div>
      <Toolbar title="Hủy tích tem giao"
        subtitle="Bán hàng tích nhầm chuyến — bỏ tích để tem rời màn Giao hàng, quay về hàng đợi Chờ GN tích"
        search={search} onSearch={setSearch}
        searchPlaceholder="Tìm mã tem, khách, đơn, mã hàng, code phần...">
        <Badge tone="info">{rows.length} tem đã tích</Badge>
      </Toolbar>

      {!coCot && (
        <div className="mb-3 rounded-control border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
          <b>Chưa chạy migration 092.</b> Chức năng tích tem chưa dùng được — chạy
          <code className="mx-1 rounded bg-amber-100 px-1">database/migrations/092_tich_giao_hang.sql</code>
          bằng user <code>postgres</code> rồi tải lại trang.
        </div>
      )}

      <div className="mb-3 rounded-control border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-700">
        Bỏ tích <b>không đụng sổ cái số lượng</b> — chỉ gỡ cờ "đã tích" nên tem thôi hiện ở
        <b> Giao hàng › Danh sách tem giao</b> và quay lại <b>Hệ thống › Chờ GN tích</b>.
        ⚠ Tem đã nằm trong phiếu giao thì phải <b>hủy phiếu đó trước</b> (tab bên cạnh).
      </div>

      <DataTable columns={columns} rows={rows} loading={loading} rowKey="tem_id"
        emptyText="Chưa tích tem nào" />

      {sel.size > 0 && (
        <div className="sticky bottom-4 mt-4 flex items-center justify-between rounded-card border border-line bg-surface px-5 py-3 shadow-card-hover">
          <span className="text-sm text-ink">Đã chọn <b>{sel.size}</b> tem</span>
          <div className="flex gap-2">
            <Button chiXemOk variant="ghost" onClick={() => setSel(new Set())}>Bỏ chọn</Button>
            <Button variant="danger" icon="x" onClick={doBoTich} loading={busy}>Bỏ tích ({sel.size})</Button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Tab: Hủy kế hoạch tạm (19/10/2026) ─────────────────────────────────────
// Phần in đã lập kế hoạch Release 1 nhưng CHƯA Ready (QC READY chưa xác nhận) ⇒ nằm ở Kế hoạch tạm. Hủy = bỏ bản
// kế hoạch (chuyền/ngày/giờ/thợ in) — đợt vải quay về Release 1 để lập lại; chưa có lệnh nên không báo ERP.
// Lý do BẮT BUỘC (ghi audit `HUY_KE_HOACH_TAM`). Mặc định chỉ hiện dòng "Chờ Ready" (đúng ca người dùng mô tả).
const KHT_LOC = [
  { v: 'CHO', label: 'Chờ Ready', khop: (r) => !r.qc_done },
  { v: 'READY', label: 'Đã Ready', khop: (r) => !!r.qc_done },
  { v: 'ALL', label: 'Tất cả', khop: () => true },
];
const gioKh = (t) => {
  if (!t) return '';
  const d = new Date(t);
  return Number.isNaN(d.getTime()) ? '' : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

function KeHoachTamCancelSection({ show }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [loc, setLoc] = useState('CHO');
  const [sel, setSel] = useState(() => new Set());
  const [open, setOpen] = useState(false);
  const [lyDo, setLyDo] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { items } = await taiHetTrang((p) => listKeHoachTamHuy({ search, ...p }), { limit: LIMIT_TAI_LON });
      setRows(items);
      setSel(new Set());
    } catch (e) {
      show(e.message || 'Lỗi tải', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, show]);

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const dem = KHT_LOC.reduce((a, c) => ({ ...a, [c.v]: rows.filter(c.khop).length }), {});
  const view = rows.filter((KHT_LOC.find((c) => c.v === loc) || KHT_LOC[2]).khop);
  const toggle = (r) => setSel((s) => {
    const n = new Set(s);
    if (n.has(r.id)) n.delete(r.id); else n.add(r.id);
    return n;
  });
  const allChecked = view.length > 0 && view.every((r) => sel.has(r.id));
  const toggleAll = () => setSel(() => (allChecked ? new Set() : new Set(view.map((r) => r.id))));
  const dangChon = rows.filter((r) => sel.has(r.id));

  // Hủy TUẦN TỰ từng dòng; dòng lỗi không chặn dòng sau — giữ lý do lỗi đầu tiên để báo.
  const doHuy = async () => {
    const ly = lyDo.trim();
    if (!ly || !dangChon.length) return;
    setBusy(true);
    let ok = 0; let loi = 0; let loiDau = '';
    for (const r of dangChon) {
      try { await huyKeHoachTam(r.id, ly); ok += 1; } catch (e) { loi += 1; if (!loiDau) loiDau = e.message || ''; }
    }
    setBusy(false);
    setOpen(false); setLyDo('');
    show(loi
      ? `Đã hủy ${ok} kế hoạch tạm, ${loi} lỗi${loiDau ? ` — ${loiDau}` : ''}`
      : `Đã hủy ${ok} kế hoạch tạm — đợt vải về lại Release 1`, loi ? 'error' : 'success');
    load();
  };

  const columns = [
    { key: 'sel', header: (
      <input type="checkbox" checked={allChecked} onChange={toggleAll} disabled={!view.length}
        className="h-4 w-4 rounded border-line text-primary focus:ring-primary" />
    ), className: 'w-10', selection: true, render: (r) => (
      <input type="checkbox" checked={sel.has(r.id)} onChange={() => toggle(r)}
        className="h-4 w-4 rounded border-line text-primary focus:ring-primary" />
    ) },
    cotNgayXacNhan((r) => r.tg_lap, (r) => `Lập kế hoạch tạm · ${r.nguoi_lap || '—'}`),
    { key: 'qc_done', header: 'Tình trạng', render: (r) => (
      r.qc_done ? <Badge tone="success">Đã Ready</Badge> : <Badge tone="warning">Chờ Ready</Badge>
    ) },
    { key: 'ma_phan', header: 'Code phần', className: 'font-medium text-ink', render: (r) => r.ma_phan || '—' },
    { key: 'ten_khach_hang', header: 'Khách hàng', render: (r) => r.ten_khach_hang || '—' },
    { key: 'ma_don_hang', header: 'Đơn hàng', render: (r) => r.ma_don_hang || '—' },
    { key: 'ma_hang', header: 'Mã hàng', render: (r) => r.ma_hang || '—' },
    { key: 'mau_vai', header: 'Màu · Kích', render: (r) => [r.mau_vai, r.kich_vai, r.kich_phim].filter(Boolean).join(' · ') || '—' },
    // Mig 128: dòng kế hoạch tạm PHẦN ÉP của phần in 2 công đoạn ghi rõ "· Ép ủi".
    { key: 'ma_dot_vai', header: 'Đợt vải', render: (r) => (
      <span>{r.ma_dot_vai || '—'}{r.giai_doan === 'EP_UI' && <span className="ml-1 font-semibold text-orange-700">· Ép ủi</span>}</span>
    ) },
    { key: 'so_luong', header: 'SL', className: 'text-right tabular-nums', render: (r) => fmtNum(r.so_luong) },
    { key: 'ten_chuyen', header: 'Chuyền (dự kiến)', render: (r) => r.ten_chuyen || '—' },
    { key: 'ngay_ke_hoach', header: 'Ngày KH', className: 'whitespace-nowrap', render: (r) => (r.ngay_ke_hoach ? new Date(r.ngay_ke_hoach).toLocaleDateString('vi-VN') : '—') },
    { key: 'gio', header: 'Giờ BĐ–KT', className: 'whitespace-nowrap', render: (r) => (r.tg_bd_kh || r.tg_kt_kh ? `${gioKh(r.tg_bd_kh) || '—'}–${gioKh(r.tg_kt_kh) || '—'}` : '—') },
    { key: 'tho_in_kh', header: 'Thợ in', render: (r) => r.tho_in_kh || '—' },
    { key: 'han_giao_hang', header: 'Hạn giao', render: (r) => <HanGiaoCell value={r.han_giao_hang} /> },
  ];

  return (
    <div>
      <Toolbar title="Hủy kế hoạch tạm"
        search={search} onSearch={setSearch} searchPlaceholder="Tìm code phần, mã hàng, màu, khách, đợt vải...">
        <div className="inline-flex rounded-control border border-line bg-surface p-0.5">
          {KHT_LOC.map((c) => (
            <button key={c.v} type="button" onClick={() => { setLoc(c.v); setSel(new Set()); }}
              className={`rounded-control px-3 py-1 text-sm font-medium transition ${
                loc === c.v ? 'bg-primary-wash text-primary' : 'text-ink-soft hover:text-ink'}`}>
              {c.label} ({fmtNum(dem[c.v] || 0)})
            </button>
          ))}
        </div>
      </Toolbar>

      <div className="mb-3 rounded-control border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-700">
        Hủy = bỏ bản kế hoạch tạm (chuyền / ngày / giờ / thợ in đã lập). Đợt vải quay về <b>Kế hoạch › Release 1</b> để
        lập lại; xác nhận READY của phần in <b>không bị đụng</b>. Chưa có lệnh sản xuất nên không gửi gì sang ERP.
      </div>

      <DataTable columns={columns} rows={view} loading={loading} rowKey="id"
        emptyText="Không có kế hoạch tạm nào" />

      {sel.size > 0 && (
        <div className="sticky bottom-4 mt-4 flex items-center justify-between rounded-card border border-line bg-surface px-5 py-3 shadow-card-hover">
          <span className="text-sm text-ink">Đã chọn <b>{sel.size}</b> kế hoạch tạm</span>
          <div className="flex gap-2">
            <Button chiXemOk variant="ghost" onClick={() => setSel(new Set())}>Bỏ chọn</Button>
            <Button variant="danger" icon="x" onClick={() => { setLyDo(''); setOpen(true); }}>Hủy kế hoạch tạm ({sel.size})</Button>
          </div>
        </div>
      )}

      <Modal open={open} onClose={() => !busy && setOpen(false)} size="sm"
        title={`Hủy kế hoạch tạm — ${dangChon.length} dòng`}
        footer={(
          <>
            <Button chiXemOk variant="ghost" onClick={() => setOpen(false)} disabled={busy}>Đóng</Button>
            <Button variant="danger" onClick={doHuy} loading={busy} disabled={!lyDo.trim()}>Hủy kế hoạch tạm</Button>
          </>
        )}>
        <ul className="mb-3 max-h-40 list-disc overflow-auto pl-5 text-xs text-ink-soft">
          {dangChon.map((r) => (
            <li key={r.id}>{r.ma_phan}{r.ma_dot_vai ? ` · ${r.ma_dot_vai}` : ''}{r.ten_chuyen ? ` · ${r.ten_chuyen}` : ''}</li>
          ))}
        </ul>
        <Field label="Lý do hủy" required>
          <Textarea rows={3} value={lyDo} onChange={(e) => setLyDo(e.target.value)}
            placeholder="Vì sao hủy kế hoạch tạm (vd: đổi kế hoạch, phần in chưa làm kịp...)" />
        </Field>
      </Modal>
    </div>
  );
}

// Nhóm tab theo CÔNG ĐOẠN (28/10/2026) — chỉ để hiển thị gọn; khóa tab + quyền vẫn ở danh sách `tabs` bên dưới.
// ─── Tab: HỦY / MỞ LẠI NHẬN SỬA (26/11/2026) — bảng dùng chung `LuotNhanSuaBang` (trang Sửa / Chờ nhận sửa cũng dùng) ───
function NhanSuaHuyMoSection({ show, cheDo }) {
  const mo = cheDo === 'mo';
  return (
    <div>
      <Toolbar title={mo ? 'Mở lại nhận sửa' : 'Hủy nhận sửa'}
        subtitle={mo
          ? 'Lượt nhận sửa đã hủy — mở lại để số đó lên lại màn Sửa (chỉ khi tem còn chờ nhận đủ số của lượt)'
          : 'Lượt nhận sửa đang hiệu lực — hủy để số đó rời màn Sửa, về Chờ nhận sửa (chỉ khi phần đó chưa sửa)'} />
      <div className="mb-3 rounded-control border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-700">
        {mo ? 'Ngày lọc = ngày HỦY.' : 'Ngày lọc = ngày NHẬN.'} Ô tìm tìm mọi ngày. Lý do bắt buộc, ghi vết người · giờ;
        {mo ? ' lượt từng gửi ERP (JH0) được gửi lại cùng IDMES.' : ' lượt đã gửi ERP (JH0) được báo ERP hủy.'}
      </div>
      <LuotNhanSuaBang show={show} cheDo={cheDo} />
    </div>
  );
}

// ─── Tab: DỌN TEM ĐẾN GIAO — KHÔNG GỬI ERP (03/12/2026, chỉ admin) ───────────────────────────────────────────────
// Đẩy cả họ tem (tem gốc + tem 17) từ trạm hiện tại tới ĐÃ GIAO: KCS đạt → phiếu phân loại → sửa đạt → OQC đạt → tích
// → phiếu `HT-GH-…` DA_GIAO; mọi lượt mang dấu `[HỆ THỐNG · don_den_giao_…]` (báo cáo / finish nhận như script dọn).
// BE `quality/donDenGiao.js`. Xem trước chia lô ≤ 40 mã / request, dọn gửi TỪNG họ tem (mạng xưởng rớt gói lớn).
const tachMaDon = (s) => [...new Set(String(s || '').split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean))];
const LO_XEM = 40;
const TOI_DA_MA = 200;

const nhanSeLam = (s) => {
  if (!s) return '—';
  const ds = [
    s.kcs_dat > 0 && `KCS đạt ${fmtNum(s.kcs_dat)}`,
    s.phieu_phan_loai > 0 && `${fmtNum(s.phieu_phan_loai)} phiếu phân loại`,
    s.sua_dat > 0 && `Sửa đạt ${fmtNum(s.sua_dat)}`,
    s.oqc_dat > 0 && `OQC ${fmtNum(s.oqc_dat)}`,
    s.giao > 0 && `Giao ${fmtNum(s.giao)}`,
  ].filter(Boolean);
  return ds.length ? ds.join(' · ') : '—';
};

function DonDenGiaoSection({ show }) {
  const [nhap, setNhap] = useState('');
  const [rows, setRows] = useState([]);
  const [dangXem, setDangXem] = useState(false);
  const [sel, setSel] = useState(() => new Set());
  const [ketQua, setKetQua] = useState({});        // tem_goc_id → { ok, text }
  const [lyDo, setLyDo] = useState('');
  const [hoi, setHoi] = useState(false);
  const [chay, setChay] = useState(null);          // { xong, tong } khi đang dọn

  const xem = async () => {
    const ds = tachMaDon(nhap);
    if (!ds.length) { show('Nhập / quét ít nhất 1 mã tem', 'error'); return; }
    if (ds.length > TOI_DA_MA) { show(`Tối đa ${TOI_DA_MA} mã mỗi lượt (đang có ${ds.length})`, 'error'); return; }
    setDangXem(true);
    try {
      const gop = [];
      const daCo = new Set();
      for (let i = 0; i < ds.length; i += LO_XEM) {
        // eslint-disable-next-line no-await-in-loop
        const res = await xemDonDenGiao(ds.slice(i, i + LO_XEM).join(' '));
        (res.data || []).forEach((r) => {
          if (r.tem_goc_id && daCo.has(r.tem_goc_id)) return;
          if (r.tem_goc_id) daCo.add(r.tem_goc_id);
          gop.push({ ...r, _key: r.tem_goc_id || `x-${r.ma_nhap}` });
        });
      }
      setRows(gop);
      setKetQua({});
      setSel(new Set(gop.filter((r) => r.tem_goc_id && !r.chan).map((r) => r.tem_goc_id)));
    } catch (e) {
      show(e.message || 'Xem trước thất bại', 'error');
    } finally {
      setDangXem(false);
    }
  };

  const chonDuoc = rows.filter((r) => r.tem_goc_id && !r.chan && !ketQua[r.tem_goc_id]?.ok);
  const allChecked = chonDuoc.length > 0 && chonDuoc.every((r) => sel.has(r.tem_goc_id));
  const toggleAll = () => setSel(allChecked ? new Set() : new Set(chonDuoc.map((r) => r.tem_goc_id)));
  const toggle = (id) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const batDau = () => {
    if (!sel.size) return;
    if (!lyDo.trim()) { show('Nhập lý do dọn tem', 'error'); return; }
    setHoi(true);
  };

  const don = async () => {
    setHoi(false);
    const ds = rows.filter((r) => sel.has(r.tem_goc_id));
    let ok = 0;
    let loi = 0;
    setChay({ xong: 0, tong: ds.length });
    for (let i = 0; i < ds.length; i += 1) {
      const r = ds[i];
      try {
        // eslint-disable-next-line no-await-in-loop
        const res = await donDenGiao(r.tem_goc_id, lyDo.trim());
        const d = res.data || {};
        ok += 1;
        setKetQua((m) => ({ ...m, [r.tem_goc_id]: { ok: true, text: `Đã giao ${fmtNum(d.giao)}${d.phieu_giao?.length ? ` · ${d.phieu_giao.join(', ')}` : ''}` } }));
        setSel((s) => { const n = new Set(s); n.delete(r.tem_goc_id); return n; });
      } catch (e) {
        loi += 1;
        setKetQua((m) => ({ ...m, [r.tem_goc_id]: { ok: false, text: e.message || 'Lỗi' } }));
      }
      setChay({ xong: i + 1, tong: ds.length });
    }
    setChay(null);
    show(loi ? `Dọn xong ${ok} họ tem, ${loi} họ lỗi — xem cột Kết quả` : `Đã dọn ${ok} họ tem đến giao (không gửi ERP)`, loi ? 'error' : 'success');
  };

  const columns = [
    { key: 'sel', header: (
      <input type="checkbox" checked={allChecked} onChange={toggleAll} disabled={!chonDuoc.length || !!chay}
        className="h-4 w-4 rounded border-line text-primary focus:ring-primary" />
    ), className: 'w-10', selection: true, render: (r) => (r.tem_goc_id && !r.chan && !ketQua[r.tem_goc_id]?.ok ? (
      <input type="checkbox" checked={sel.has(r.tem_goc_id)} onChange={() => toggle(r.tem_goc_id)} disabled={!!chay}
        className="h-4 w-4 rounded border-line text-primary focus:ring-primary" />
    ) : null) },
    { key: 'ma_tem', header: 'Mã tem', render: (r) => (
      <div className="leading-tight">
        <Badge tone={r.khong_thay ? 'danger' : 'info'}>{r.ma_tem || r.ma_nhap}</Badge>
        {r.tem_con?.length ? <div className="mt-0.5 text-[11px] text-ink-soft">+ {r.tem_con.length} tem 17</div> : null}
        {r.ma_nhap && r.ma_tem && r.ma_nhap !== r.ma_tem ? <div className="mt-0.5 text-[11px] text-ink-soft">quét {r.ma_nhap}</div> : null}
      </div>
    ) },
    { key: 'ten_khach_hang', header: 'Khách · Đơn', render: (r) => (
      <div className="leading-tight"><div className="font-medium text-ink">{r.ten_khach_hang || '—'}</div>
        <div className="text-[11px] text-ink-soft">{r.ma_don_hang || ''}</div></div>
    ) },
    { key: 'ma_phan', header: 'Code phần', render: (r) => (
      <div className="leading-tight"><div>{r.ma_phan || '—'}</div>
        <div className="text-[11px] text-ink-soft">{[r.ma_hang, r.mau_vai].filter(Boolean).join(' · ')}</div></div>
    ) },
    { key: 'gio_in', header: 'In lúc', className: 'whitespace-nowrap tabular-nums', render: (r) => r.gio_in || '—' },
    { key: 'dang_o', header: 'Đang ở', render: (r) => (r.dang_o?.length
      ? <div className="leading-tight">{r.dang_o.map((d) => <div key={d.ten}>{d.ten} <b className="tabular-nums">{fmtNum(d.sl)}</b></div>)}</div>
      : '—') },
    { key: 'se_lam', header: 'Sẽ làm', render: (r) => (r.chan ? <span className="text-ink-soft">—</span> : nhanSeLam(r.se_lam)) },
    { key: 'ket_qua', header: 'Kết quả', render: (r) => {
      const k = r.tem_goc_id ? ketQua[r.tem_goc_id] : null;
      if (k) return <span className={k.ok ? 'text-emerald-700' : 'text-red-600'}>{k.ok ? '✓ ' : '✗ '}{k.text}</span>;
      return r.chan ? <span className="text-red-600">{r.chan}</span> : <span className="text-ink-soft">Sẵn sàng</span>;
    } },
  ];

  return (
    <div>
      <Toolbar title="Dọn tem đến giao (không gửi ERP)" />
      <div className="mb-3 rounded-control border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
        Đẩy cả họ tem (tem gốc + tem 17) từ trạm hiện tại tới <b>Đã giao</b>: KCS đạt → phân loại lỗi (phần hư tính sửa)
        → sửa đạt → OQC đạt → tích → phiếu <b>HT-GH-…</b> đã giao. <b>KHÔNG gửi bất kỳ API ERP nào</b> — ERP không biết các
        lượt này. Mọi lượt mang dấu "[HỆ THỐNG …]" như script dọn; hoàn tác ở tab "Hoàn tác dọn tem".
      </div>

      <Field label={`Mã tem (quét / dán, mỗi mã 1 dòng hoặc cách nhau dấu phẩy — tối đa ${TOI_DA_MA})`}>
        <Textarea rows={3} value={nhap} onChange={(e) => setNhap(e.target.value)}
          placeholder="Quét hoặc dán mã tem (15 · 16 · 17)…" />
      </Field>
      <div className="mb-3 mt-2 flex flex-wrap items-center gap-2">
        <Button chiXemOk icon="search" onClick={xem} loading={dangXem} disabled={!!chay}>Xem trước</Button>
        {rows.length > 0 && (
          <Badge tone="info">{rows.length} họ tem · {chonDuoc.length} dọn được</Badge>
        )}
      </div>

      {rows.length > 0 && (
        <DataTable columns={columns} rows={rows} rowKey="_key"
          emptyText="Không có tem" />
      )}

      {sel.size > 0 && (
        <div className="sticky bottom-4 mt-4 flex flex-wrap items-end gap-3 rounded-card border border-line bg-surface px-5 py-3 shadow-card-hover">
          <div className="min-w-[240px] flex-1">
            <Field label="Lý do (bắt buộc)">
              <Textarea rows={1} value={lyDo} onChange={(e) => setLyDo(e.target.value)}
                placeholder="Vd: hàng đã giao thực tế, dọn tồn trên MES" />
            </Field>
          </div>
          <div className="flex gap-2">
            <Button chiXemOk variant="ghost" onClick={() => setSel(new Set())} disabled={!!chay}>Bỏ chọn</Button>
            <Button variant="danger" onClick={batDau} loading={!!chay}>
              {chay ? `Đang dọn ${chay.xong}/${chay.tong}` : `Dọn đến giao (${sel.size})`}
            </Button>
          </div>
        </div>
      )}

      <ConfirmDialog open={hoi} onClose={() => setHoi(false)} onConfirm={don} variant="danger"
        title="Dọn tem đến giao" confirmText={`Dọn ${sel.size} họ tem`}
        message={`${sel.size} họ tem sẽ được ghi KCS / phân loại / sửa / OQC / giao bằng tài khoản hệ thống và lập phiếu HT-GH đã giao.`}>
        <div className="rounded-control border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Không gửi ERP. Lý do: <b>{lyDo.trim()}</b>
        </div>
      </ConfirmDialog>
    </div>
  );
}

// ─── Tab: HOÀN TÁC DỌN TEM (03/12/2026) — mỗi lượt = 1 họ tem đã dọn; đối tượng bị đụng sau lượt dọn ⇒ BE 409 ───
function DonDenGiaoHoanTacSection({ show }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [soNgay, setSoNgay] = useState('30');
  const [target, setTarget] = useState(null);
  const [lyDo, setLyDo] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listLuotDonDenGiao({ tim: search || undefined, soNgay });
      setRows(res.data || []);
    } catch (e) {
      show(e.message || 'Lỗi tải', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, soNgay, show]);

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const doHoanTac = async () => {
    if (!lyDo.trim()) { show('Nhập lý do hoàn tác', 'error'); return; }
    setBusy(true);
    try {
      const res = await hoanTacDonDenGiao(target.nguon, lyDo.trim());
      const d = res.data || {};
      show(`Đã hoàn tác ${fmtNum(d.so_tem)} tem${d.phieu_giao_huy?.length ? ` · hủy phiếu ${d.phieu_giao_huy.join(', ')}` : ''}`);
      setTarget(null); setLyDo('');
      load();
    } catch (e) {
      show(e.message || 'Hoàn tác thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    cotNgayXacNhan((r) => r.thoi_gian, (r) => `Dọn · ${r.nguoi || '—'}${r.ly_do ? ` · ${r.ly_do}` : ''}`),
    { key: 'ma_tem', header: 'Tem', render: (r) => (
      <div className="leading-tight"><Badge tone="info">{r.ma_tem || '—'}</Badge>
        {r.so_tem > 1 ? <div className="mt-0.5 max-w-[260px] truncate text-[11px] text-ink-soft" title={r.ma_cac_tem}>{r.ma_cac_tem}</div> : null}</div>
    ) },
    { key: 'kcs_dat', header: 'KCS đạt', className: 'text-right tabular-nums', render: (r) => fmtNum(r.kcs_dat) },
    { key: 'sua_dat', header: 'Sửa đạt', className: 'text-right tabular-nums', render: (r) => fmtNum(r.sua_dat) },
    { key: 'oqc_dat', header: 'OQC', className: 'text-right tabular-nums', render: (r) => fmtNum(r.oqc_dat) },
    { key: 'giao', header: 'Giao', className: 'text-right tabular-nums font-medium text-primary', render: (r) => fmtNum(r.giao) },
    { key: 'phieu_giao', header: 'Phiếu giao', render: (r) => r.phieu_giao || '—' },
    { key: 'actions', header: '', className: 'text-right whitespace-nowrap', render: (r) =>
      <Button variant="danger" className="px-2.5 py-1 text-xs" onClick={() => { setTarget(r); setLyDo(''); }}>Hoàn tác</Button> },
  ];

  return (
    <div>
      <Toolbar title="Hoàn tác dọn tem" search={search} onSearch={setSearch}
        searchPlaceholder="Tìm mã tem, lý do, người dọn...">
        <div className="w-36">
          <Select value={soNgay} onChange={(e) => setSoNgay(e.target.value)} aria-label="Khoảng ngày">
            <option value="7">7 ngày</option>
            <option value="30">30 ngày</option>
            <option value="90">90 ngày</option>
            <option value="365">365 ngày</option>
          </Select>
        </div>
        <Badge tone="info">{rows.length} lượt</Badge>
      </Toolbar>
      <div className="mb-3 rounded-control border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-700">
        Hoàn tác trả họ tem về đúng trạm trước lượt dọn: hủy xác nhận KCS / Sửa / OQC của lượt, xóa phiếu phân loại do lượt
        tạo, bỏ tích, hủy phiếu HT-GH, trả xe phơi. Tem đã có thao tác khác sau lượt dọn thì không hoàn tác được.
      </div>
      <DataTable columns={columns} rows={rows} loading={loading} rowKey="nguon" emptyText="Không có lượt dọn nào" />

      <Modal open={!!target} onClose={() => setTarget(null)} title={`Hoàn tác dọn tem ${target?.ma_tem || ''}`}
        footer={(
          <>
            <Button chiXemOk variant="ghost" onClick={() => setTarget(null)}>Đóng</Button>
            <Button variant="danger" onClick={doHoanTac} loading={busy}>Xác nhận hoàn tác</Button>
          </>
        )}>
        <div className="mb-3 rounded-control border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
          {fmtNum(target?.so_tem)} tem · giao <b>{fmtNum(target?.giao)}</b>{target?.phieu_giao ? ` · phiếu ${target.phieu_giao}` : ''} sẽ quay về trạm cũ.
        </div>
        <Field label="Lý do (bắt buộc)">
          <Textarea rows={2} value={lyDo} onChange={(e) => setLyDo(e.target.value)} placeholder="Vd: dọn nhầm tem" />
        </Field>
      </Modal>
    </div>
  );
}

const NHOM_TAB_HUY = [
  { ten: 'Kỹ thuật', keys: ['ready', 'moready', 'huyphanin', 'mophanin', 'huydotvai', 'modotvai'] },
  { ten: 'Kế hoạch', keys: ['lenh', 'huykht', 'huytest', 'huytemgiacong'] },
  { ten: 'Sản xuất', keys: ['tem', 'motem', 'dong', 'huychay', 'huyngung'] },
  { ten: 'Chất lượng', keys: ['huykcs', 'molaikcs', 'huypll', 'molaipll', 'huynhansua', 'molainhansua', 'huysua', 'molaisua', 'huytemsua', 'motemsua', 'huyoqc'] },
  { ten: 'Giao hàng', keys: ['huyphieugiao', 'huytich', 'dondengiao', 'hoantacdon'] },
];

export default function LichSuTrangThaiPage() {
  const { can: canGoc } = usePermissions();
  // Quyền "xem module Hệ thống" (30/09/2026) thấy ĐỦ mọi tab — nút thao tác tự khóa qua `useChiXem`.
  const can = (...p) => canGoc(...p) || canGoc(QUYEN_XEM_HE_THONG);
  const { toast, show } = useToast();

  const tabs = [
    can('READY_CANCEL') && { key: 'ready', label: 'Hủy xác nhận READY' },
    can('READY_CANCEL') && { key: 'moready', label: 'Mở READY' },
    can('READY_CANCEL') && { key: 'huyphanin', label: 'Hủy phần in' },
    can('READY_CANCEL') && { key: 'mophanin', label: 'Mở phần in' },
    // Mức ĐỢT VẢI — ERP đẩy lên đợt sai/thừa thì bỏ đúng đợt đó, không phải hủy cả phần in.
    can('READY_CANCEL') && { key: 'huydotvai', label: 'Hủy đợt vải' },
    can('READY_CANCEL') && { key: 'modotvai', label: 'Mở đợt vải' },
    // `LENH_CANCEL_ANY` (mig 065) vào được tab này dù không có RELEASE1/2 — quyền hủy tùy chọn.
    (can('RELEASE1') || can('RELEASE2') || can('LENH_CANCEL_ANY')) && { key: 'lenh', label: 'Hủy lệnh sản xuất' },
    // Kế hoạch Release 1 của phần in CHƯA Ready (nằm ở Kế hoạch tạm) — 19/10/2026, gương quyền route.
    (can('RELEASE1') || can('RELEASE2')) && { key: 'huykht', label: 'Hủy kế hoạch tạm' },
    // Gỡ 1 lượt test QA xác nhận nhầm phần in (02/10/2026) — gương quyền route `/planning/huy-lan-test`.
    (can('TESTRUN_QA') || can('RELEASE1') || can('RELEASE2') || can('LENH_CANCEL_ANY')) && { key: 'huytest', label: 'Hủy test run' },
    (can('RELEASE1') || can('RELEASE2')) && { key: 'huytemgiacong', label: 'Hủy tem gia công' },
    can('PROD_RUN') && { key: 'tem', label: 'Hủy lệnh in tem' },
    can('PROD_RUN') && { key: 'motem', label: 'Mở lại tem in' },
    can('PROD_RUN') && { key: 'dong', label: 'Đóng lệnh sản xuất' },
    can('PROD_RUN') && { key: 'huychay', label: 'Hủy lệnh đang chạy' },
    can('PROD_RUN') && { key: 'huyngung', label: 'Hủy ngừng chuyền' },
    can('KCS') && { key: 'huykcs', label: 'Hủy xác nhận KCS' },
    // Mở lại lượt đã hủy + hủy / mở lại phân loại lỗi (25/11/2026) — gương quyền route (`quality.routes`).
    can('KCS') && { key: 'molaikcs', label: 'Mở lại xác nhận KCS' },
    can('PHAN_LOAI_LOI') && { key: 'huypll', label: 'Hủy phân loại lỗi' },
    can('PHAN_LOAI_LOI') && { key: 'molaipll', label: 'Mở lại phân loại lỗi' },
    can('SUA') && { key: 'huynhansua', label: 'Hủy nhận sửa' },
    can('SUA') && { key: 'molainhansua', label: 'Mở lại nhận sửa' },
    can('SUA') && { key: 'huysua', label: 'Hủy xác nhận Sửa' },
    can('SUA') && { key: 'molaisua', label: 'Mở lại xác nhận Sửa' },
    can('SUA') && { key: 'huytemsua', label: 'Hủy tem sửa' },
    can('SUA') && { key: 'motemsua', label: 'Mở lại tem sửa' },
    can('OQC') && { key: 'huyoqc', label: 'Hủy xác nhận OQC' },
    // Hủy phiếu giao — đảo sổ cái đã giao, tem quay lại *Giao hàng › Danh sách tem giao*.
    can('DELIVERY_MANAGE') && { key: 'huyphieugiao', label: 'Hủy phiếu giao' },
    // Hủy tích tem — gỡ cờ `da_tich_giao`, tem về lại hàng đợi *Chờ GN tích*. Cùng bộ quyền với
    // trang tích tem (bán hàng có `TICH_GIAO` nhưng thường KHÔNG có `DELIVERY_MANAGE`).
    (can('TICH_GIAO') || can('DELIVERY_MANAGE')) && { key: 'huytich', label: 'Hủy tích tem giao' },
    // Dọn tem đến giao KHÔNG gửi ERP (03/12/2026) — mã quyền giả `DON_TEM_DEN_GIAO` ⇒ chỉ admin ('*') làm được.
    can('DON_TEM_DEN_GIAO') && { key: 'dondengiao', label: 'Dọn tem đến giao' },
    can('DON_TEM_DEN_GIAO') && { key: 'hoantacdon', label: 'Hoàn tác dọn tem' },
  ].filter(Boolean);

  const [tab, setTab] = useState(tabs[0]?.key);
  // ĐIỆN THOẠI (28/10/2026): 19 tab ⇒ 1 ô chọn có nhóm THEO CÔNG ĐOẠN (`NHOM_TAB_HUY`; tab không thuộc nhóm nào rơi
  //   vào "Khác"). Máy tính giữ dải tab kiểu cũ (29/10/2026).
  const nhomTab = NHOM_TAB_HUY.map((g) => ({ ...g, ds: tabs.filter((t) => g.keys.includes(t.key)) }))
    .concat([{ ten: 'Khác', ds: tabs.filter((t) => !NHOM_TAB_HUY.some((g) => g.keys.includes(t.key))) }])
    .filter((g) => g.ds.length);

  return (
    <div>
      {tabs.length > 1 && (
        <>
          <div className="mb-4 sm:hidden">
            <Select value={tab} onChange={(e) => setTab(e.target.value)} aria-label="Chọn thao tác">
              {nhomTab.map((g) => (
                <optgroup key={g.ten} label={g.ten}>
                  {g.ds.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
                </optgroup>
              ))}
            </Select>
          </div>
          {/* Máy tính: dải tab KIỂU CŨ (29/10/2026, người dùng: "laptop/PC về như cũ") — chỉ thêm xuống dòng: bản cũ
              1 hàng dài hơn màn hình ⇒ các tab cuối bị cắt mất, không bấm được. */}
          <div className="mb-4 hidden max-w-full flex-wrap rounded-control border border-line bg-surface p-1 sm:inline-flex">
            {tabs.map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`rounded-control px-4 py-1.5 text-sm font-medium transition ${
                  tab === t.key ? 'bg-primary-wash text-primary' : 'text-ink-soft hover:text-ink'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </>
      )}

      {tab === 'ready' && <ReadyCancelSection show={show} />}
      {tab === 'moready' && <ReopenReadySection show={show} />}
      {tab === 'huyphanin' && <PhanInCancelSection show={show} />}
      {tab === 'mophanin' && <PhanInReopenSection show={show} />}
      {tab === 'huydotvai' && <DotVaiCancelSection show={show} />}
      {tab === 'modotvai' && <DotVaiReopenSection show={show} />}
      {tab === 'lenh' && <LenhCancelSection show={show} />}
      {tab === 'huykht' && <KeHoachTamCancelSection show={show} />}
      {tab === 'huytest' && <TestRunCancelSection show={show} />}
      {tab === 'huytemgiacong' && <GiaCongTemCancelSection show={show} />}
      {tab === 'tem' && <TemCancelSection show={show} />}
      {tab === 'motem' && <TemReopenSection show={show} />}
      {tab === 'dong' && <CloseProductionSection show={show} />}
      {tab === 'huychay' && <UndoStartSection show={show} />}
      {tab === 'huyngung' && <NgungChuyenCancelSection show={show} />}
      {tab === 'huykcs' && <QcCancelSection show={show} kind="kcs" />}
      {tab === 'molaikcs' && <QcReopenSection show={show} kind="kcs" />}
      {tab === 'huypll' && <PhanLoaiCancelSection show={show} />}
      {tab === 'molaipll' && <PhanLoaiReopenSection show={show} />}
      {tab === 'huynhansua' && <NhanSuaHuyMoSection show={show} cheDo="huy" />}
      {tab === 'molainhansua' && <NhanSuaHuyMoSection show={show} cheDo="mo" />}
      {tab === 'huysua' && <QcCancelSection show={show} kind="sua" />}
      {tab === 'molaisua' && <QcReopenSection show={show} kind="sua" />}
      {tab === 'huytemsua' && <TemSuaCancelSection show={show} />}
      {tab === 'motemsua' && <TemSuaReopenSection show={show} />}
      {tab === 'huyoqc' && <QcCancelSection show={show} kind="oqc" />}
      {tab === 'huyphieugiao' && <PhieuGiaoCancelSection show={show} />}
      {tab === 'huytich' && <TichGiaoCancelSection show={show} />}
      {tab === 'dondengiao' && <DonDenGiaoSection show={show} />}
      {tab === 'hoantacdon' && <DonDenGiaoHoanTacSection show={show} />}

      <Toast toast={toast} />
    </div>
  );
}
