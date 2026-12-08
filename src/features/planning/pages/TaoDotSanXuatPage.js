import { useEffect, useMemo, useState, useCallback } from 'react';
import Toolbar from '../../../components/common/Toolbar';
import Badge from '../../../components/common/Badge';
import Button from '../../../components/common/Button';
import Toast from '../../../components/common/Toast';
import Icon from '../../../components/common/Icon';
import { Field, Input } from '../../../components/common/controls';
import ChuyenPicker from '../../../components/common/ChuyenPicker';
import CanhBaoGiaCong from '../components/CanhBaoGiaCong';
import { laChuyenGiaCong, tenChuyen } from '../utils/chuyenGiaCong';
import TimeSelect from '../../../components/common/TimeSelect';
import ScanCollectModal from '../../../components/common/ScanCollectModal';
import LoaiDotVaiBadge from '../components/LoaiDotVaiBadge';
import ThoInField from '../components/ThoInField';
import DinhMucField, { chuanDinhMuc } from '../components/DinhMucField';
import ReleaseListModal from '../components/ReleaseListModal';
import useToast from '../../../hooks/useToast';
import taiHetTrang, { LIMIT_TAI_LON } from '../../../utils/taiHetTrang';
import useSocketReload from '../../../hooks/useSocketReload';
import usePermissions from '../../../hooks/usePermissions';
import { listRelease1Candidates, createDotSanXuat, listChuyen } from '../../../services/planningService';
import { listUserOptions } from '../../../services/userService';
import { fmtNum, fmtDate } from '../../../utils/format';
import CongDoanBadge from '../../../components/common/CongDoanBadge';
import { GD_IN, GD_EP, chuanGd, laEp, epChoLapSau, kiengCuaDong } from '../../../utils/luongSanXuat';

// Ngày mai (giờ máy) dạng YYYY-MM-DD — mặc định cho ô "Ngày kế hoạch".
const tomorrowStr = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
};

