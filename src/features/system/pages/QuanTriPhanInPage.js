import { useCallback, useEffect, useState } from 'react';
import Toolbar from '../../../components/common/Toolbar';
import Button from '../../../components/common/Button';
import Badge from '../../../components/common/Badge';
import Icon from '../../../components/common/Icon';
import Modal from '../../../components/common/Modal';
import Toast from '../../../components/common/Toast';
import Spinner from '../../../components/common/Spinner';
import ConfirmDialog from '../../../components/common/ConfirmDialog';
import { Field, Input, Select, Textarea } from '../../../components/common/controls';
import useToast from '../../../hooks/useToast';
import useChiXem, { NHAC_CHI_XEM } from '../../../hooks/useChiXem';
import { fmtNum, fmtDate, ngayVnISO } from '../../../utils/format';
import {
  traCuuPhanIn, getQuanTriPhanIn, suaPhanIn, suaDotVai,
  datGiaiDoan, huyDotVaiQt, moDotVaiQt, huyMucReady, datKhoaErp, datLuongSx, huyPhanInQt, moPhanInQt,
} from '../../../services/quanTriPhanInService';
import { listUserOptions } from '../../../services/userService';
import { listToIn } from '../../../services/productionService';
import { ToanCanhLenh, LuiVeModal, HuyLeModal, PhanCongModal, KeHoachModal, RutTachModal } from '../components/QuanTriToanCanh';
import MoLaiLuongModal from '../components/MoLaiLuongModal';
import { listChuyen } from '../../../services/planningService';
import KhoiLuongSanXuat from '../components/KhoiLuongSanXuat';

// ─────────────────────────────────────────────────────────────────────────────
// QUẢN TRỊ PHẦN IN — một chỗ gỡ rối mọi thứ của 1 phần in (mig 078, quyền `PHAN_IN_ADMIN`).
//
// ⚠⚠ GIAI ĐOẠN KHÔNG PHẢI MỘT CỘT trong DB — nó được SUY từ trạng thái runtime (lệnh/phiếu/tem/
//   xác nhận READY). Nút "Đặt lại giai đoạn" vì thế KHÔNG ghi trạm mà DỰNG LẠI trạng thái tương ứng
//   (hủy lệnh / hạ duyệt / hủy xác nhận), bằng chính các service chạy ngoài giao diện. Xem
//   CLAUDE.md §7 + DATABASE.md §11.5 trước khi đổi gì ở đây.
// ─────────────────────────────────────────────────────────────────────────────

// Đợt vải CHƯA có lệnh (đang ở READY / Release 1) — đợt đã có lệnh thì dùng "Lùi về trạm" theo lệnh (`LuiVeModal`).
const DICH_LIST = [
  { v: 'READY_KT', ten: 'READY (Kỹ thuật)', mo_ta: 'Hủy CẢ Khuôn/Film/Mực + QC — kỹ thuật làm lại từ đầu' },
  { v: 'READY_QA', ten: 'READY (QA)', mo_ta: 'Hủy QC, GIỮ 3 mục kỹ thuật — chỉ QC xác nhận lại' },
];

const TONE_GIAI_DOAN = (g) => {
  if (!g) return 'default';
  if (g.startsWith('READY')) return 'warning';
  if (g === 'DA_GIAO') return 'success';
  if (g === 'SAN_XUAT' || g === 'CHO_KHO') return 'info';
  return 'default';
};

// Ô sửa tại chỗ: gom các trường của 1 bản ghi, bấm Lưu mới gửi.
function KhoiSua({ tieuDe, truong, ban_dau, onLuu, dangLuu }) {
  const [v, setV] = useState(ban_dau);
  useEffect(() => { setV(ban_dau); }, [ban_dau]);
  const doi = JSON.stringify(v) !== JSON.stringify(ban_dau);
  return (
    <div className="rounded-card border border-line bg-surface p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-ink">{tieuDe}</h3>
        <Button disabled={!doi} loading={dangLuu} onClick={() => onLuu(v)}>Lưu</Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {truong.map((t) => (
          <Field key={t.key} label={t.label} hint={t.hint}>
            {t.options ? (
              <Select value={v[t.key] ?? ''} onChange={(e) => setV({ ...v, [t.key]: e.target.value })}>
                <option value="">{t.rong || '— Chọn —'}</option>
                {t.options.map((o) => <option key={o.id} value={o.id}>{o.ten}</option>)}
              </Select>
            ) : t.type === 'bool' ? (
              <Select value={v[t.key] ? '1' : '0'} onChange={(e) => setV({ ...v, [t.key]: e.target.value === '1' })}>
                <option value="0">Không</option><option value="1">Có</option>
              </Select>
            ) : (
              <Input type={t.type || 'text'} value={v[t.key] ?? ''}
                onChange={(e) => setV({ ...v, [t.key]: e.target.value })} />
            )}
          </Field>
        ))}
      </div>
    </div>
  );
}

