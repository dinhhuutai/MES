import { useCallback, useEffect, useState } from 'react';
import SidePanel from '../../../components/common/SidePanel';
import Badge from '../../../components/common/Badge';
import Spinner from '../../../components/common/Spinner';
import Icon from '../../../components/common/Icon';
import PhuongAnInBadge from '../../../components/common/PhuongAnInBadge';
import TinhChatInCell from '../../../components/common/TinhChatInCell';
import TraVeGnNote from '../../../components/common/TraVeGnNote';
import HanhTrinhGiaCong from '../../../components/common/HanhTrinhGiaCong';
import Button from '../../../components/common/Button';
import Modal from '../../../components/common/Modal';
import { Field, Textarea } from '../../../components/common/controls';
import { getPhanIn } from '../../../services/orderService';
import { getReplanDetail, suaKeHoachTuDsRelease, listChuyen, huyKeHoachGop, huyKeHoachDsRelease } from '../../../services/planningService';
import { listUserOptions } from '../../../services/userService';
import usePermissions from '../../../hooks/usePermissions';
import { KeHoachModal } from '../../system/components/QuanTriToanCanh';
import { fmtNum, fmtDate, fmtDateTime, ngayLocalISO } from '../../../utils/format';
import { hienDsMa } from '../../../utils/maPhanIn';
import { nhanChayChung } from '../utils/gopDongRelease';
import { chuanGd, GD_EP, GD_IN } from '../../../utils/luongSanXuat';
import SuaKeHoachGocModal from './SuaKeHoachGocModal';

// Hàm MỨC MODULE (ổn định) cho `KeHoachModal` — nằm trong deps effect của modal.
const xemKeHoachDs = (lenhId) => getReplanDetail(lenhId);
const suaKeHoachDs = (lenhId, body) => suaKeHoachTuDsRelease(lenhId, body);

// ─────────────────────────────────────────────────────────────────────────────
// TRA CỨU 1 PHẦN IN TỪ "DANH SÁCH RELEASE" — trả lời đúng câu người dùng hay bị hỏi:
// *"Kế hoạch release ngày 15/08 có 51 phần, mà Release 2 chỉ còn 4, Test Run 29 — sao không khớp?"*
//
// ⚠⚠ KHÔNG KHỚP LÀ ĐÚNG BẢN CHẤT, không phải lỗi: danh sách release là ẢNH CHỤP lúc RELEASE, còn
// Release 2 / Test Run là chỗ hàng ĐANG ĐỨNG **bây giờ**. Sau khi release, mỗi phần in tự chạy tiếp
// (Test Run → Release 2 → Sản xuất → …) nên tổng ở 2 màn kia luôn NHỎ HƠN. Panel này cho thấy từng
// phần in giờ đang ở đâu ⇒ tự cộng lại đối chiếu được, khỏi phải đi hỏi.
//
// ⚠ Giai đoạn hiển thị lấy từ `giai_doan_ten` do BACKEND tính bằng CHÍNH `dominantStageScalar` mà
//   dashboard + màn Đơn hàng dùng ⇒ không bao giờ ra 2 con số đá nhau.
// ─────────────────────────────────────────────────────────────────────────────

const fmtDt = (t) => (t ? new Date(t).toLocaleString('vi-VN') : '—');
// Luật ngày Danh sách release (06/12/2026, gương BE `planning.service kiemChuaQuaNgayKh`): Sửa kế hoạch gốc · Hủy kế hoạch chỉ khi
//   hôm nay CHƯA QUA ngày kế hoạch của dòng.
const quaNgayKh = (ngayKh) => !!ngayKh && ngayLocalISO(new Date()) > ngayLocalISO(ngayKh);
const LENH_CHUA_CHAY = ['RELEASE_1', 'RELEASE_2', 'GIA_CONG'];

function Dong({ label, children, title }) {
  return (
    <div className="min-w-0" title={title}>
      <div className="text-xs text-ink-soft">{label}</div>
      <div className="truncate text-sm text-ink">{children ?? '—'}</div>
    </div>
  );
}

