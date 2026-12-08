import { useEffect, useState, useCallback } from 'react';
import SidePanel from '../../../components/common/SidePanel';
import Button from '../../../components/common/Button';
import Badge from '../../../components/common/Badge';
import Icon from '../../../components/common/Icon';
import Toast from '../../../components/common/Toast';
import OwnerHint from '../../../components/common/OwnerHint';
import useToast from '../../../hooks/useToast';
import usePermissions from '../../../hooks/usePermissions';
import useNow from '../../../hooks/useNow';
import { evalSla, SLA_BADGE, fmtDur } from '../../../utils/sla';
import { getReadyDetail, confirmReadyItem, confirmReadyItemsBatch } from '../../../services/readyService';
import GhiChuPhanIn from './GhiChuPhanIn';
import TraVeGnModal from '../../../components/common/TraVeGnModal';
import CongDoanBadge, { CongDoanPhanInBadges } from '../../../components/common/CongDoanBadge';
import { dotCaHaiCongDoan, kiengCuaDong, LUONG_3CD } from '../../../utils/luongSanXuat';
import { NHAN_KT_YC } from '../constants';

// 3 mục kỹ thuật + quyền tương ứng. Thứ tự hiển thị: FILM → KHUÔN → MỰC (HSKT đã bỏ).
// KHÔNG còn chọn giá trị (mới/cũ/gia công) — chỉ cần XÁC NHẬN là xong (đã bỏ ràng buộc Film-trước-Khuôn).
const ITEMS = [
  { ma: 'FILM', label: 'Film', perm: 'READY_FILM' },
  { ma: 'KHUON', label: 'Khuôn', perm: 'READY_KHUON' },
  { ma: 'MUC', label: 'Mực', perm: 'READY_MUC' },
  // mig 134: chỉ công đoạn Ép/Logo mà tính chất in bật "Xác nhận HSKT" (BE `state.hskt_required`).
  { ma: 'HSKT', label: 'HSKT', perm: 'READY_HSKT' },
];

const fmt = (t) => (t ? new Date(t).toLocaleString('vi-VN') : '');

// Banner "bị trả về" + LÝ DO (nguồn: Kế hoạch/Release 1 hoặc QC READY).
function ReturnNote({ info, nguon }) {
  const checklist = (info.checklist_list || '').split(',').map((s) => s.trim()).filter(Boolean);
  return (
    <div className="rounded-control border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold uppercase tracking-wide">
        <Icon name="undo-2" size={13} /> {nguon} trả về
        {info.so_lan > 1 && <span className="font-normal normal-case">({info.so_lan} lần)</span>}
      </div>
      <div className="mt-1">{info.ly_do || 'Không có lý do ghi chú.'}</div>
      {checklist.length > 0 && (
        <div className="mt-1 flex flex-wrap gap-1.5">
          {checklist.map((c) => <Badge key={c} tone="warning">{c}</Badge>)}
        </div>
      )}
      {(info.nguoi || info.tg) && (
        <div className="mt-1 text-xs opacity-80">{[info.nguoi, fmt(info.tg)].filter(Boolean).join(' · ')}</div>
      )}
    </div>
  );
}