export default function QuanTriPhanInPage() {
  const { toast, show } = useToast();
  const chiXem = useChiXem();                  // tài khoản chỉ xem (mig 096)
  const [q, setQ] = useState('');
  const [ds, setDs] = useState([]);
  const [dangTim, setDangTim] = useState(false);
  const [chon, setChon] = useState(null);      // phan_in_id
  const [data, setData] = useState(null);
  const [dangTai, setDangTai] = useState(false);
  const [dangLuu, setDangLuu] = useState(false);

  const [giaiDoanModal, setGiaiDoanModal] = useState(null); // { dot, dich, lyDo }
  const [huyModal, setHuyModal] = useState(null);           // { dot, lyDo }
  const [xacNhanMo, setXacNhanMo] = useState(null);         // dot
  // 19/10/2026: lùi lệnh về trạm · hủy lẻ · phân công · hủy/mở cả phần in · khóa ERP.
  const [luiLenh, setLuiLenh] = useState(null);             // lệnh (từ toan_canh)
  const [huyLe, setHuyLe] = useState(null);                 // { loai, id, nhan }
  const [phanCongPhieu, setPhanCongPhieu] = useState(null); // phiếu
  const [huyPinModal, setHuyPinModal] = useState(null);     // { lyDo }
  const [xacNhanMoPin, setXacNhanMoPin] = useState(false);
  const [users, setUsers] = useState([]);
  const [toIns, setToIns] = useState([]);
  const [keHoachMuc, setKeHoachMuc] = useState(null);       // { kieu: 'LENH', lenh } | { kieu: 'TAM', kt } (26/10/2026)
  const [rutTach, setRutTach] = useState(null);             // { kieu: 'RUT', lenh, dot } | { kieu: 'TACH', lenh, nguon } (02/12/2026)
  const [moLuong, setMoLuong] = useState(false);            // sơ đồ mở lại luồng đã hủy (24/12/2026)
  const [chuyen, setChuyen] = useState([]);
  useEffect(() => {
    listUserOptions({ limit: 500 }).then((r) => setUsers(r.data || [])).catch(() => {});
    listToIn().then((r) => setToIns(r.data || [])).catch(() => setToIns([]));
    listChuyen().then((r) => setChuyen(r.data || [])).catch(() => setChuyen([]));
  }, []);

  const tim = useCallback(async () => {
    setDangTim(true);
    try { setDs((await traCuuPhanIn(q)).data || []); } catch (e) { show(e.message || 'Lỗi tra cứu', 'error'); } finally { setDangTim(false); }
  }, [q, show]);

  const tai = useCallback(async (id, ngam = false) => {
    if (!id) return;
    if (!ngam) setDangTai(true);
    try { setData((await getQuanTriPhanIn(id)).data); } catch (e) { show(e.message || 'Lỗi tải', 'error'); } finally { setDangTai(false); }
  }, [show]);

  useEffect(() => { const t = setTimeout(tim, 300); return () => clearTimeout(t); }, [tim]);
  useEffect(() => { tai(chon); }, [chon, tai]);

  const pin = data?.phan_in;

  // Lưu sửa tay ⇒ BE tự KHÓA đồng bộ ERP của phần in (mig 116) — báo rõ trong toast.
  const luuPhanIn = async (v) => {
    setDangLuu(true);
    try {
      const r = await suaPhanIn(chon, v);
      show(`Đã cập nhật phần in${r.data?.khoa_erp ? ' — đã KHÓA đồng bộ ERP' : ''}`); await tai(chon, true);
    } catch (e) { show(e.message || 'Lưu thất bại', 'error'); } finally { setDangLuu(false); }
  };
  const luuDotVai = async (id, v) => {
    setDangLuu(true);
    try {
      const r = await suaDotVai(id, v);
      show(`Đã cập nhật đợt vải${r.data?.khoa_erp ? ' — đã KHÓA đồng bộ ERP' : ''}`); await tai(chon, true);
    } catch (e) { show(e.message || 'Lưu thất bại', 'error'); } finally { setDangLuu(false); }
  };
  const doiKhoa = async (khoa) => {
    setDangLuu(true);
    try { const r = await datKhoaErp(chon, khoa); show(r.message || 'Đã đổi'); await tai(chon, true); }
    catch (e) { show(e.message || 'Không đổi được khóa ERP', 'error'); } finally { setDangLuu(false); }
  };
  // Luồng sản xuất (mig 126) — trả true khi lưu xong (khối tự xóa ô lý do).
  const luuLuong = async (body) => {
    setDangLuu(true);
    try {
      const r = await datLuongSx(chon, body);
      const d = r.data || {};
      show(`Đã đổi luồng sản xuất${d.so_lenh_doi ? ` · đánh lại công đoạn đầu ${d.so_lenh_doi} lệnh` : ''}`
        + `${d.so_tem_nha_kcs ? ` · ${d.so_tem_nha_kcs} tem chờ công đoạn sau vào KCS` : ''}`
        + `${d.so_tem_an_kcs ? ` · ${d.so_tem_an_kcs} tem ẩn khỏi KCS` : ''}`
        + `${(d.lenh_da_in_tem_giu || []).length ? ` · giữ nguyên lệnh đã in tem: ${d.lenh_da_in_tem_giu.join(', ')}` : ''}`);
      await tai(chon, true);
      return true;
    } catch (e) { show(e.message || 'Không đổi được luồng', 'error'); return false; } finally { setDangLuu(false); }
  };
  const doHuyPin = async () => {
    if (!String(huyPinModal?.lyDo || '').trim()) { show('Nhập lý do', 'error'); return; }
    setDangLuu(true);
    try { await huyPhanInQt(chon, huyPinModal.lyDo); show('Đã hủy phần in'); setHuyPinModal(null); await tai(chon, true); }
    catch (e) { show(e.message || 'Hủy thất bại', 'error'); } finally { setDangLuu(false); }
  };
  const doMoPin = async () => {
    setDangLuu(true);
    try { await moPhanInQt(chon); show('Đã mở lại phần in'); setXacNhanMoPin(false); await tai(chon, true); }
    catch (e) { show(e.message || 'Mở lại thất bại', 'error'); } finally { setDangLuu(false); }
  };
  const xongViec = () => { setHuyLe(null); setPhanCongPhieu(null); setKeHoachMuc(null); tai(chon, true); };
  // Đợt đã có lệnh ⇒ lùi theo lệnh (mọi trạm); chưa có lệnh ⇒ modal cũ (READY KT / QA).
  const moDatGiaiDoan = (d) => {
    const l = d.lenh_id && (data?.toan_canh?.lenh || []).find((x) => x.id === d.lenh_id);
    if (l) setLuiLenh(l); else setGiaiDoanModal({ dot: d, dich: '', lyDo: '' });
  };
  const khoa = data?.khoa_erp;

  const doDatGiaiDoan = async () => {
    const { dot, dich, lyDo } = giaiDoanModal || {};
    if (!dich) { show('Chọn giai đoạn đích', 'error'); return; }
    if (!String(lyDo || '').trim()) { show('Nhập lý do', 'error'); return; }
    setDangLuu(true);
    try {
      const r = await datGiaiDoan(dot.id, { dich, lyDo });
      show(`Đã đưa đợt ${dot.ma_dot_vai} về ${r.data?.nhan || dich}`);
      setGiaiDoanModal(null); await tai(chon, true);
    } catch (e) { show(e.message || 'Đặt giai đoạn thất bại', 'error'); } finally { setDangLuu(false); }
  };

  const doHuyDot = async () => {
    const { dot, lyDo } = huyModal || {};
    if (!String(lyDo || '').trim()) { show('Nhập lý do hủy', 'error'); return; }
    setDangLuu(true);
    try {
      const r = await huyDotVaiQt([dot.id], lyDo);
      const loi = r.data?.loi?.[0];
      if (loi) show(`Không hủy được: ${loi.ly_do || loi}`, 'error');
      else show(`Đã hủy đợt vải ${dot.ma_dot_vai}`);
      setHuyModal(null); await tai(chon, true);
    } catch (e) { show(e.message || 'Hủy thất bại', 'error'); } finally { setDangLuu(false); }
  };

  const doMoDot = async () => {
    const dot = xacNhanMo;
    setDangLuu(true);
    try {
      const r = await moDotVaiQt([dot.id]);
      const loi = r.data?.loi?.[0];
      if (loi) show(`Không mở được: ${loi.ly_do || loi}`, 'error');
      else show(`Đã mở lại đợt vải ${dot.ma_dot_vai}`);
      setXacNhanMo(null); await tai(chon, true);
    } catch (e) { show(e.message || 'Mở lại thất bại', 'error'); } finally { setDangLuu(false); }
  };

  const doHuyMuc = async (ma) => {
    setDangLuu(true);
    try {
      const r = await huyMucReady(chon, [ma]);
      const huy = r.data?.muc_huy || [];
      show(huy.length ? `Đã hủy xác nhận: ${huy.join(', ')}` : 'Mục này chưa được xác nhận');
      await tai(chon, true);
    } catch (e) { show(e.message || 'Hủy thất bại', 'error'); } finally { setDangLuu(false); }
  };

  return (
    <div className="space-y-4">
      <Toolbar
        title="Quản trị phần in"
        subtitle="Xem toàn cảnh 1 phần in rồi sửa thông tin, đặt lại giai đoạn theo từng đợt vải, hủy/mở đợt vải"
      >
        <div className="flex items-center gap-2">
          <Input placeholder="Code phần · mã vạch · mã đợt vải · mã hàng · khách"
            value={q} onChange={(e) => setQ(e.target.value)} />
          {dangTim && <Spinner size={16} />}
        </div>
      </Toolbar>

      <div className="rounded-card border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
        <b>Trang gỡ rối — thao tác ở đây ghi đè dữ liệu thật.</b> Mọi thay đổi đều được ghi nhật ký
        (ai · lúc nào · giá trị cũ → mới). Giai đoạn không phải một ô dữ liệu: đặt lại giai đoạn nghĩa là
        hệ thống <b>hủy lệnh / hạ duyệt / hủy xác nhận</b> cho đúng chặng đó.
      </div>

      {/* Kết quả tra cứu */}
      {!chon && (
        <div className="rounded-card border border-line bg-surface">
          {ds.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-ink-soft">
              {q ? 'Không tìm thấy phần in nào' : 'Nhập từ khóa để tra cứu phần in'}
            </div>
          ) : ds.map((r) => (
            <button key={r.id} type="button" onClick={() => setChon(r.id)}
              className="flex w-full items-center justify-between border-b border-line/60 px-4 py-3 text-left last:border-0 hover:bg-surface-muted">
              <div>
                <div className="font-medium text-ink">
                  {r.ma_phan}
                  {!r.dang_hoat_dong && <Badge tone="danger" className="ml-2">Đã hủy</Badge>}
                </div>
                <div className="text-xs text-ink-soft">
                  {[r.ten_khach_hang, r.ma_don_hang, r.ma_hang, r.mau_vai, r.kich_vai, r.kich_phim].filter(Boolean).join(' · ')}
                </div>
              </div>
              <div className="text-xs text-ink-soft">{r.so_dot_vai} đợt vải</div>
            </button>
          ))}
        </div>
      )}

      {chon && (
        <div className="space-y-4">
          <button type="button" onClick={() => { setChon(null); setData(null); }}
            className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
            <Icon name="chevron-left" size={16} /> Chọn phần in khác
          </button>

          {dangTai || !pin ? <div className="py-10 text-center"><Spinner size={22} /></div> : (
            <>
              <div className="rounded-card border border-line bg-surface p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-semibold text-ink">{pin.ma_phan}</h2>
                  {!pin.dang_hoat_dong && <Badge tone="danger">Phần in đã hủy (xóa mềm)</Badge>}
                  {pin.barcode && <Badge tone="info">TDTHĐH {pin.barcode}</Badge>}
                  {pin.barcode_hskt && <Badge>HSKT {pin.barcode_hskt}</Badge>}
                </div>
                <div className="mt-1 text-sm text-ink-soft">
                  {[pin.ten_khach_hang, pin.ma_don_hang, pin.ma_hang].filter(Boolean).join(' · ')}
                </div>
                {/* Khóa đồng bộ ERP (mig 116) + hủy / mở cả phần in (19/10/2026). */}
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                  {khoa?.co_cot === false ? (
                    <Badge tone="default">Khóa ERP: chưa chạy migration 116</Badge>
                  ) : khoa?.dang_khoa ? (
                    <>
                      <Badge tone="warning">🔒 Đang khóa đồng bộ ERP</Badge>
                      <span className="text-xs text-ink-soft">
                        {[khoa.nguoi, khoa.tg ? fmtDate(khoa.tg) : null].filter(Boolean).join(' · ')} — ERP không ghi đè thông tin phần in + đợt vải đã có
                      </span>
                      <Button variant="secondary" loading={dangLuu} onClick={() => doiKhoa(false)}>Mở khóa ERP</Button>
                    </>
                  ) : (
                    <>
                      <Badge tone="success">Đồng bộ ERP: đang mở</Badge>
                      <span className="text-xs text-ink-soft">Lưu sửa thông tin ở trang này sẽ tự khóa</span>
                    </>
                  )}
                  <span className="flex-1" />
                  {pin.dang_hoat_dong
                    ? <Button variant="danger" onClick={() => setHuyPinModal({ lyDo: '' })}>Hủy phần in</Button>
                    : <Button variant="secondary" onClick={() => setXacNhanMoPin(true)}>Mở lại phần in</Button>}
                </div>
              </div>

              <KhoiLuongSanXuat pin={pin} dangLuu={dangLuu} onLuu={luuLuong} show={show} onXong={() => tai(chon, true)}
                chuyen={chuyen} users={users} />

              {/* 4 mục READY */}
              <div className="rounded-card border border-line bg-surface p-4">
                <h3 className="mb-3 text-sm font-semibold text-ink">Xác nhận READY</h3>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {(data.ready || []).map((m) => (
                    <div key={m.ma_checkpoint} className="rounded-control border border-line px-3 py-2">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-ink">{m.ten_checkpoint || m.ma_checkpoint}</span>
                        {m.trang_thai === 'DAT'
                          ? <Badge tone="success">Đã xác nhận</Badge>
                          : <Badge tone="warning">Chưa</Badge>}
                      </div>
                      <div className="mt-1 text-xs text-ink-soft">
                        {m.trang_thai === 'DAT' ? `${m.nguoi || '—'} · ${fmtDate(m.tg_xac_nhan)}` : '—'}
                      </div>
                      {/* ⚠ `<button>` thuần ⇒ `Button` không khóa hộ được, phải tự xét chỉ-xem. */}
                      {m.trang_thai === 'DAT' && (
                        <button type="button" disabled={dangLuu || chiXem} onClick={() => doHuyMuc(m.ma_checkpoint)}
                          title={chiXem ? NHAC_CHI_XEM : undefined}
                          className="mt-1 text-xs text-danger hover:underline disabled:opacity-50 disabled:no-underline">Hủy xác nhận</button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <KhoiSua
                tieuDe="Thông tin phần in"
                dangLuu={dangLuu}
                onLuu={luuPhanIn}
                ban_dau={{
                  mau_vai: pin.mau_vai || '', kich_vai: pin.kich_vai || '', kich_phim: pin.kich_phim || '',
                  tinh_chat_in: pin.tinh_chat_in || '', barcode: pin.barcode || '',
                  so_luong_don_hang: pin.so_luong_don_hang ?? '',
                  thoi_gian_cho_kho_phut: pin.thoi_gian_cho_kho_phut ?? '',
                  ghi_chu: pin.ghi_chu || '',
                }}
                truong={[
                  { key: 'mau_vai', label: 'Màu vải' },
                  { key: 'kich_vai', label: 'Kích vải' },
                  { key: 'kich_phim', label: 'Kích phim' },
                  { key: 'tinh_chat_in', label: 'Tính chất in' },
                  { key: 'barcode', label: 'Mã vạch TDTHĐH', hint: 'Mã vạch của CHÍNH phần in (ERP BarcodePTHDH). Nhiều mã thì ngăn bằng dấu phẩy — quét mã nào trong danh sách cũng ra phần in này.' },
                  { key: 'so_luong_don_hang', label: 'SL đơn hàng', type: 'number' },
                  { key: 'thoi_gian_cho_kho_phut', label: 'Thời gian chờ khô (phút)', type: 'number' },
                  { key: 'ghi_chu', label: 'Ghi chú' },
                ]}
              />

              {/* Đợt vải */}
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-ink">Đợt vải ({(data.dot_vai || []).length})</h3>
                {(data.dot_vai || []).map((d) => (
                  <div key={d.id} className={`rounded-card border bg-surface p-4 ${d.trang_thai === 'DA_HUY' ? 'border-danger/40 opacity-70' : 'border-line'}`}>
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-ink">{d.ma_dot_vai}</span>
                        <Badge tone={TONE_GIAI_DOAN(d.giai_doan)}>{d.giai_doan_ten || d.giai_doan || 'Chưa vào dòng chảy'}</Badge>
                        {(data.cong_doan_dot_chon || []).length > 0 && d.cong_doan_ten && (
                          <Badge tone={d.cong_doan_dot ? 'info' : 'default'}
                            title={d.cong_doan_dot ? 'Công đoạn đã đánh dấu cho đợt (mig 139)' : 'Công đoạn theo loại đợt (chưa đánh dấu)'}>
                            Công đoạn: {d.cong_doan_ten}
                          </Badge>
                        )}
                        {d.trang_thai === 'DA_HUY' && <Badge tone="danger">Đã hủy</Badge>}
                        {d.ma_set && <Badge tone="info">Gom set {d.ma_set}</Badge>}
                        {d.can_lam_lai_ready && <Badge tone="warning">Phải làm lại READY</Badge>}
                        {d.ma_lenh_san_xuat && (
                          <span className="text-xs text-ink-soft">
                            {d.ma_lenh_san_xuat} · {d.lenh_trang_thai} · {d.ten_chuyen || 'chưa gán chuyền'}
                            {Number(d.so_phieu) > 0 ? ` · ${d.so_phieu} phiếu · ${d.so_tem} tem` : ''}
                            {Number(d.so_phan_in_trong_lenh) > 1 ? ` · lệnh gom ${d.so_phan_in_trong_lenh} phần in` : ''}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {d.trang_thai === 'DA_HUY' ? (
                          <Button variant="secondary" onClick={() => setXacNhanMo(d)}>Mở lại đợt</Button>
                        ) : (
                          <>
                            <Button variant="secondary" onClick={() => moDatGiaiDoan(d)}>
                              {d.lenh_id ? 'Lùi về trạm…' : 'Đặt lại giai đoạn'}
                            </Button>
                            <Button variant="danger" onClick={() => setHuyModal({ dot: d, lyDo: '' })}>Hủy đợt</Button>
                          </>
                        )}
                      </div>
                    </div>

                    <KhoiSua
                      tieuDe={`Thông tin đợt vải — SL vải về ${fmtNum(d.so_luong_vai_ve)}`}
                      dangLuu={dangLuu}
                      onLuu={(v) => luuDotVai(d.id, v)}
                      ban_dau={{
                        so_luong_vai_ve: d.so_luong_vai_ve ?? '',
                        // ⚠ `ngayVnISO`, KHÔNG `.slice(0, 10)`: chuỗi UTC của cột DATE cắt 10 ký tự là lùi 1 ngày, và form
                        //   gửi cả 2 ô khi Lưu ⇒ mỗi lần lưu đợt (kể cả chỉ đổi loại) ngày lại lùi thêm 1 (lỗi tới 25/11/2026).
                        han_giao_hang: ngayVnISO(d.han_giao_hang),
                        ngay_vai_ve: ngayVnISO(d.ngay_vai_ve),
                        barcode: d.barcode || '',
                        nha_gia_cong: d.nha_gia_cong || '',
                        loai_dot_vai_id: d.loai_dot_vai_id || '',
                        can_lam_lai_ready: !!d.can_lam_lai_ready,
                        ghi_chu: d.ghi_chu || '',
                        // Mig 139 — chỉ phần in 2 công đoạn (đã chạy mig) mới có ô này.
                        ...(data.co_cot_cong_doan ? { cong_doan_dot: d.cong_doan_dot || '' } : {}),
                      }}
                      truong={[
                        { key: 'so_luong_vai_ve', label: 'SL vải về', type: 'number', hint: 'Không hạ dưới SL đã in tem' },
                        { key: 'han_giao_hang', label: 'Hạn giao', type: 'date' },
                        { key: 'ngay_vai_ve', label: 'Ngày vải về', type: 'date' },
                        { key: 'barcode', label: 'Barcode đợt vải', hint: 'Mã đợt READY từ ERP (IDDotReady)' },
                        { key: 'nha_gia_cong', label: 'Nhà gia công' },
                        { key: 'loai_dot_vai_id', label: 'Loại đợt vải', options: (data.loai_dot_vai || []).map((x) => ({ id: x.id, ten: x.ten_loai })) },
                        { key: 'can_lam_lai_ready', label: 'Phải làm lại READY', type: 'bool' },
                        { key: 'ghi_chu', label: 'Ghi chú' },
                        // Đánh dấu công đoạn của đợt (25/11/2026) — đợt ERP chỉ gửi 1 lần (1 tờ TDTHĐH) ⇒ "Cả 2" để có công đoạn
                        //   còn lại. BE chặn bỏ công đoạn đang có lệnh / kế hoạch tạm (409 CONG_DOAN_DANG_DUNG).
                        ...(data.co_cot_cong_doan ? [{
                          key: 'cong_doan_dot', label: 'Công đoạn của đợt', rong: 'Theo loại đợt',
                          options: data.cong_doan_dot_chon || [],
                          hint: 'Cả 2 = đợt có cả 2 công đoạn (Release 1 ra 2 dòng)',
                        }] : []),
                      ]}
                    />
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line bg-surface px-4 py-3">
                <span className="text-sm text-ink">Đã hủy / lùi nhầm? Xem sơ đồ và mở lại đúng chỗ đã hủy.</span>
                <Button chiXemOk variant="secondary" onClick={() => setMoLuong(true)}>Mở lại luồng đã hủy</Button>
              </div>

              <ToanCanhLenh tc={data.toan_canh} onLuiVe={setLuiLenh} onHuyLe={setHuyLe} onPhanCong={setPhanCongPhieu}
                onSuaKeHoach={setKeHoachMuc} onRutTach={setRutTach} />
            </>
          )}
        </div>
      )}

      <LuiVeModal phanInId={chon} lenh={luiLenh} dichList={data?.dich_lui || []} show={show}
        onClose={() => setLuiLenh(null)} onDone={() => tai(chon, true)} />
      <MoLaiLuongModal phanInId={chon} maPhan={pin?.ma_phan} open={moLuong && !!chon} show={show}
        onClose={() => setMoLuong(false)} onDone={() => tai(chon, true)} />
      <HuyLeModal phanInId={chon} viec={huyLe} show={show} onClose={() => setHuyLe(null)} onDone={xongViec} />
      <PhanCongModal phanInId={chon} phieu={phanCongPhieu} users={users} toIns={toIns} show={show}
        onClose={() => setPhanCongPhieu(null)} onDone={xongViec} />
      <KeHoachModal phanInId={chon} muc={keHoachMuc} chuyen={chuyen} users={users} show={show}
        onClose={() => setKeHoachMuc(null)} onDone={xongViec} />
      <RutTachModal phanInId={chon} viec={rutTach} show={show} onClose={() => setRutTach(null)}
        onDone={() => { setRutTach(null); tai(chon, true); }} />
      <Modal open={!!huyPinModal} onClose={() => setHuyPinModal(null)} size="sm" title={`Hủy phần in — ${pin?.ma_phan || ''}`}
        footer={(
          <>
            <Button chiXemOk variant="secondary" onClick={() => setHuyPinModal(null)}>Đóng</Button>
            <Button variant="danger" loading={dangLuu} onClick={doHuyPin}>Hủy phần in</Button>
          </>
        )}>
        <p className="mb-3 text-sm text-ink-soft">
          Hủy cả phần in: mọi lệnh / phiếu / tem / đợt vải của nó bị HỦY (như tab Hủy phần in). Bị chặn khi tem đã qua KCS/OQC/giao —
          lùi về trạm trước. ERP gửi đợt mới thì phần in tự hiện lại; mở lại được ở chính trang này.
        </p>
        <Field label="Lý do" required>
          <Textarea rows={2} value={huyPinModal?.lyDo || ''} onChange={(e) => setHuyPinModal({ lyDo: e.target.value })} />
        </Field>
      </Modal>
      <ConfirmDialog open={xacNhanMoPin} title="Mở lại phần in"
        message={`Mở lại phần in ${pin?.ma_phan || ''}? Lệnh / tem / đợt vải bị hủy theo lần hủy phần in sẽ được khôi phục.`}
        confirmText="Mở lại" onClose={() => setXacNhanMoPin(false)} onConfirm={doMoPin} />

      {/* Modal đặt lại giai đoạn */}
      <Modal open={!!giaiDoanModal} onClose={() => setGiaiDoanModal(null)} size="md"
        title={`Đặt lại giai đoạn — ${giaiDoanModal?.dot?.ma_dot_vai || ''}`}
        footer={(
          <>
            <Button chiXemOk variant="secondary" onClick={() => setGiaiDoanModal(null)}>Đóng</Button>
            <Button variant="danger" loading={dangLuu} onClick={doDatGiaiDoan}>Xác nhận đặt lại</Button>
          </>
        )}
      >
        <div className="space-y-3">
          <div className="rounded-control bg-surface-muted px-3 py-2 text-sm text-ink-soft">
            Đang ở: <b className="text-ink">{giaiDoanModal?.dot?.giai_doan_ten || '—'}</b>
            {giaiDoanModal?.dot?.ma_lenh_san_xuat && <> · lệnh {giaiDoanModal.dot.ma_lenh_san_xuat} ({giaiDoanModal.dot.lenh_trang_thai})</>}
          </div>
          <Field label="Đưa về" required>
            <div className="space-y-2">
              {DICH_LIST.map((o) => (
                <label key={o.v} className="flex cursor-pointer items-start gap-2 rounded-control border border-line px-3 py-2 hover:bg-surface-muted">
                  <input type="radio" name="dich" className="mt-1" checked={giaiDoanModal?.dich === o.v}
                    onChange={() => setGiaiDoanModal({ ...giaiDoanModal, dich: o.v })} />
                  <span>
                    <span className="block text-sm font-medium text-ink">{o.ten}</span>
                    <span className="block text-xs text-ink-soft">{o.mo_ta}</span>
                  </span>
                </label>
              ))}
            </div>
          </Field>
          <Field label="Lý do" required hint="Bắt buộc — lưu vào nhật ký để truy vết">
            <Textarea rows={2} value={giaiDoanModal?.lyDo || ''}
              onChange={(e) => setGiaiDoanModal({ ...giaiDoanModal, lyDo: e.target.value })} />
          </Field>
          {Number(giaiDoanModal?.dot?.so_tem) > 0 && (
            <div className="rounded-control border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
              Lệnh này đã in {giaiDoanModal.dot.so_tem} tem — hệ thống sẽ CHẶN nếu tem đã qua KCS/Sửa/OQC/giao.
            </div>
          )}
        </div>
      </Modal>

      {/* Modal hủy đợt vải */}
      <Modal open={!!huyModal} onClose={() => setHuyModal(null)} size="sm"
        title={`Hủy đợt vải — ${huyModal?.dot?.ma_dot_vai || ''}`}
        footer={(
          <>
            <Button chiXemOk variant="secondary" onClick={() => setHuyModal(null)}>Đóng</Button>
            <Button variant="danger" loading={dangLuu} onClick={doHuyDot}>Hủy đợt vải</Button>
          </>
        )}
      >
        <p className="mb-3 text-sm text-ink-soft">
          Đợt vải sẽ bị ẩn khỏi hệ thống (xóa mềm). Đợt <b>đã release</b> sẽ bị chặn — hủy lệnh trước.
          Phần in và các đợt còn lại giữ nguyên; mở lại được ở chính trang này.
        </p>
        {huyModal?.dot?.lenh_id && (
          <p className="mb-3 rounded-control border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
            Đợt đang nằm trong lệnh {huyModal.dot.ma_lenh_san_xuat}. Lệnh còn đợt khác ⇒ dùng nút <b>"Rút / hủy đợt"</b> ở khối lệnh bên
            dưới (tích "Hủy luôn đợt vải"); đợt duy nhất của lệnh ⇒ <b>"Lùi về trạm… → Release 1"</b> (hủy lệnh) rồi mới hủy đợt.
          </p>
        )}
        <Field label="Lý do" required>
          <Textarea rows={2} value={huyModal?.lyDo || ''} onChange={(e) => setHuyModal({ ...huyModal, lyDo: e.target.value })} />
        </Field>
      </Modal>

      <ConfirmDialog
        open={!!xacNhanMo}
        title="Mở lại đợt vải"
        message={`Mở lại đợt ${xacNhanMo?.ma_dot_vai || ''}? Đợt sẽ quay lại dòng chảy ở trạng thái trước khi hủy.`}
        confirmText="Mở lại"
        onClose={() => setXacNhanMo(null)}
        onConfirm={doMoDot}
      />
      <Toast toast={toast} />
    </div>
  );
}