// ĐÃ LÊN KẾ HOẠCH TỔNG (11/12/2026, người dùng: "hiện thêm đã lên kế hoạch tổng số lượng bao nhiêu"): Σ SL release
//   (`lenh_sx_dot_vai.so_luong`) của MỌI lệnh còn sống của phần in — bỏ lệnh HỦY, lệnh in lại, đợt đã gộp / hủy. Phần in 2 công
//   đoạn tách theo công đoạn (mỗi công đoạn release riêng tối đa 1 × SL vải ⇒ cộng chung là đếm đôi). Nguồn = hành trình đã tải.
const TEN_GD = { [GD_IN]: 'In', [GD_EP]: 'Ép / Logo' };
function tongKeHoach(journeys) {
  const nhom = new Map();
  (journeys || []).forEach((j) => {
    if (j.la_in_lai || j.trang_thai === 'HUY') return;
    const sl = (j.dot_vai || []).filter((d) => !['DA_GOP', 'DA_HUY'].includes(d.trang_thai_dot))
      .reduce((s, d) => s + (Number(d.so_luong) || 0), 0);
    const k = chuanGd(j.giai_doan) || GD_IN;
    const x = nhom.get(k) || { sl: 0, lenh: [] };
    x.sl += sl;
    x.lenh.push(`${j.ma_lenh_san_xuat}${j.ngay_ke_hoach ? ` (${fmtDate(j.ngay_ke_hoach)})` : ''}: ${fmtNum(sl)}`);
    nhom.set(k, x);
  });
  return [...nhom.entries()].map(([gd, x]) => ({ gd, ten: TEN_GD[gd] || gd, ...x }));
}

// 1 trạm trong hành trình: tên trạm + các mốc xác nhận (người + giờ) + số lượng nếu có.
function TramNode({ t }) {
  const cl = t.checklists || [];
  return (
    <li className="relative pl-5">
      <span className="absolute left-0 top-1.5 h-2.5 w-2.5 rounded-full bg-primary" />
      <span className="absolute left-[4.5px] top-4 h-full w-px bg-line" aria-hidden="true" />
      <div className="pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-ink">{t.ten_tram || t.ma_tram}</span>
          {t.so_luong != null && <Badge tone="default">SL {fmtNum(t.so_luong)}</Badge>}
        </div>
        {t.tg && <div className="text-xs text-ink-soft">{fmtDt(t.tg)}{t.nguoi ? ` · ${t.nguoi}` : ''}</div>}
        {cl.length > 0 && (
          <ul className="mt-1 space-y-0.5">
            {cl.map((c, i) => (
              <li key={`${c.ma_checkpoint}-${i}`} className="text-xs text-ink-soft">
                <span className="text-ink">{c.ten_checkpoint || c.ma_checkpoint}</span>
                {c.gia_tri_text ? ` (${c.gia_tri_text})` : ''}
                {c.tg ? ` · ${fmtDt(c.tg)}` : ''}
                {c.nguoi ? ` · ${c.nguoi}` : ''}
              </li>
            ))}
          </ul>
        )}
        {(t.bo_test_run || []).map((b, i) => (
          <div key={`bt-${i}`} className="mt-1 text-xs text-ink-soft">
            <Badge tone="warning">Không test run</Badge> {fmtDt(b.tg)}{b.nguoi ? ` · ${b.nguoi}` : ''}
            {b.tu_lenh ? ` · lệnh ${b.tu_lenh} cộng vào lệnh đang chạy` : ''}
            <div className="text-ink">Lý do: {b.ly_do || '(không ghi — trước 27/10/2026)'}</div>
          </div>
        ))}
      </div>
    </li>
  );
}