// Màn "GOM ĐỢT VẢI" (13/10/2026 đổi tên — trước là "Tạo đợt sản xuất"; route + tên file giữ nguyên): chọn nhiều đợt
// vải CÙNG PHẦN IN (code phần) để gộp, hoặc 1 đợt nhập một phần (tách), nhập SL từng đợt (≤ còn đưa), rồi Xác nhận
// → tạo 1 đợt SX (lenh_san_xuat) + so_luong junction. Có ô THỢ IN kế hoạch như Release 1 (13/10/2026).
// Gom nhiều PHẦN IN khác nhau (cùng màu) là việc của Gom set ở READY — KHÔNG làm ở đây.
export default function TaoDotSanXuatPage() {
  const { can } = usePermissions();
  const { toast, show } = useToast();
  const canRelease = can('RELEASE1');

  const [rows, setRows] = useState([]);
  const [chuyen, setChuyen] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [basket, setBasket] = useState([]); // [{ dot_vai_id, soLuong, ...row }]
  const [chuyenId, setChuyenId] = useState('');
  const [ngayKeHoach, setNgayKeHoach] = useState(tomorrowStr());
  const [gioBd, setGioBd] = useState('');
  const [gioKt, setGioKt] = useState('');
  const [dinhMuc, setDinhMuc] = useState(''); // định mức kế hoạch SP / giờ (mig 129)
  const [thoIn, setThoIn] = useState('');      // thợ in kế hoạch — chuỗi tên ngăn dấu phẩy (mig 111)
  const [users, setUsers] = useState([]);
  const [busy, setBusy] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [releaseOpen, setReleaseOpen] = useState(false);
  // Công đoạn đang soạn (mig 126): 'IN' (mặc định) | 'EP_UI' — phần ép ủi của phần in 2 công đoạn (in kiếng / in + ép).
  const [gd, setGdRaw] = useState(GD_IN);
  const setGd = (v) => { setGdRaw(v); setBasket([]); };

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      // ⚠⚠ `limit: 1000` cũ VÔ NGHĨA — `getPaging` cắt cứng còn 200 và không báo gì. Màn này gom giỏ
      //   bằng quét mã + lọc client nên thiếu dòng là quét không ra hàng (xem sự cố Test Run 19/08).
      const { items, total, thieu } = await taiHetTrang((p) => listRelease1Candidates({ search, ...p }), { limit: LIMIT_TAI_LON });
      setRows(items);
      if (thieu) show(`Chỉ tải được ${items.length}/${total} đợt vải — hãy thu hẹp bằng ô tìm kiếm`, 'error');
    } catch (e) {
      if (!silent) show(e.message || 'Lỗi tải', 'error');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [search, show]);

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);
  // Tự tải lại khi trạm trước xác nhận (tránh màn để lâu → dữ liệu cũ).
  // ⚠ Tải NGẦM khi có sự kiện realtime: `load(true)` bỏ qua `setLoading(true)` (bảng không bị
  // thay bằng spinner) và KHÔNG xóa dòng đang tích. Nhiều sự kiện trong 400ms gộp thành 1 lần tải.
  useSocketReload(['ready:confirmed', 'workflow:updated'], () => load(true));
  useEffect(() => { listChuyen().then((r) => setChuyen(r.data || [])).catch(() => {}); }, []);
  useEffect(() => { listUserOptions({ limit: 500 }).then((r) => setUsers(r.data || [])).catch(() => {}); }, []);

  // Chỉ dòng của công đoạn đang soạn (dòng ép ủi có cùng `dot_vai_id` với dòng in).
  const rowsGd = useMemo(() => rows.filter((r) => chuanGd(r.giai_doan) === gd), [rows, gd]);
  const soDongEp = useMemo(() => rows.filter(laEp).length, [rows]);
  const basketIds = useMemo(() => new Set(basket.map((b) => b.dot_vai_id)), [basket]);
  const basketPin = basket.length ? basket[0].phan_in_id : null;

  // Đợt bên trái: chưa trong giỏ; nếu giỏ đã có phần in → CHỈ cho thêm đợt CÙNG PHẦN IN (code phần).
  const leftRows = rowsGd.filter((r) => !basketIds.has(r.dot_vai_id));

  const MIXED_MSG = 'Chỉ gộp các đợt vải CÙNG PHẦN IN (code phần). Muốn gom nhiều phần in cùng màu → dùng Gom set ở READY.';
  const addToBasket = (r) => {
    if (epChoLapSau(r)) { show('Phần ép ủi chỉ lập kế hoạch được khi đợt vải đã Ready', 'error'); return; }
    if (basketPin && r.phan_in_id !== basketPin) {
      show(MIXED_MSG, 'error');
      return;
    }
    setBasket((b) => [...b, { ...r, soLuong: r.con_release }]);
  };
  const removeFromBasket = (id) => setBasket((b) => b.filter((x) => x.dot_vai_id !== id));
  const setQty = (id, v) => setBasket((b) => b.map((x) => x.dot_vai_id === id ? { ...x, soLuong: v } : x));

  // Quét / tích: bật-tắt 1 đợt trong giỏ. Quét CODE PHẦN (QR) hoặc BARCODE → matchMultiple thêm HẾT
  // đợt vải của phần in đó (nhiều đợt → hiện nhiều đợt). Ràng buộc CÙNG PHẦN IN giữ ở addToBasket.
  const toggleBasket = (r) => {
    if (basketIds.has(r.dot_vai_id)) removeFromBasket(r.dot_vai_id);
    else addToBasket(r);
  };

  const tongSL = basket.reduce((s, b) => s + (Number(b.soLuong) || 0), 0);
  const hanList = basket.map((b) => b.han_giao_hang).filter(Boolean);
  const hanMin = hanList.length ? hanList.reduce((m, h) => (new Date(h) < new Date(m) ? h : m)) : null;
  const lechHan = new Set(hanList.map((h) => new Date(h).toDateString())).size > 1;
  const overRow = basket.find((b) => (Number(b.soLuong) || 0) > b.con_release || (Number(b.soLuong) || 0) <= 0);

  const submit = async () => {
    if (basket.length === 0) { show('Chọn ít nhất một đợt vải', 'error'); return; }
    if (!chuyenId) { show('Chọn chuyền sản xuất', 'error'); return; }
    if (overRow) { show(`SL đợt ${overRow.ma_dot_vai} không hợp lệ (0 < SL ≤ ${overRow.con_release})`, 'error'); return; }
    // Giờ BD/KT (HH:MM) ghép với ngày kế hoạch → timestamp (giờ máy). Bỏ trống nếu chưa chọn ngày/giờ.
    const mkTs = (gio) => (ngayKeHoach && gio ? `${ngayKeHoach}T${gio}:00` : null);
    setBusy(true);
    try {
      const res = await createDotSanXuat({
        items: basket.map((b) => ({ dotVaiId: b.dot_vai_id, soLuong: Number(b.soLuong) })),
        chuyenId, ngayKeHoach: ngayKeHoach || null,
        tgBdKh: mkTs(gioBd), tgKtKh: mkTs(gioKt), thoIn: thoIn || null, dinhMuc: chuanDinhMuc(dinhMuc), giaiDoan: gd,
      });
      const skip = res.data?.skipped_test;
      const chuaLuuTho = res.data?.tho_in_chua_luu ? ' · CHƯA lưu thợ in (hệ thống chưa cập nhật cơ sở dữ liệu)' : '';
      if (res.data?.chi_tam) show(`${gd === GD_EP ? 'Phần ép ủi' : 'Phần in'} chưa Ready → đã lưu Kế hoạch tạm (${res.data.ke_hoach_tam_count || 0} đợt). Xác nhận lại ở màn Kế hoạch tạm khi Ready xong.${chuaLuuTho}`, chuaLuuTho ? 'error' : 'success');
      else {
        // Logo + phần ép ủi (11/11/2026) vào thẳng Chờ chạy — BE `luongSanXuat.boQuaTestRun`.
        const nhanTao = `Đã gom đợt vải thành 1 đợt sản xuất${gd === GD_EP ? ' ÉP ỦI' : ''}`;
        const sau = res.data?.gia_cong ? 'vào Kế hoạch › Gia công'
          : skip ? `${gd === GD_EP ? '' : 'hàng Logo '}vào thẳng Chờ chạy (không qua Test Run)` : 'chờ Test Run';
        show(`${nhanTao} — ${sau}${chuaLuuTho}`, chuaLuuTho ? 'error' : 'success');
      }
      setBasket([]); setChuyenId(''); setNgayKeHoach(tomorrowStr()); setGioBd(''); setGioKt(''); setThoIn(''); setDinhMuc('');
      load();
    } catch (e) {
      show(e.message || 'Gom đợt vải thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <Toolbar title="Gom đợt vải" subtitle="Gộp nhiều đợt vải CÙNG PHẦN IN (code phần) / tách một đợt, nhập SL từng đợt rồi đưa xuống sản xuất. (Gom nhiều phần in cùng màu → Gom set ở READY.)">
        <Button chiXemOk variant="secondary" icon="list" onClick={() => setReleaseOpen(true)}>Danh sách release</Button>
        <div className="relative w-full sm:w-64">
          <Icon name="search" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
          <input value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm code phần, mã hàng, màu/kích..."
            className="h-10 w-full rounded-control border border-line pl-9 pr-3 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/10" />
        </div>
        <Button variant="secondary" icon="scan-line" onClick={() => setScanOpen(true)}>Quét / tích mã</Button>
        {/* Mig 126: chỉ hiện khi có phần in 2 công đoạn — đổi công đoạn là làm trống giỏ. */}
        {soDongEp > 0 && (
          <span className="inline-flex rounded-full border border-line bg-surface p-0.5 text-xs font-semibold">
            {[[GD_IN, 'Phần in'], [GD_EP, `Phần ép ủi (${soDongEp})`]].map(([v, t]) => (
              <button key={v} type="button" onClick={() => setGd(v)}
                className={`rounded-full px-3 py-1.5 ${gd === v ? (v === GD_EP ? 'bg-orange-500 text-white' : 'bg-primary text-white') : 'text-ink-soft'}`}>{t}</button>
            ))}
          </span>
        )}
        <Badge tone="info">{leftRows.length} đợt vải</Badge>
      </Toolbar>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* TRÁI: đợt vải đủ điều kiện */}
        <div className="rounded-card border border-line bg-surface p-3">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-ink-soft">
            Đợt vải đủ điều kiện{basketPin ? ` · lọc phần in "${basket[0].ma_phan}"` : ''}
          </h3>
          {loading ? (
            <div className="py-10 text-center text-ink-soft">Đang tải...</div>
          ) : leftRows.length === 0 ? (
            <div className="py-10 text-center text-ink-soft">Không còn đợt vải phù hợp</div>
          ) : (
            <div className="max-h-[calc(100vh-15rem)] space-y-1.5 overflow-auto">
              {leftRows.map((r) => {
                const disabled = (basketPin && r.phan_in_id !== basketPin) || epChoLapSau(r);
                return (
                  <button key={r.dot_vai_id} type="button" disabled={disabled} onClick={() => addToBasket(r)}
                    className={`flex w-full items-start justify-between gap-2 rounded-control border px-3 py-2 text-left text-sm ${disabled ? 'cursor-not-allowed border-line opacity-40' : 'border-line hover:border-primary hover:bg-primary/5'}`}>
                    <div className="min-w-0 leading-tight">
                      {/* Hàng 1: code phần · khách hàng · đơn hàng */}
                      <div className="truncate font-medium text-ink">
                        {r.ma_phan} · <span className="font-normal text-ink-soft">{r.ten_khach_hang}</span> · <span className="font-normal text-ink-soft">{r.ma_don_hang}</span>
                      </div>
                      {/* Badge công đoạn DƯỚI code phần (14/11/2026) */}
                      <CongDoanBadge luong={r.luong_sx} gd={r.giai_doan} pa={r.phuong_an_in} kieng={kiengCuaDong(r)} hienLogo />
                      {/* Hàng 2: mã hàng · tính chất in */}
                      <div className="truncate text-xs text-ink-soft">
                        {r.ma_hang}{r.tinh_chat_in ? <> · <span className="text-ink">{r.tinh_chat_in}</span></> : null}
                      </div>
                      {/* Hàng 3: màu vải · kích vải · kích phim · loại đợt vải · hạn giao */}
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-ink-soft">
                        <span>{[r.mau_vai, r.kich_vai, r.kich_phim].filter(Boolean).join(' · ') || '—'}</span>
                        <LoaiDotVaiBadge value={r.loai_dot_vai} />
                        {/* Nhà gia công (ERP NGC, mig 072) — theo đợt nhận vải. */}
                        {r.nha_gia_cong ? <Badge tone="default">NGC {r.nha_gia_cong}</Badge> : null}
                        {r.qc_done ? <Badge tone="success">Đã Ready</Badge> : <Badge tone="warning">Chờ Ready</Badge>}
                        {r.han_giao_hang ? <span>· hạn {fmtDate(r.han_giao_hang)}</span> : null}
                      </div>
                    </div>
                    {/* Góc phải: SLĐH / còn (+ SL nhận nếu đã tách đợt) */}
                    <div className="shrink-0 text-right text-xs leading-tight">
                      <div className="tabular-nums text-ink">ĐH {fmtNum(r.so_luong_don_hang)} / còn <b className="text-primary">{fmtNum(r.con_release)}</b></div>
                      {r.da_release > 0 && <div className="tabular-nums text-ink-soft">nhận {fmtNum(r.so_luong_vai_ve)}</div>}
                      <Icon name="plus" className="ml-auto mt-1 h-4 w-4 text-primary" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* PHẢI: giỏ soạn đợt sản xuất */}
        <div className="rounded-card border border-line bg-surface p-3">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-ink-soft">Đợt sản xuất{gd === GD_EP ? ' ÉP ỦI' : ''} đang soạn ({basket.length})</h3>
          {basket.length === 0 ? (
            <div className="py-10 text-center text-ink-soft">Bấm đợt vải bên trái để thêm vào</div>
          ) : (
            <div className="space-y-1.5">
              {basket.map((b) => {
                const over = (Number(b.soLuong) || 0) > b.con_release || (Number(b.soLuong) || 0) <= 0;
                return (
                  <div key={b.dot_vai_id} className="flex items-center gap-2 rounded-control border border-line px-3 py-2 text-sm">
                    <div className="min-w-0 flex-1 leading-tight">
                      <div className="truncate font-medium text-ink">{b.ma_phan} · <span className="font-normal text-ink-soft">{b.ten_khach_hang}</span> · <span className="font-normal text-ink-soft">{b.ma_don_hang}</span></div>
                      {/* Hàng 2: mã hàng · tính chất in */}
                      <div className="truncate text-xs text-ink-soft">
                        {b.ma_hang}{b.tinh_chat_in ? <> · <span className="text-ink">{b.tinh_chat_in}</span></> : null}
                      </div>
                      <div className="truncate text-xs text-ink-soft">{[b.mau_vai, b.kich_vai, b.kich_phim].filter(Boolean).join(' · ') || '—'}{b.loai_dot_vai ? ` · ${b.loai_dot_vai}` : ''}{b.han_giao_hang ? ` · hạn ${fmtDate(b.han_giao_hang)}` : ''} · còn đưa {fmtNum(b.con_release)}</div>
                    </div>
                    <Input type="number" value={b.soLuong} onChange={(e) => setQty(b.dot_vai_id, e.target.value)}
                      className={`!w-24 shrink-0 text-right ${over ? 'border-danger' : ''}`} />
                    <button type="button" onClick={() => removeFromBasket(b.dot_vai_id)} className="text-ink-soft hover:text-danger">
                      <Icon name="x" className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-3 space-y-3 border-t border-line pt-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-ink-soft">Tổng SL đưa vào</span>
              <b className="tabular-nums text-ink">{fmtNum(tongSL)}</b>
            </div>
            {hanMin && (
              <div className="flex items-center justify-between text-sm">
                <span className="text-ink-soft">Hạn giao đợt SX (sớm nhất)</span>
                <b className="text-ink">{fmtDate(hanMin)}</b>
              </div>
            )}
            {lechHan && (
              <div className="rounded-control border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
                ⚠ Các đợt LỆCH hạn giao — đợt sản xuất sẽ bị siết theo hạn sớm nhất ({fmtDate(hanMin)}).
              </div>
            )}
            <Field label="Chuyền sản xuất" required>
              <ChuyenPicker chuyen={chuyen} value={chuyenId} onChange={setChuyenId} />
            </Field>
            {laChuyenGiaCong(chuyen, chuyenId) && (
              <CanhBaoGiaCong tenChuyen={tenChuyen(chuyen, chuyenId)}>
                Đợt sản xuất tạo ra sẽ vào ngay <b>Kế hoạch › Gia công</b> (gửi nhà gia công — không qua Test Run / Sản xuất).
              </CanhBaoGiaCong>
            )}
            <Field label="Ngày kế hoạch (tùy chọn)">
              <Input type="date" value={ngayKeHoach} onChange={(e) => setNgayKeHoach(e.target.value)} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Giờ bắt đầu (tùy chọn)">
                <TimeSelect value={gioBd} onChange={setGioBd} />
              </Field>
              <Field label="Giờ kết thúc (tùy chọn)">
                <TimeSelect value={gioKt} onChange={setGioKt} />
              </Field>
            </div>
            <ThoInField value={thoIn} onChange={setThoIn} users={users} label="Thợ in (tùy chọn)" />
            <DinhMucField value={dinhMuc} onChange={setDinhMuc} label="Định mức SP / giờ (tùy chọn)" />
            <Button className="w-full" onClick={submit} loading={busy}
              disabled={!canRelease || basket.length === 0 || !chuyenId || !!overRow}>
              Xác nhận &amp; đưa xuống sản xuất
            </Button>
          </div>
        </div>
      </div>

      <ScanCollectModal
        open={scanOpen}
        onClose={() => setScanOpen(false)}
        title="Quét / tích mã — Gom đợt vải"
        help="Chọn QR (code phần) hoặc Mã vạch ở trên rồi đưa vào khung camera. 1 code phần → thêm HẾT đợt vải của phần in đó vào đợt đang soạn (chỉ CÙNG phần in)."
        rows={rowsGd}
        getId={(r) => r.dot_vai_id}
        getCodes={(r) => [r.ma_phan]}
        getBarcodes={(r) => [r.barcode]}
        matchMultiple
        isSelected={(r) => basketIds.has(r.dot_vai_id)}
        onToggle={toggleBasket}
        primaryLabel={(r) => r.ma_phan || r.barcode || '—'}
        secondaryLabel={(r) => [r.ma_dot_vai, r.ten_khach_hang, r.mau_vai, r.kich_vai].filter(Boolean).join(' · ')}
      />
      <ReleaseListModal open={releaseOpen} onClose={() => setReleaseOpen(false)} />
      <Toast toast={toast} />
    </div>
  );
}