// `dotVaiIds` + `loaiDotVai` (mig 098): panel mở từ 1 DÒNG LOẠI ĐỢT VẢI của phần in chờ ≥2 loại ⇒
// trạng thái + nút xác nhận đều theo NHÓM đó (không truyền = như cũ, mức phần in).
// `truocXacNhan()` (26/09/2026) — trả Promise<bool>: trang hỏi LÝ DO NGHẼN nếu phần in đang quá SLA
// (mig 106); false ⇒ người dùng bấm Hủy, KHÔNG xác nhận. Không truyền ⇒ như cũ.
// `nhanFile` (11/11/2026) = { daNhan, moTa, coQuyen, dangLuu } của ĐỢT trên dòng đang mở + `onNhanFile(nhan)` — khối "File BH"
//   (cùng việc với menu chuột phải ở bảng; để máy không có chuột phải — iPhone — vẫn đánh dấu được). Không truyền ⇒ ẩn.
// `giaiDoan` / `luongSx` (14/11/2026 — READY theo công đoạn): panel của DÒNG công đoạn Ép/Logo ('EP_UI') ⇒ mọi lời gọi dùng bộ
//   checklist của công đoạn đó. Không truyền = bộ gốc như cũ. (17/11/2026 dùng chung 1 bộ — BE bỏ qua `giaiDoan`.)
// `paEp` / `epTruoc` (18/11/2026): đợt In + Logo mang cả 2 công đoạn ⇒ banner vẽ "In + Logo" (`paEp` = dòng `pa_cd_ep`).
// `caHaiDot` (25/11/2026, mig 139): cờ `ca_hai_cong_doan` của dòng — đợt mang cả 2 công đoạn (kể cả kiếng ủi đánh dấu "Cả 2").
// `choKyTen` (26/11/2026) = { dang, moTa, coQuyen, dangLuu } + `onChoKyTen(dang)` — khối "Ký tên" (chờ ký tên hồ sơ), cùng khuôn File BH.
export default function ReadyPanel({ phanInId, dotVaiIds, loaiDotVai, giaiDoan, luongSx, paEp, epTruoc, caHaiDot, onClose, onChanged, onToast, truocXacNhan, ungVienGn, nhanFile, onNhanFile, choKyTen, onChoKyTen }) {
  const { can } = usePermissions();
  const { toast, show } = useToast();
  const now = useNow(1000);

  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(null); // ma đang submit
  const [gnOpen, setGnOpen] = useState(false); // modal "Trả về Giao nhận" (25/09/2026)
  // Ai xác nhận được ÍT NHẤT 1 mục kỹ thuật thì được trả phần in về GN (thông tin sai thì không làm được).
  //   (READY_HSKT không có trong quyền trả GN ở BE `suathongtin.routes BEN_TRA`.)
  const coQuyenTraGn = ITEMS.some((it) => it.ma !== 'HSKT' && can(it.perm));

  const byMa = (detail?.checkpoints || []).reduce((acc, c) => ({ ...acc, [c.ma_checkpoint]: c }), {});
  const state = detail?.state || {};
  // HÀNG GIA CÔNG (II/AD): ẩn CẢ Khuôn LẪN Film (backend trả `khuon_required=false`/`film_hien=false`)
  // → chỉ còn Mực. Khách thường: hiện đủ 3 mục, nhưng Film TỰ ĐẠT khi xác nhận Khuôn.
  // 16/11/2026: công đoạn Ép/Logo — Khuôn / Mực theo tính chất in (`muc_required`), không có Film (`film_hien=false`).
  const items = ITEMS.filter((it) => (
    (it.ma !== 'KHUON' || state.khuon_required !== false)
    && (it.ma !== 'FILM' || state.film_hien !== false)
    && (it.ma !== 'MUC' || state.muc_required !== false)
    && (it.ma !== 'HSKT' || state.hskt_required === true)
  ));
  // ⚠ Số mục PHẢI BẤM ≠ số mục HIỆN: Film hiện nhưng không phải bấm (Khuôn kéo theo) ⇒ đếm Film
  //   vào thì nhãn "x/N" không bao giờ chạm N và banner "đã đủ mục" không khớp `state.tech_done`.
  const phaiBam = items.filter((it) => it.ma !== 'FILM');
  const reqCount = phaiBam.length;
  const doneCount = phaiBam.filter((it) => state[`${it.ma.toLowerCase()}_done`]).length;

  // Khóa chuỗi cho deps (mảng mới mỗi render ⇒ không đưa thẳng vào useCallback).
  const dotKey = (dotVaiIds || []).join(',');
  const load = useCallback(async () => {
    if (!phanInId) return;
    setLoading(true);
    try {
      const res = await getReadyDetail(phanInId, dotVaiIds, giaiDoan);
      setDetail(res.data);
    } catch (e) {
      show(e.message || 'Lỗi tải', 'error');
    } finally {
      setLoading(false);
    }
  }, [phanInId, dotKey, giaiDoan, show]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load(); }, [load]);

  const doConfirm = async (item) => {
    if (truocXacNhan && !(await truocXacNhan())) return;
    setBusy(item.ma);
    try {
      await confirmReadyItem(phanInId, item.ma, undefined, dotVaiIds, giaiDoan);
      show(`Đã xác nhận ${item.label}`);
      await load();
      onChanged?.();
    } catch (e) {
      show(e.message || 'Xác nhận thất bại', 'error');
    } finally {
      setBusy(null);
    }
  };

  // Mục đủ điều kiện xác nhận hàng loạt: có quyền + chưa done (không còn ràng buộc giá trị/phụ thuộc).
  const eligible = state.qc_done ? [] : items.filter((it) => !state[`${it.ma.toLowerCase()}_done`] && can(it.perm));

  const doConfirmAll = async () => {
    if (truocXacNhan && !(await truocXacNhan())) return;
    setBusy('__ALL__');
    try {
      await confirmReadyItemsBatch(phanInId, eligible.map((it) => ({ ma: it.ma })), dotVaiIds, giaiDoan);
      show(`Đã xác nhận ${eligible.length} mục`);
      await load();
      onChanged?.();
    } catch (e) {
      show(e.message || 'Xác nhận thất bại', 'error');
    } finally {
      setBusy(null);
    }
  };

  // Render từng mục dạng HÀM (không phải component lồng) để tránh remount mỗi giây khi `now` cập nhật.
  const renderItem = (item) => {
    const cp = byMa[item.ma];
    const done = state[`${item.ma.toLowerCase()}_done`];
    const canEdit = !done && !state.qc_done && can(item.perm);
    const sla = (!done && cp?.thoi_gian_quy_dinh_phut)
      ? evalSla(detail?.ready_tg_vao, cp.thoi_gian_quy_dinh_phut, cp.canh_bao_truoc_phut, now)
      : null;

    return (
      <div key={item.ma} className="rounded-control border border-line p-3.5">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-sm font-semibold text-ink">{item.label}</span>
          <div className="flex items-center gap-1.5">
            {sla && sla.status !== 'OK' && (
              <Badge tone={SLA_BADGE[sla.status].tone}>{SLA_BADGE[sla.status].label} · {fmtDur(sla.phut)}/{fmtDur(cp.thoi_gian_quy_dinh_phut)}</Badge>
            )}
            {done
              ? <Badge tone="success">Đã xác nhận</Badge>
              : <Badge tone="default">Chưa xác nhận</Badge>}
          </div>
        </div>
        {!done && <OwnerHint checkpoint={item.ma} className="mb-2" />}

        {done ? (
          <div className="text-sm text-ink-soft">
            {cp?.gia_tri_text ? <div className="text-ink">{cp.gia_tri_text}</div> : null}
            {/* ⚠ Mục do HỆ THỐNG tự đặt (ERP KTCankiemtra=0) không có người xác nhận — phải nói rõ,
                không thì ô trống khiến người dùng tưởng dữ liệu lỗi. Backend chỉ ghi `ghi_chu` cho
                đúng ca đó (`erpsync.simulateReadyDone`), và xóa nó khi người thật xác nhận đè lên. */}
            {cp?.nguoi_xac_nhan_ten
              ? <div className="text-xs font-medium text-ink">{cp.nguoi_xac_nhan_ten}</div>
              : cp?.ghi_chu ? <div className="text-xs font-medium text-ink">Hệ thống (tự động)</div> : null}
            {cp?.tg_xac_nhan ? <div className="text-xs">Lúc {fmt(cp.tg_xac_nhan)}</div> : null}
            {cp?.ghi_chu ? <div className="mt-0.5 text-xs italic text-ink-soft">{cp.ghi_chu}</div> : null}
          </div>
        ) : canEdit ? (
          <Button className="w-full" loading={busy === item.ma} onClick={() => doConfirm(item)}>
            Xác nhận {item.label}
          </Button>
        ) : (
          <div className="text-xs text-ink-soft">
            {can(item.perm) ? 'Chưa thực hiện.' : 'Bạn không có quyền xác nhận mục này.'}
          </div>
        )}
      </div>
    );
  };

  return (
    <SidePanel
      open={!!phanInId}
      onClose={onClose}
      title={detail?.phan_in ? `READY — ${detail.phan_in.ma_phan}${giaiDoan === 'EP_UI' ? ' · Ép/Logo' : ''}${detail.nhom_loai ? ` · ${detail.nhom_loai.ten}` : ''}` : 'Chuẩn bị kỹ thuật'}
      subtitle={detail?.phan_in ? `${detail.phan_in.ten_khach_hang} · ${detail.phan_in.mau_vai}` : ''}
      footer={detail?.phan_in && coQuyenTraGn ? (
        <>
          <Button chiXemOk variant="ghost" onClick={onClose}>Đóng</Button>
          <Button variant="secondary" icon="undo" className="text-danger" onClick={() => setGnOpen(true)}>
            Trả về GN
          </Button>
        </>
      ) : undefined}
    >
      {loading || !detail ? (
        <div className="py-10 text-center text-ink-soft">Đang tải...</div>
      ) : (
        <div className="space-y-4">
          {/* Phần in 2 công đoạn (READY dùng chung 1 bộ từ 17/11/2026): đợt In + Logo mang CẢ 2 công đoạn ⇒ xác nhận 1 lần;
              kiếng ủi mỗi đợt 1 công đoạn (4I In kiếng, đợt khác Ép) ⇒ công đoạn kia ở đợt vải khác. */}
          {dotCaHaiCongDoan(luongSx, caHaiDot) && giaiDoan !== 'EP_UI' ? (
            <div className="flex flex-wrap items-center gap-2 rounded-control border border-line bg-surface-muted px-3 py-2 text-xs text-ink-soft">
              <CongDoanPhanInBadges luong={luongSx} paEp={paEp} epTruoc={epTruoc} kiengDot={luongSx === LUONG_3CD ? !!kiengCuaDong(detail) : undefined} />
              <span>Đợt này có 2 công đoạn — READY xác nhận 1 lần cho cả đợt; Release 1 tách 2 dòng, mỗi công đoạn 1 lệnh riêng.</span>
            </div>
          ) : (giaiDoan === 'EP_UI' || luongSx === 'IN_KIENG' || luongSx === LUONG_3CD || (luongSx === 'IN_EP' && caHaiDot === false)) && (
            <div className="flex items-center gap-2 rounded-control border border-line bg-surface-muted px-3 py-2 text-xs text-ink-soft">
              <CongDoanBadge luong={luongSx || 'IN_EP'} gd={giaiDoan} kieng={kiengCuaDong(detail)} />
              <span>Đợt này chỉ là 1 công đoạn — công đoạn kia ở đợt vải khác (ERP gửi riêng, hoặc thêm ở Quản trị phần in).</span>
            </div>
          )}
          {/* ⚠ Chỉ nhắc khi phần in đang chờ ≥2 ĐỢT VẢI — 1 đợt thì panel vẫn chạy theo đợt nhưng
              người dùng không cần biết, hiện banner chỉ tổ gây phân tâm. */}
          {detail.nhom_loai && detail.nhom_loai.so_nhom > 1 && (
            <div className="rounded-control border border-violet-200 bg-violet-50 px-3 py-2 text-sm text-violet-800">
              Phần in đang chờ <b>{detail.nhom_loai.so_nhom} đợt vải</b> — mỗi đợt xác nhận RIÊNG.
              Đang xem <b>{detail.nhom_loai.so_dot_chon > 1
                ? `${detail.nhom_loai.so_dot_chon} đợt` : detail.nhom_loai.ten}</b>
              {detail.nhom_loai.ma_dot_vai.length ? `: ${detail.nhom_loai.ma_dot_vai.join(', ')}` : ''}.
            </div>
          )}
          {!detail.nhom_loai && loaiDotVai && dotVaiIds && dotVaiIds.length > 0 && (
            <div className="rounded-control border border-line bg-surface-muted px-3 py-2 text-xs text-ink-soft">
              Phần in không còn chờ nhiều loại đợt vải — đang xác nhận ở mức phần in.
            </div>
          )}
          {/* Lý do bị trả về — để kỹ thuật biết PHẢI LÀM LẠI GÌ (Kế hoạch/Release 1 & QC READY). */}
          {detail.tra_ve_kh && <ReturnNote info={detail.tra_ve_kh} nguon="Kế hoạch (Release 1)" />}
          {detail.tra_ve && <ReturnNote info={detail.tra_ve} nguon="QC chuẩn bị kỹ thuật" />}
          {/* Test Run không đạt: mục rớt hiện ở phần checklist — làm lại đúng mục đó rồi QC xác nhận là
              lệnh tự quay lại Test Run (Kế hoạch không phải Release 1 lại). */}
          {detail.tra_ve_test && <ReturnNote info={detail.tra_ve_test} nguon="Test Run (QA)" />}

          {state.qc_done ? (
            <div className="rounded-control border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
              READY hoàn thành — đã QC xác nhận, sẵn sàng Release 1.
            </div>
          ) : state.tech_done ? (
            <div className="rounded-control border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-700">
              {reqCount === 0
                ? 'Ép/Logo — tính chất in này không qua Kỹ thuật — chờ QC xác nhận (Module Chất lượng).'
                : `Đã đủ ${reqCount} mục kỹ thuật — chờ QC xác nhận (Module Chất lượng).`}
            </div>
          ) : (
            <div className="rounded-control border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-700">
              Mỗi bộ phận xác nhận mục của mình. Đủ {reqCount} mục sẽ chuyển sang chờ QC.
              {state.kt_ep
                ? ` (Ép/Logo — theo tính chất in: ${NHAN_KT_YC[state.kt_yc] || 'Khuôn + Mực'}${state.hskt_required ? ' + HSKT' : ''}, không có Film.)`
                : state.khuon_required === false
                  ? ' (Hàng gia công — không cần xác nhận Khuôn và Film.)'
                  : ' (Xác nhận Khuôn thì Film tự đạt theo.)'}
            </div>
          )}

          {eligible.length > 0 && (
            <Button className="w-full" loading={busy === '__ALL__'} onClick={doConfirmAll}>
              Xác nhận tất cả ({eligible.length} mục)
            </Button>
          )}

          {items.map((item) => renderItem(item))}

          {/* Nhận file BH (hồ sơ cứng Bán hàng mang qua) — theo đợt vải của dòng. */}
          {nhanFile && (
            <div className={`flex items-center justify-between gap-2 rounded-control border px-3 py-2 ${nhanFile.daNhan
              ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-900/60 dark:bg-emerald-950/40' : 'border-line'}`}>
              <div className="min-w-0 text-sm">
                <span className="font-medium text-ink">File BH</span>
                <span className={`ml-2 text-xs ${nhanFile.daNhan ? 'text-emerald-700 dark:text-emerald-300' : 'text-ink-soft'}`}>
                  {nhanFile.daNhan ? `Đã nhận${nhanFile.moTa ? ` — ${nhanFile.moTa}` : ''}` : 'Chưa nhận'}
                </span>
              </div>
              {nhanFile.coQuyen && (
                <Button variant={nhanFile.daNhan ? 'ghost' : 'secondary'} loading={nhanFile.dangLuu}
                  className={`shrink-0 px-2 py-1 text-xs ${nhanFile.daNhan ? 'text-danger hover:bg-danger/10' : ''}`}
                  onClick={() => onNhanFile && onNhanFile(!nhanFile.daNhan)}>
                  {nhanFile.daNhan ? 'Hủy khỏi danh sách' : 'Đã nhận file'}
                </Button>
              )}
            </div>
          )}

          {/* Chờ ký tên (26/11/2026) — theo đợt vải của dòng; cùng việc với menu chuột phải ở bảng. */}
          {choKyTen && (
            <div className={`flex items-center justify-between gap-2 rounded-control border px-3 py-2 ${choKyTen.dang
              ? 'border-red-300 bg-red-50 dark:border-red-900/60 dark:bg-red-950/40' : 'border-line'}`}>
              <div className="min-w-0 text-sm">
                <span className="font-medium text-ink">Ký tên</span>
                <span className={`ml-2 text-xs ${choKyTen.dang ? 'text-red-700 dark:text-red-300' : 'text-ink-soft'}`}>
                  {choKyTen.dang ? `Đang chờ ký tên${choKyTen.moTa ? ` — ${choKyTen.moTa}` : ''}` : 'Không chờ'}
                </span>
              </div>
              {choKyTen.coQuyen && (
                <Button variant={choKyTen.dang ? 'ghost' : 'secondary'} loading={choKyTen.dangLuu}
                  className={`shrink-0 px-2 py-1 text-xs ${choKyTen.dang ? 'text-danger hover:bg-danger/10' : ''}`}
                  onClick={() => onChoKyTen && onChoKyTen(!choKyTen.dang)}>
                  {choKyTen.dang ? 'Bỏ chờ ký tên' : 'Chờ ký tên'}
                </Button>
              )}
            </div>
          )}

          <div className="space-y-2 border-t border-line pt-4">
            <h3 className="text-xs font-bold uppercase tracking-wide text-ink-soft">Tiến trình</h3>
            <div className="flex items-center justify-between rounded-control border border-line px-3 py-2">
              <span className="text-sm font-medium text-ink">Kỹ thuật ({reqCount} mục)</span>
              {state.tech_done
                ? <Badge tone="success">Hoàn tất</Badge>
                : <Badge tone="warning">{doneCount}/{reqCount}</Badge>}
            </div>
            <p className="flex items-center gap-1.5 text-xs text-ink-soft">
              <Icon name="shield-check" size={14} /> QC thực hiện tại Module Chất lượng → QC chuẩn bị kỹ thuật.
            </p>
          </div>

          {/* Ghi chú + lịch sử ghi chú (mig 103) — ở CUỐI panel theo yêu cầu. */}
          <GhiChuPhanIn phanInId={phanInId} onToast={show} />
        </div>
      )}
      <Toast toast={toast} />
      {/* Trả về Giao nhận sửa thông tin — gửi xong phần in rời READY ⇒ đóng panel + tải lại bảng. */}
      <TraVeGnModal open={gnOpen} onClose={() => setGnOpen(false)} nguon="KT" onToast={onToast || show}
        dotVaiIds={dotVaiIds} ungVien={ungVienGn}
        phanIn={detail?.phan_in ? { id: phanInId, ma_phan: detail.phan_in.ma_phan } : null}
        onDone={() => { onChanged?.(); onClose?.(); }} />
    </SidePanel>
  );
}