export default function PhanInTraCuuPanel({ open, onClose, row, show, onDaSuaKeHoach }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loi, setLoi] = useState('');
  // SỬA KẾ HOẠCH LỆNH (28/10/2026, người dùng: "bấm vào 1 phần in hiện sidebar thì cho sửa thông tin kế hoạch luôn, có gửi
  //   ERP — hủy cái cũ rồi gửi cái mới") — dùng lại modal của Quản trị phần in; BE gọi CHÍNH Lập lại kế hoạch.
  const { can, permissions } = usePermissions();
  // Dòng KẾ HOẠCH GỐC của lệnh đã bị Sản xuất gộp (`ma_lenh_chay`) — lệnh đó đã HỦY, kế hoạch nằm trong lệnh đang chạy
  //   ⇒ không sửa ở dòng này (sửa ở dòng của lệnh đang chạy, SL trong ô là TỔNG cả phần chạy chung).
  const laKhGop = !!row?.ma_lenh_chay;
  const coSuaKh = !!show && can('RELEASE1', 'RELEASE2') && !!row?.lenh_id && row?.lenh_trang_thai !== 'HUY' && !laKhGop;
  // HỦY KẾ HOẠCH GIỮ SẢN XUẤT (02/12/2026, người dùng: "vẫn giữ đợt sản xuất, chỉ hủy kế hoạch thôi"): dòng kế hoạch gốc đã gộp vào
  //   lệnh đang chạy ⇒ hủy dòng kế hoạch của ngày này; lệnh đang chạy giữ nguyên SL / tem / tiến độ (BE `huyKeHoachGop`).
  const coHuyKhGop = !!show && laKhGop && can('RELEASE1', 'RELEASE2') && !!row?.lenh_id;
  // HỦY KẾ HOẠCH dòng thường (06/12/2026): lệnh chưa vào sản xuất ⇒ về Release 1 (BE `huyKeHoachDsRelease`, báo ERP hủy kế hoạch).
  const coHuyKhThuong = coSuaKh && LENH_CHUA_CHAY.includes(row?.lenh_trang_thai);
  const quaNgay = quaNgayKh(row?.ngay_ke_hoach);
  const lyDoQuaNgay = `Đã qua ngày kế hoạch ${fmtDate(row?.ngay_ke_hoach)} — chỉ sửa / hủy kế hoạch khi chưa qua ngày kế hoạch`;
  // ADMIN hủy kế hoạch được cả khi đã qua ngày (22/12/2026, gương BE `kiemChuaQuaNgayKh boQuaNgay`) — Sửa vẫn chặn.
  const laAdmin = permissions.includes('*');
  const khoaHuy = quaNgay && !laAdmin;
  const ghiChuQuaNgay = laAdmin
    ? `Đã qua ngày kế hoạch ${fmtDate(row?.ngay_ke_hoach)} — chỉ admin còn hủy được kế hoạch`
    : lyDoQuaNgay;
  const [suaGoc, setSuaGoc] = useState(false);
  const [huyKh, setHuyKh] = useState(null); // { lyDo, kieu: 'GOP' | 'THUONG' } | null
  const [dangHuy, setDangHuy] = useState(false);
  const doHuyKhGop = async () => {
    if (!huyKh || !huyKh.lyDo.trim()) return;
    setDangHuy(true);
    try {
      if (huyKh.kieu === 'THUONG') {
        await huyKeHoachDsRelease(row.lenh_id, huyKh.lyDo.trim());
        show(`Đã hủy kế hoạch ${row.ma_lenh_san_xuat} (${fmtDate(row.ngay_ke_hoach)}) — đợt vải về Release 1`);
      } else {
        await huyKeHoachGop(row.lenh_id, huyKh.lyDo.trim());
        show(`Đã hủy kế hoạch ${row.ma_lenh_san_xuat} (${fmtDate(row.ngay_ke_hoach)}) — lệnh ${row.ma_lenh_chay} vẫn chạy nguyên số`);
      }
      setHuyKh(null);
      if (onDaSuaKeHoach) onDaSuaKeHoach();
    } catch (e) {
      show(e.message || 'Hủy kế hoạch thất bại', 'error');
    } finally { setDangHuy(false); }
  };
  const chayChung = row ? nhanChayChung(row) : '';
  const [keHoachMuc, setKeHoachMuc] = useState(null);
  const [dsChuyen, setDsChuyen] = useState([]);
  const [users, setUsers] = useState([]);
  const taiDanhMuc = () => {
    if (!dsChuyen.length) listChuyen().then((r) => setDsChuyen(r.data || [])).catch(() => setDsChuyen([]));
    if (!users.length) listUserOptions({ limit: 500 }).then((r) => setUsers(r.data || [])).catch(() => {});
  };
  const moSuaKeHoach = () => {
    taiDanhMuc();
    setKeHoachMuc({ kieu: 'LENH', lenh: { id: row.lenh_id, ma_lenh_san_xuat: row.ma_lenh_san_xuat } });
  };

  const load = useCallback(async () => {
    if (!open || !row?.phan_in_id) return;
    setLoading(true); setLoi(''); setData(null);
    try {
      const res = await getPhanIn(row.phan_in_id);
      setData(res.data);
    } catch (e) {
      // ⚠ Không ném ra ngoài: thiếu quyền ORDER_VIEW thì vẫn phải xem được thông tin của DÒNG
      //   (đã có sẵn từ danh sách release), chỉ mất phần hành trình.
      setLoi(e.message || 'Không tải được hành trình');
    } finally { setLoading(false); }
  }, [open, row]);
  useEffect(() => { load(); }, [load]);

  const tl = data?.timeline || {};
  const journeys = tl.journeys || [];
  const keHoach = tongKeHoach(journeys);
  const nhanKeHoach = loading ? '…' : !data ? '—'
    : keHoach.length === 0 ? '0'
      : keHoach.length === 1 ? `${fmtNum(keHoach[0].sl)} · ${keHoach[0].lenh.length} lệnh`
        : keHoach.map((x) => `${x.ten} ${fmtNum(x.sl)}`).join(' · ');
  const giaiThichKeHoach = keHoach.length
    ? `Tổng SL release của mọi lệnh còn sống (không tính lệnh hủy / in lại):\n${keHoach.map((x) => `${keHoach.length > 1 ? `${x.ten}: ` : ''}${x.lenh.join(' · ')}`).join('\n')}`
    : undefined;

  return (
    <SidePanel open={open} onClose={onClose} width="max-w-3xl"
      title={row ? `${row.ma_phan || 'Phần in'}` : 'Phần in'}
      subtitle={row ? `${row.ten_khach_hang || ''} · ${row.ma_don_hang || ''} · ${row.ma_hang || ''}` : ''}>
      {!row ? null : (
        <div className="space-y-4">
          {/* GIAI ĐOẠN HIỆN TẠI — câu trả lời chính, để ngay đầu panel. */}
          <div className="rounded-card border border-primary/30 bg-primary-wash px-4 py-3">
            <div className="text-xs text-ink-soft">Checkpoint hiện tại của phần in</div>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <span className="text-lg font-semibold text-primary">{row.giai_doan_ten || '—'}</span>
              {row.lenh_trang_thai && <Badge tone="info">Lệnh: {row.lenh_trang_thai}</Badge>}
            </div>
            <p className="mt-1.5 text-xs text-ink-soft">
              Đây là chỗ hàng đang đứng <b>bây giờ</b>. Danh sách release là ảnh chụp lúc release nên
              tổng ở Test Run / Release 2 luôn nhỏ hơn — phần đã chạy tiếp không còn nằm ở đó nữa.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
            <Dong label="Đợt sản xuất">{row.ma_lenh_chay ? `${row.ma_lenh_san_xuat} → chạy trong ${row.ma_lenh_chay}` : row.ma_lenh_san_xuat}</Dong>
            <Dong label="Chuyền">{row.ten_chuyen}</Dong>
            <Dong label="Ngày kế hoạch">{fmtDate(row.ngay_ke_hoach)}</Dong>
            <Dong label="Code phần">{row.ma_phan}</Dong>
            <Dong label="Màu vải">{row.mau_vai}</Dong>
            <Dong label="Kích (vải/phim)">{[row.kich_vai, row.kich_phim].filter(Boolean).join(' · ')}</Dong>
            <Dong label="SL release (phần này)">{fmtNum(row.sl_release_phan)}</Dong>
            <Dong label="Đã lên kế hoạch (tổng)" title={giaiThichKeHoach}>
              <span className="font-semibold text-primary">{nhanKeHoach}</span>
            </Dong>
            <Dong label="SL nhận vải">{fmtNum(row.slnv)}</Dong>
            <Dong label="SL đơn hàng">{fmtNum(row.so_luong_don_hang)}</Dong>
            <Dong label="Người release">{row.owner}</Dong>
            <Dong label="Giờ release">{fmtDt(row.created_date)}</Dong>
            <Dong label="Loại chuyền">{row.ten_loai_chuyen}</Dong>
            <Dong label="Giờ KH">{[row.tg_bd_kh, row.tg_kt_kh].some(Boolean)
              ? `${row.tg_bd_kh ? new Date(row.tg_bd_kh).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '—'} → ${row.tg_kt_kh ? new Date(row.tg_kt_kh).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '—'}`
              : '—'}</Dong>
          </div>
          {row.phan_in_id && (
            <a href={`/don-hang/lich-su-phan-in?id=${row.phan_in_id}`} target="_blank" rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
              <Icon name="history" size={14} /> Xem toàn bộ lịch sử thao tác của phần in
            </a>
          )}
          {chayChung && (
            <p className="rounded-control border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
              {chayChung}.
              {laKhGop
                ? ` Đây là kế hoạch gốc của ${row.ma_lenh_san_xuat} — sửa ở đây chỉ đổi ngày / giờ / chuyền / thợ in / định mức của dòng này; SL và lệnh đang chạy sửa ở dòng của lệnh ${row.ma_lenh_chay}.`
                : ' Sửa kế hoạch ở đây là sửa CẢ lệnh (SL release trong ô = tổng các phần chạy chung).'}
            </p>
          )}
          {coHuyKhGop && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line px-3 py-2">
              <span className="text-xs text-ink-soft">
                Kế hoạch gốc ngày {fmtDate(row.ngay_ke_hoach)} của {row.ma_lenh_san_xuat} ({fmtNum(row.sl_release_phan)}) — lệnh
                {' '}{row.ma_lenh_chay} vẫn chạy giữ nguyên số lượng, tem, tiến độ.
                {quaNgay && <span className="block text-warning">{ghiChuQuaNgay}</span>}
              </span>
              <span className="inline-flex flex-wrap gap-2">
                <Button variant="secondary" icon="edit" disabled={quaNgay} title={quaNgay ? lyDoQuaNgay : undefined}
                  onClick={() => { taiDanhMuc(); setSuaGoc(true); }}>Sửa kế hoạch gốc</Button>
                <Button variant="secondary" icon="x" disabled={khoaHuy} title={khoaHuy ? lyDoQuaNgay : undefined}
                  onClick={() => setHuyKh({ lyDo: '', kieu: 'GOP' })}>Hủy kế hoạch (giữ sản xuất)</Button>
              </span>
            </div>
          )}
          {coSuaKh && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line px-3 py-2">
              <span className="text-xs text-ink-soft">
                Sửa chuyền · ngày · giờ · SL release · thợ in kế hoạch của lệnh {row.ma_lenh_san_xuat} — lưu xong hệ thống hủy kế hoạch cũ bên ERP rồi gửi kế hoạch mới.
                {coHuyKhThuong && ' Hủy kế hoạch = lệnh chưa chạy bị hủy, đợt vải về Release 1.'}
                {coHuyKhThuong && quaNgay && <span className="block text-warning">{ghiChuQuaNgay}</span>}
              </span>
              <span className="inline-flex flex-wrap gap-2">
                <Button variant="secondary" icon="edit" onClick={moSuaKeHoach}>Sửa kế hoạch</Button>
                {coHuyKhThuong && (
                  <Button variant="danger" icon="x" disabled={khoaHuy} title={khoaHuy ? lyDoQuaNgay : undefined}
                    onClick={() => setHuyKh({ lyDo: '', kieu: 'THUONG' })}>Hủy kế hoạch</Button>
                )}
              </span>
            </div>
          )}

          {data && (
            <div className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-line pt-3 sm:grid-cols-3">
              <Dong label="Tính chất in"><TinhChatInCell value={data.tinh_chat_in} /></Dong>
              {/* PA theo CÔNG ĐOẠN của lệnh dòng này (BE `docDongRelease` — lệnh ép ủi ⇒ Ép / Logo); BE cũ ⇒ PA HSKT phần in. */}
              <Dong label="Phương án in"><PhuongAnInBadge value={row.phuong_an_in ?? data.phuong_an_in} /></Dong>
              <Dong label="Barcode TDTHĐH">{hienDsMa(data.barcode_phan_in, '')}</Dong>
            </div>
          )}

          {/* HÀNH TRÌNH — mỗi đợt SX 1 nhánh, đầu nhánh là READY của chính chu kỳ đó. */}
          <div className="border-t border-line pt-3">
            <h4 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-ink">
              <Icon name="history" size={15} /> Hành trình phần in
            </h4>
            {!loading && !loi && <TraVeGnNote list={tl.tra_ve_gn} />}
            {loading ? (
              <div className="flex justify-center py-8"><Spinner size={24} /></div>
            ) : loi ? (
              <p className="rounded-control border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-700">
                {loi}
              </p>
            ) : !data ? null : (
              <div className="space-y-4">
                {tl.ready && journeys.length === 0 && (
                  <ul className="space-y-0"><TramNode t={tl.ready} /></ul>
                )}
                {journeys.map((j, ji) => (
                  <div key={j.lenh_id || ji} className="rounded-card border border-line p-3">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <Badge tone="info">Đợt SX {ji + 1}/{journeys.length}</Badge>
                      <span className="text-sm font-medium text-ink">{j.ma_lenh_san_xuat}</span>
                      {/* Đánh dấu đúng đợt SX của DÒNG đang bấm — phần in có thể có nhiều đợt SX. */}
                      {j.lenh_id === (row.lenh_chay_id || row.lenh_id) && <Badge tone="success">dòng đang xem</Badge>}
                      {j.gia_cong && <Badge tone="warning">Gia công</Badge>}
                      {(j.dot_vai || []).map((d) => (
                        <span key={d.ma_dot_vai} className="text-xs text-ink-soft">
                          {d.ma_dot_vai} · SL {fmtNum(d.so_luong)}{d.tg_len_mes ? ` · lên MES ${fmtDateTime(d.tg_len_mes)}` : ''}
                        </span>
                      ))}
                    </div>
                    {/* Lệnh GIA CÔNG: khuôn riêng có SL đang nằm ở từng bước (01/10/2026). READY vẽ như cũ. */}
                    {j.gia_cong ? (
                      <div className="space-y-2">
                        <ul className="space-y-0">
                          {(j.trams || []).filter((t) => t.ma_tram === 'READY').map((t) => <TramNode key="READY" t={t} />)}
                        </ul>
                        <HanhTrinhGiaCong j={j} batDau={(j.trams || []).some((t) => t.ma_tram === 'READY') ? 2 : 1} />
                      </div>
                    ) : (
                      <ul className="space-y-0">
                        {(j.trams || []).map((t, i) => <TramNode key={`${t.ma_tram}-${i}`} t={t} />)}
                      </ul>
                    )}
                  </div>
                ))}
                {/* ⚠ `pending` là OBJECT `{dot_vai, trams}` (orders.repository), KHÔNG phải mảng — bản cũ
                    đọc `.length` trên object nên khối này chưa bao giờ hiện. */}
                {(tl.pending?.dot_vai || []).length > 0 && (
                  <div className="rounded-card border border-dashed border-line p-3">
                    <div className="mb-1 text-sm font-medium text-ink-soft">Đợt vải chưa release</div>
                    {/* `dots` = mỗi đợt kèm READY RIÊNG (backend 22/09/2026); backend cũ chỉ có `dot_vai`. */}
                    {(tl.pending?.dots || tl.pending?.dot_vai || []).map((p, i) => (
                      <div key={p.ma_dot_vai || i} className="flex flex-wrap items-center gap-2 text-xs text-ink-soft">
                        <span>{p.ma_dot_vai}</span>
                        <span>SL {fmtNum(p.so_luong)}</span>
                        {p.tg_len_mes && <span>lên MES {fmtDateTime(p.tg_len_mes)}</span>}
                        {p.ready && (p.ready.da_ready
                          ? <Badge tone="success">Ready {fmtDateTime(p.ready.tg_ready_xong)}{p.ready.khong_qua_ky_thuat ? ' · hệ thống' : ''}</Badge>
                          : <Badge tone="warning">Chưa Ready</Badge>)}
                      </div>
                    ))}
                  </div>
                )}
                {journeys.length === 0 && !tl.ready && (tl.pending?.dot_vai || []).length === 0 && (
                  <p className="py-4 text-center text-sm text-ink-soft">Chưa có dữ liệu hành trình.</p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
      {keHoachMuc && (
        <KeHoachModal phanInId={row?.phan_in_id} muc={keHoachMuc} chuyen={dsChuyen} users={users} show={show}
          apiXem={xemKeHoachDs} apiSua={suaKeHoachDs}
          onClose={() => setKeHoachMuc(null)}
          onDone={() => { setKeHoachMuc(null); if (onDaSuaKeHoach) onDaSuaKeHoach(); }} />
      )}
      <SuaKeHoachGocModal open={suaGoc} lenhId={row?.lenh_id} chuyen={dsChuyen} users={users} show={show}
        onClose={() => setSuaGoc(false)}
        onDone={() => { setSuaGoc(false); if (onDaSuaKeHoach) onDaSuaKeHoach(); }} />
      <Modal open={!!huyKh} onClose={() => (dangHuy ? null : setHuyKh(null))} size="sm"
        title={huyKh?.kieu === 'THUONG' ? `Hủy kế hoạch ${row?.ma_lenh_san_xuat || ''}` : `Hủy kế hoạch ${row?.ma_lenh_san_xuat || ''} — giữ sản xuất`}
        footer={(
          <>
            <Button chiXemOk variant="ghost" onClick={() => setHuyKh(null)} disabled={dangHuy}>Đóng</Button>
            <Button variant="danger" onClick={doHuyKhGop} loading={dangHuy} disabled={!huyKh?.lyDo.trim()}>Hủy kế hoạch</Button>
          </>
        )}>
        {huyKh?.kieu === 'THUONG' ? (
          <p className="mb-3 text-sm text-ink-soft">
            Lệnh <b>{row?.ma_lenh_san_xuat}</b> (kế hoạch ngày <b>{fmtDate(row?.ngay_ke_hoach)}</b>, chưa vào sản xuất) bị <b>hủy</b>: đợt vải
            {' '}về Release 1 để lập lại, hệ thống báo ERP hủy kế hoạch này.
          </p>
        ) : (
          <p className="mb-3 text-sm text-ink-soft">
            Dòng kế hoạch ngày <b>{fmtDate(row?.ngay_ke_hoach)}</b> ({fmtNum(row?.sl_release_phan)}) biến khỏi Danh sách release. Lệnh
            {' '}<b>{row?.ma_lenh_chay}</b> đang chạy <b>không đổi</b> (SL release, tem, tiến độ giữ nguyên), không gửi ERP.
          </p>
        )}
        <Field label="Lý do hủy kế hoạch" required>
          <Textarea rows={2} autoFocus value={huyKh?.lyDo || ''} placeholder="vd: đã chạy luôn trong lệnh đang chạy, bỏ kế hoạch ngày này..."
            onChange={(e) => setHuyKh((s) => (s ? { ...s, lyDo: e.target.value } : s))} />
        </Field>
      </Modal>
    </SidePanel>
  );
}
