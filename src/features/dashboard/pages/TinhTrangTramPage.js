import { useEffect, useState, useCallback, useRef, useLayoutEffect, useMemo, createContext, useContext } from 'react';
import { useSearchParams } from 'react-router-dom';
import Icon from '../../../components/common/Icon';
import Badge from '../../../components/common/Badge';
import Button from '../../../components/common/Button';
import Toast from '../../../components/common/Toast';
import QrScanner from '../../../components/common/QrScanner';
import useToast from '../../../hooks/useToast';
import useSocketReload from '../../../hooks/useSocketReload';
import { fmtNum, fmtDateTime, maTemUngVien } from '../../../utils/format';
import { listTinhTrangPhanIn, getTinhTrangGraph } from '../../../services/dashboardService';
import taiSoDoPdf from '../utils/taiSoDoPdf';

const CL_LABEL = { KHUON: 'Khuôn', FILM: 'Film', MUC: 'Mực', QC_XAC_NHAN: 'QC' };
const TEM_TONE = {
  IN: 'default', DANG_PHOI: 'info', DA_KHO: 'info', CHO_CD_SAU: 'info', CHO_SUA: 'warning',
  CHO_OQC: 'info', OQC_DAT: 'success', DA_GIAO: 'success', LOAI: 'danger', HUY: 'danger', DA_TACH: 'default',
};
const HEAD_TONE = {
  slate: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  primary: 'bg-primary-wash text-primary',
  sky: 'bg-sky-100 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300',
  amber: 'bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300',
  emerald: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
  violet: 'bg-violet-100 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300',
  danger: 'bg-danger/10 text-danger',
};
const clock = (t) => (t ? new Date(t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '');
const mins = (a, b) => (a && b ? Math.max(0, Math.round((new Date(b) - new Date(a)) / 60000)) : null);
const ngay = (t) => (t ? new Date(t).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '');
// Khoảng phơi kèm NGÀY (19/10/2026): cùng ngày ⇒ "12:54–16:03 · 16/10/2026"; qua ngày ⇒ ghi ngày ở cả 2 đầu.
const khoangPhoi = (bd, kt) => {
  if (!kt) return `${clock(bd)} ${ngay(bd)}`;
  return ngay(bd) === ngay(kt) ? `${clock(bd)}–${clock(kt)} · ${ngay(bd)}` : `${clock(bd)} ${ngay(bd)} → ${clock(kt)} ${ngay(kt)}`;
};
const pct = (num, den) => (den > 0 ? Math.round((num / den) * 100) : 0);

// ---- Nguyên thô SƠ ĐỒ CÂY ----
function Node({ title, tone = 'slate', w = 168, children }) {
  return (
    <div className="shrink-0 self-center overflow-hidden rounded-control border border-line bg-surface shadow-sm" style={{ width: w }}>
      <div className={`px-2 py-1 text-[10px] font-bold uppercase tracking-wide ${HEAD_TONE[tone]}`}>{title}</div>
      <div className="p-2">{children}</div>
    </div>
  );
}
// Mũi tên nối (đường + đầu nhọn) — cho bước tuần tự.
const Link = () => (
  <div className="flex shrink-0 items-center self-center">
    <span className="h-0.5 w-5 bg-primary/45" />
    <span className="h-0 w-0 border-y-[4px] border-l-[7px] border-y-transparent border-l-primary/45" />
  </div>
);
// Mũi tên TRẢ VỀ (đỏ, nét đứt, đầu nhọn chỉ NGƯỢC về trái) — nhánh này là do bị trả về / kiểm lại.
const RetLink = () => (
  <div className="flex shrink-0 items-center self-center" title="Bị trả về (kiểm lại)">
    <span className="h-0 w-0 border-y-[4px] border-r-[7px] border-y-transparent border-r-danger" />
    <span className="w-5 border-t-2 border-dashed border-danger" />
  </div>
);
// Mũi tên DỌC LÊN đỏ (nét đứt) — OQC (dưới) → ô Trả về (trên, cùng cột).
const UpArrow = () => (
  <span className="flex flex-col items-center" aria-hidden="true">
    <span className="h-0 w-0 border-x-[4px] border-b-[7px] border-x-transparent border-b-danger" />
    <span className="h-4 border-l-2 border-dashed border-danger" />
  </span>
);
// Chuẩn hóa item: cho phép { el, ret } (nhánh trả về) hoặc phần tử JSX thường.
const normItems = (items) => (items || [])
  .map((it) => (it && typeof it === 'object' && 'el' in it) ? it : { el: it, ret: false })
  .filter((it) => it.el);
// Nhánh CÂY: cha nằm GIỮA (đối xứng) → nhiều con, nối bằng đường gấp khúc + đầu mũi tên.
// Con nào có `ret` → connector đỏ nét đứt + đầu nhọn CHỈ NGƯỢC (mũi tên trả về ngay trên nhánh).
function Fork({ parent, items }) {
  const nodes = normItems(items);
  if (nodes.length === 0) return parent;
  if (nodes.length === 1) return <div className="flex items-center">{parent}{nodes[0].ret ? <RetLink /> : <Link />}{nodes[0].el}</div>;
  return (
    <div className="flex items-center">
      {parent}
      <span className="h-0.5 w-3 shrink-0 self-center bg-primary/45" />
      <div className="flex flex-col">
        {nodes.map((it, i) => (
          <div key={i} className="flex items-stretch">
            <div className="relative w-7 shrink-0">
              <span className={`absolute left-0 w-0.5 ${it.ret ? 'bg-danger' : 'bg-primary/45'} ${i === 0 ? 'top-1/2 bottom-0' : i === nodes.length - 1 ? 'top-0 bottom-1/2' : 'inset-y-0'}`} />
              {it.ret ? (
                <>
                  <span className="absolute left-0 top-1/2 w-6 -translate-y-1/2 border-t-2 border-dashed border-danger" />
                  <span className="absolute left-0 top-1/2 h-0 w-0 -translate-y-1/2 border-y-[4px] border-r-[7px] border-y-transparent border-r-danger" />
                  <span className="absolute -top-1 left-1 text-[8px] font-bold text-danger">↩</span>
                </>
              ) : (
                <>
                  <span className="absolute left-0 top-1/2 h-0.5 w-6 -translate-y-1/2 bg-primary/45" />
                  <span className="absolute right-0 top-1/2 h-0 w-0 -translate-y-1/2 border-y-[4px] border-l-[7px] border-y-transparent border-l-primary/45" />
                </>
              )}
            </div>
            <div className="min-w-0 py-2">{it.el}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
// Chuỗi nút tuần tự (Link giữa các nút có dữ liệu).
function Chain({ nodes }) {
  const arr = (nodes || []).filter(Boolean);
  if (arr.length === 0) return null;
  return <div className="flex items-center">{arr.map((n, i) => <div key={i} className="flex items-center">{i > 0 && <Link />}{n}</div>)}</div>;
}

const Q = ({ label, v, tone = 'text-ink' }) => (
  <div className="flex items-center justify-between gap-2 text-[11px]">
    <span className="text-ink-soft">{label}</span><b className={`tabular-nums ${tone}`}>{fmtNum(v)}</b>
  </div>
);
const Who = ({ nguoi, tg }) => (nguoi || tg) ? (
  <div className="mt-1 border-t border-line/60 pt-1 text-[10px] leading-tight text-ink-soft">
    {nguoi && <div className="truncate font-medium text-ink">{nguoi}</div>}
    {tg && <div className="tabular-nums">{fmtDateTime(tg)}</div>}
  </div>
) : null;

// Nơi trả về (checkpoint đã trả tem về) — nhãn hiển thị theo `loai` của qc_tra_ve.
const TRAVE_FROM = { OQC: 'OQC', OQC_SUA: 'OQC', OQC_PLL: 'OQC', READY: 'QC', TEST_RUN: 'QC' };

// Mũi tên QUAY VỀ (chỉ sang trái, nét đứt đỏ) — thể hiện tem bị TRẢ NGƯỢC về trạm trước.
const BackArrow = () => (
  <span className="inline-flex shrink-0 items-center" aria-hidden="true">
    <span className="h-0 w-0 border-y-[4px] border-r-[7px] border-y-transparent border-r-danger" />
    <span className="h-0 w-5 border-t border-dashed border-danger" />
  </span>
);

// Khối "TRẢ VỀ": đặt NGAY DƯỚI node KCS/Sửa — mũi tên quay về + "OQC trả về" + KẾT QUẢ OQC + lý do.
function ReturnBack({ items }) {
  const arr = items || [];
  if (!arr.length) return null;
  const from = TRAVE_FROM[arr[0].loai] || 'OQC';
  return (
    <div className="mt-1 rounded-control border border-dashed border-danger/60 bg-danger/5 px-1.5 py-1 text-[10px] leading-tight text-danger">
      <div className="flex items-center gap-1 font-bold uppercase">
        <BackArrow /> {from} trả về
      </div>
      {arr.map((r, i) => (
        <div key={i} className="mt-0.5 border-t border-danger/20 pt-0.5">
          <div><b>Kết quả OQC:</b> Không đạt</div>
          {r.ly_do && <div className="whitespace-normal">Lý do: {r.ly_do}</div>}
          {(r.nguoi || r.tg) && (
            <div className="text-[9px] text-danger/70">{[r.nguoi, r.tg ? fmtDateTime(r.tg) : ''].filter(Boolean).join(' · ')}</div>
          )}
        </div>
      ))}
    </div>
  );
}

// Ô "TRẢ VỀ" ĐỨNG RIÊNG (1 lần OQC trả về) — 1 ô trong vòng khép kín.
function ReturnBox({ item }) {
  const r = item || {};
  const from = TRAVE_FROM[r.loai] || 'OQC';
  return (
    <Node title={`↩ ${from} trả về`} tone="danger" w={158}>
      <div className="text-[11px]"><b className="text-danger">Kết quả OQC:</b> Không đạt</div>
      {r.ly_do && <div className="text-[11px] text-danger">Lý do: {r.ly_do}</div>}
      <Who nguoi={r.nguoi} tg={r.tg} />
    </Node>
  );
}

// Nhánh OQC BỊ TRẢ VỀ: ô Trả về nằm PHÍA TRÊN ô OQC (cùng cột) + mũi tên dọc OQC→Trả về.
// Mũi tên Trả về→KCS tổng vẽ riêng bằng lớp SVG overlay (nối 2 ô khác nhánh — cần đo vị trí thật).
// `retRef` gắn ref lên ô Trả về để overlay biết toạ độ.
function OqcRejectedBranch({ oqc, ret, retRef }) {
  const PAD = 128; // chừa chỗ TRÊN cho ô Trả về + mũi tên; chừa DƯỚI bằng để OQC nằm GIỮA (khớp mũi tên từ KCS).
  return (
    <div className="flex flex-col items-center">
      {/* Vùng chừa TRÊN: ô Trả về + mũi tên OQC→Trả về, neo ở đáy vùng (ngay trên OQC, KHÔNG đè OQC) */}
      <div className="relative w-full" style={{ height: PAD }}>
        <div className="absolute bottom-0 left-1/2 flex -translate-x-1/2 flex-col items-center">
          <span ref={retRef} className="inline-flex">{ret}</span>
          <UpArrow />
        </div>
      </div>
      {oqc}
      {/* Vùng chừa DƯỚI (bằng vùng trên) → OQC ở CHÍNH GIỮA nhánh → mũi tên từ KCS chỉ đúng OQC */}
      <div style={{ height: PAD }} />
    </div>
  );
}

// ---- TRẢ VỀ TRƯỚC SẢN XUẤT (19/10/2026) — BE `tinhTrangGraph.tra_ve`: mỗi lần 1 khối đỏ đặt tại NƠI bị trả về
//   (READY của chu kỳ lúc đó / lệnh đang vẽ). Trả về Kỹ thuật có `t_cycle` ⇒ lớp SVG vẽ mũi tên đỏ nét đứt từ khối
//   này về ô READY được làm lại. Về Kế hoạch / GN không có ô đích trong cây ⇒ chỉ ghi "→ …" trong khối.
function tenTraVe(r) {
  switch (r.loai) {
    case 'READY': return 'QC READY trả về Kỹ thuật';
    case 'RELEASE1': return r.o_lenh ? 'Sản xuất trả về Kỹ thuật' : 'Release 1 trả về Kỹ thuật';
    case 'TEST_RUN_KT': return /^Release 2:/i.test(r.ly_do || '') ? 'Release 2 trả về Kỹ thuật' : 'Test Run không đạt → Kỹ thuật';
    case 'SX_KH': return 'Sản xuất trả về Kế hoạch';
    case 'TEST_RUN_KH': return 'Test Run trả về Kế hoạch';
    case 'OQC_GIA_CONG': return 'OQC trả về Kế hoạch (gia công)';
    case 'TRA_VE_GN': return `${r.gn_nguon || 'READY'} trả về Giao nhận`;
    case 'QUAN_TRI': return `Quản trị phần in lùi về${r.ma_lenh ? ` · ${r.ma_lenh}` : r.ma_dot_vai ? ` · ${r.ma_dot_vai}` : ''}`;
    default: return 'Trả về';
  }
}
// Đích "Lùi về trạm" của Quản trị phần in — gương `phaninadmin.service DICH_LUI` (+ `DICH` của đặt giai đoạn đợt).
const TEN_DICH_LUI = {
  CHO_GIAO: 'Chờ giao', OQC: 'OQC', SUA: 'Sửa', KCS: 'KCS', SAN_XUAT: 'Đang sản xuất',
  CHO_SAN_XUAT: 'Chờ chạy / Release 2', TEST_RUN: 'Test Run', RELEASE_1: 'Release 1',
  READY_QA: 'READY (QA)', READY_KT: 'READY (Kỹ thuật)',
};
function diemVe(r) {
  if (r.loai === 'QUAN_TRI') {
    const ten = TEN_DICH_LUI[r.dich] || r.dich || '';
    return `→ ${ten}${r.kieu === 'KT' && r.t_cycle != null ? ` · làm lại READY lần ${r.t_cycle + 1}` : ''}`;
  }
  if (r.kieu === 'KT') return r.t_cycle != null ? `→ làm lại READY lần ${r.t_cycle + 1}` : '→ về READY (Kỹ thuật)';
  if (r.loai === 'SX_KH') {
    return r.cach === 'HOAN_TAT'
      ? `→ trả ${fmtNum(r.sl_tra_ve)} pcs về Release 1, lệnh đóng`
      : '→ hủy lệnh, đợt vải về Release 1';
  }
  if (r.kieu === 'KH') return '→ về Release 1, giữ lệnh';
  if (r.kieu === 'GN') {
    if (r.gn_xu_ly === 'GN_HUY_DOT_VAI') return '→ GN: hủy vải không in';
    if (r.da_xu_ly) return `→ GN xác nhận lại${r.gn_ve_man ? `, về ${r.gn_ve_man}` : ''}`;
    return '→ đang chờ GN sửa thông tin';
  }
  return '';
}
function TraVeKhoi({ r, refFn }) {
  return (
    <div ref={refFn} className="mt-1 rounded-control border border-dashed border-danger/60 bg-danger/5 px-1.5 py-1 text-[10px] leading-tight text-danger">
      <div className="flex items-center gap-1 font-bold"><BackArrow /> {tenTraVe(r)}</div>
      {r.checklist_list && <div className="whitespace-normal">Mục: {r.checklist_list}</div>}
      {r.ly_do && <div className="whitespace-normal">Lý do: {r.ly_do}</div>}
      <div className="font-semibold">{diemVe(r)}{r.kieu !== 'GN' && !r.da_xu_ly ? ' · đang chờ' : ''}</div>
      {r.loai === 'QUAN_TRI' && r.loi && (
        <div className="whitespace-normal">Dừng ở bước lỗi ({(r.da_xong || []).length}/{r.so_buoc || '?'} bước xong): {r.loi}</div>
      )}
      {r.loai === 'QUAN_TRI' && (r.da_xong || []).length > 0 && (
        <details className="mt-0.5">
          <summary className="cursor-pointer select-none font-semibold">Các bước đã hủy ({r.da_xong.length})</summary>
          <ul className="ml-3 list-disc whitespace-normal">{r.da_xong.map((b, i) => <li key={i}>{b}</li>)}</ul>
        </details>
      )}
      {(r.nguoi || r.tg) && (
        <div className="text-[9px] text-danger/70">{[r.nguoi, r.tg ? fmtDateTime(r.tg) : ''].filter(Boolean).join(' · ')}</div>
      )}
    </div>
  );
}
const dsTraVe = (ds, reg) => (ds || []).map((r) => <TraVeKhoi key={r.id} r={r} refFn={reg ? reg(`tv-${r.id}`) : undefined} />);

// `theoDot` = lần READY mở vì ĐỢT VẢI MỚI về (27/10/2026); mục có `giu` = giữ xác nhận KT của lần trước (trả về chỉ hủy QC).
function ReadyNode({ checklists, lan = 0, theoDot, tuDong, traVe, reg, nodeRef }) {
  const byMa = Object.fromEntries((checklists || []).map((c) => [c.ma_checkpoint, c]));
  return (
    <span ref={nodeRef} className="inline-flex shrink-0 self-center">
      <Node title={`READY${lan ? ` · lần ${lan}` : ''}${theoDot ? ' · đợt mới về' : ''}${tuDong ? ' · hệ thống tự xác nhận' : ''} · Chuẩn bị KT`} tone="primary" w={190}>
        <div className="space-y-1">
          {['KHUON', 'FILM', 'MUC', 'QC_XAC_NHAN'].map((ma) => {
            const c = byMa[ma];
            return (
              <div key={ma} className="flex items-start gap-1.5 text-[11px]">
                <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${c ? 'bg-emerald-500' : 'bg-line'}`} />
                <div className="min-w-0 flex-1">
                  <span className="font-semibold text-ink">{CL_LABEL[ma]}</span>
                  {c ? <span className="ml-1 text-[10px] text-ink-soft">{c.nguoi || 'Hệ thống (tự động)'}{c.tg ? ` · ${fmtDateTime(c.tg)}` : ''}{c.giu ? ' · giữ từ lần trước' : ''}</span>
                    : <span className="ml-1 text-[10px] text-ink-soft">chưa XN</span>}
                </div>
              </div>
            );
          })}
        </div>
        {dsTraVe(traVe, reg)}
      </Node>
    </span>
  );
}

// LỆNH ĐÃ HỦY của 1 chu kỳ READY (25/10/2026, người dùng: "hiện luôn những trạm ở giữa có xác nhận lần đầu nếu có trả
//   về — không thấy giờ Release của lần 1, lần 2"). BE `tinhTrangGraph` gắn `cy.lenh_huy`: Release 1 · từng lần test ·
//   Release 2 · lúc hủy + lý do. Mức module (luật §9).
const KQ_TEST = { DAT: 'Đạt', CO_LOI: 'Không đạt', LOI: 'Không đạt', KHONG_DAT_CHO_IN: 'Không đạt · cho IN', HUY: 'Đã gỡ' };
function DongMoc({ ten, nguoi, tg, tone = 'emerald', phu }) {
  return (
    <div className="flex items-start gap-1.5 text-[11px]">
      <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${tone === 'rose' ? 'bg-rose-500' : tone === 'slate' ? 'bg-line' : 'bg-emerald-500'}`} />
      <div className="min-w-0 flex-1">
        <span className="font-semibold text-ink">{ten}</span>
        {phu && <span className={`ml-1 text-[10px] ${tone === 'rose' ? 'text-rose-600' : 'text-ink-soft'}`}>{phu}</span>}
        {(nguoi || tg) && <div className="text-[10px] text-ink-soft">{[nguoi, tg ? fmtDateTime(tg) : ''].filter(Boolean).join(' · ')}</div>}
      </div>
    </div>
  );
}
function LenhHuyNode({ l }) {
  const huy = l.huy || {};
  const lyDo = huy.hanh_dong === 'GOP_VAO_LENH' ? `Gộp vào ${huy.vao_lenh || 'lệnh khác'}`
    : huy.hanh_dong === 'QUAN_TRI_LUI_VE'
      ? `Quản trị phần in lùi về ${TEN_DICH_LUI[huy.dich] || huy.dich || ''}${huy.ly_do ? ` · ${huy.ly_do}` : ''}`
      : (huy.ly_do || 'Hủy lệnh');
  return (
    <Node title={`Đợt SX · ${l.ma_lenh_san_xuat} · đã hủy`} tone="slate" w={210}>
      <div className="space-y-1 opacity-90">
        <DongMoc ten="Release 1" nguoi={l.r1_nguoi} tg={l.created_date} phu={l.so_luong_release ? `SL ${Number(l.so_luong_release).toLocaleString('vi-VN')}` : ''} />
        {(l.tests || []).map((t) => (
          <DongMoc key={t.lan} ten={`Test Run lần ${t.lan}`} nguoi={t.nguoi} tg={t.tg}
            tone={t.ket_qua === 'DAT' || t.ket_qua === 'KHONG_DAT_CHO_IN' ? 'emerald' : 'rose'}
            phu={`${KQ_TEST[t.ket_qua] || t.ket_qua || ''}${t.ghi_chu ? ` · ${t.ghi_chu}` : ''}`} />
        ))}
        {l.r2 && <DongMoc ten="Release 2" nguoi={l.r2.nguoi} tg={l.r2.tg} />}
        <DongMoc ten="Hủy lệnh" tone="rose" phu={lyDo} nguoi={huy.nguoi} tg={huy.tg || l.tg_huy} />
      </div>
    </Node>
  );
}

// NHẬT KÝ LỆNH / TEM (27/10/2026, người dùng: "thể hiện rõ tất cả các trạm trả về và các xác nhận của lần trước trả về"):
//   BE `tinhTrangGraph` trả `lenh.tests` (mọi lần test) + `lenh.nhat_ky` (Release 2 · Không test run · các lần trả về KT /
//   KH · xác nhận lại Release 1 · lập lại kế hoạch · gộp · đổi chuyền) và `tem.luot` (MỌI lượt KCS / Sửa / OQC, kể cả lượt
//   đã HỦY xác nhận). Cây chính vẫn vẽ theo trạng thái hiện tại — đây là phần "lần trước", gập/mở bằng <details>.
const NK_LENH = {
  RELEASE_2: { ten: 'Release 2' },
  TRA_VE_KY_THUAT_TEST_RUN: { ten: 'Test Run trả về Kỹ thuật', tone: 'rose' },
  TRA_VE_KY_THUAT_RELEASE_2: { ten: 'Release 2 trả về Kỹ thuật', tone: 'rose' },
  TRA_VE_KE_HOACH_TEST_RUN: { ten: 'Test Run trả về Kế hoạch', tone: 'rose' },
  XAC_NHAN_LAI_RELEASE_1: { ten: 'Release 1 xác nhận lại' },
  REPLAN: { ten: 'Lập lại kế hoạch' },
  TRA_VE_KE_HOACH_SX: { ten: 'Sản xuất trả về Kế hoạch', tone: 'rose' },
  GOP_LENH_SX: { ten: 'Gộp lệnh cùng code phần' },
  DOI_CHUYEN: { ten: 'Đổi chuyền' },
  QUAN_TRI_LUI_VE: { ten: 'Quản trị phần in lùi về', tone: 'rose' },
};
function dongNhatKyLenh(l) {
  const ds = [
    ...(l.tests || []).map((t) => ({
      tg: t.tg, ten: `Test Run lần ${t.lan}`, nguoi: t.nguoi,
      tone: t.ket_qua === 'DAT' || t.ket_qua === 'KHONG_DAT_CHO_IN' ? 'emerald' : t.ket_qua === 'HUY' ? 'slate' : 'rose',
      phu: `${KQ_TEST[t.ket_qua] || t.ket_qua || ''}${t.ghi_chu ? ` · ${t.ghi_chu}` : ''}`,
    })),
    ...(l.nhat_ky || []).map((n) => {
      const boTest = n.hanh_dong === 'RELEASE_2' && n.bo_test_run === 'true';
      const m = NK_LENH[n.hanh_dong] || { ten: n.hanh_dong };
      return {
        tg: n.tg, nguoi: n.nguoi, tone: boTest ? 'slate' : (m.tone || 'emerald'),
        ten: boTest ? `Không test run${n.tu_lenh ? ` — ${n.tu_lenh} cộng vào lệnh này` : ''}`
          : n.dich ? `${m.ten} ${TEN_DICH_LUI[n.dich] || n.dich}` : m.ten,
        phu: [n.ly_do ? (boTest ? `Lý do: ${n.ly_do}` : n.ly_do) : '', !n.tu_lenh && n.cong_vao_lenh ? `cộng vào ${n.cong_vao_lenh}` : '']
          .filter(Boolean).join(' · '),
      };
    }),
  ];
  return ds.sort((a, b) => new Date(a.tg || 0) - new Date(b.tg || 0));
}
function NhatKy({ tieuDe, dong }) {
  if (!dong.length) return null;
  return (
    <details className="mt-1.5 border-t border-line/60 pt-1">
      <summary className="cursor-pointer select-none text-[10px] font-semibold text-primary">{tieuDe} ({dong.length})</summary>
      <div className="mt-1 space-y-1">
        {dong.map((d, i) => <DongMoc key={i} ten={d.ten} nguoi={d.nguoi} tg={d.tg} tone={d.tone} phu={d.phu} />)}
      </div>
    </details>
  );
}
const TEN_HUY = { OQC_TRA_VE_KCS: 'OQC trả về KCS' };
function dongNhatKyTem(tem) {
  return (tem.luot || []).map((x) => {
    const huy = x.tg_huy ? ` · ĐÃ HỦY${x.huy_nguon ? ` (${TEN_HUY[x.huy_nguon] || x.huy_nguon})` : x.huy_ly_do ? ` (${x.huy_ly_do})` : ''}` : '';
    if (x.buoc === 'KCS') {
      return { tg: x.tg, nguoi: x.nguoi, ten: 'KCS', tone: x.tg_huy ? 'slate' : 'emerald',
        phu: `kiểm ${fmtNum(x.sl)} · đạt ${fmtNum(x.dat)}${x.loi ? ` · hư ${fmtNum(x.loi)}` : ''}${huy}` };
    }
    if (x.buoc === 'SUA') {
      return { tg: x.tg, nguoi: x.nguoi, ten: 'Sửa', tone: x.tg_huy ? 'slate' : 'emerald',
        phu: `sửa ${fmtNum(x.sl)} · đạt ${fmtNum(x.dat)}${x.loi ? ` · hủy ${fmtNum(x.loi)}` : ''}${huy}` };
    }
    const dat = x.ket_qua === 'DAT';
    return { tg: x.tg, nguoi: x.nguoi, ten: `OQC (${x.nguon === 'SUA' ? 'Sửa' : 'KCS'})`, tone: x.tg_huy ? 'slate' : dat ? 'emerald' : 'rose',
      phu: `mẫu ${fmtNum(x.sl)} · đạt ${fmtNum(x.dat)} · ${dat ? 'Đạt' : 'Không đạt'}${huy}` };
  });
}

const DA_R2 = ['RELEASE_2', 'SAN_XUAT', 'HOAN_TAT', 'CHO_IN_XONG'];
// Lệnh ra Release 2 mà không có QA đạt ⇒ bỏ Test Run (§5.3): loại đợt Bổ sung / Mẫu SL · QA bấm "Không test run" ·
//   còn lại = SL < 100 hoặc phần in đang in tem lúc release.
function boTestRun(l) {
  if (l.test_qa || l.test?.qa || !DA_R2.includes(l.trang_thai)) return null;
  if (l.qa_bo_test) { // { tg, nguoi, ly_do } — 27/10/2026: ghi rõ người · giờ · lý do ngay ở bước Test Run
    const b = l.qa_bo_test;
    return ['QA bấm "Không test run"', [b.nguoi, b.tg ? fmtDateTime(b.tg) : ''].filter(Boolean).join(' · '),
      b.ly_do ? `Lý do: ${b.ly_do}` : ''].filter(Boolean).join(' — ');
  }
  const f = (l.feeds || []).find((x) => x.ma_loai_dot === 'BO_SUNG' || x.ma_loai_dot === 'MAU_SO_LUONG');
  if (f) return `Đợt ${f.loai_dot || (f.ma_loai_dot === 'BO_SUNG' ? 'bổ sung' : 'mẫu số lượng')}`;
  return 'SL < 100 / phần in đang in tem';
}
function lenhStages(l) {
  const tt = l.trang_thai;
  const bo = boTestRun(l);
  const test = (l.test_qa || l.test?.qa) ? { st: 'done', note: 'đạt' } : bo ? { st: 'skip', note: 'không qua', sub: bo } : { st: 'cur', note: 'chờ' };
  const sxXong = tt === 'HOAN_TAT';
  return [
    ...(l.vao_thang ? [{ key: 'KT', label: 'READY (Kỹ thuật)', st: 'skip', note: 'không qua', sub: 'ERP không cần KT · hệ thống tự xác nhận' }] : []),
    { key: 'R1', label: 'Release 1', st: 'done', who: l.vao_thang ? null : l.r1, sub: l.vao_thang ? 'Hệ thống tự release' : null },
    { key: 'TEST', label: 'Test Run', st: test.st, note: test.note, sub: test.sub, who: l.test?.qa || l.test?.cnsp },
    { key: 'R2', label: 'Release 2', st: tt === 'SAN_XUAT' || sxXong ? 'done' : tt === 'RELEASE_2' ? 'cur' : 'pending', who: l.r2 },
    { key: 'SX', label: 'Sản xuất', st: tt === 'SAN_XUAT' ? 'cur' : sxXong ? 'done' : 'pending' },
  ];
}
const ST_DOT = { done: 'bg-emerald-500', cur: 'bg-primary', skip: 'bg-amber-400', pending: 'bg-line' };
const ST_TXT = { done: 'text-ink', cur: 'text-primary font-semibold', skip: 'text-amber-600', pending: 'text-ink-soft' };

function LenhNode({ lenh, traVe, reg }) {
  const bo = boTestRun(lenh);
  const nhanThang = lenh.vao_thang ? (bo ? 'Vào thẳng SX · không qua KT + Test Run' : 'Vào thẳng KH · không qua KT') : bo ? 'Bỏ Test Run' : null;
  return (
    <Node title={`Đợt SX · ${lenh.ma_lenh_san_xuat}`} tone="sky" w={196}>
      {lenh.feeds.map((f) => (
        <div key={f.dot_vai_ve_id} className="text-[11px]">
          <span className="text-ink-soft">Vải về </span><b>{fmtNum(f.so_luong_vai_ve)}</b>
          <span className="text-ink-soft"> · vào SX </span><b>{fmtNum(f.so_luong)}</b>
        </div>
      ))}
      <div className="my-1 flex flex-wrap gap-1">
        {nhanThang && <Badge tone="warning">{nhanThang}</Badge>}
        {lenh.feeds.length >= 2 && <Badge tone="info">Gộp {lenh.feeds.length} đợt</Badge>}
        {lenh.giai_doan === 'EP_UI' && <Badge tone="warning">Ép ủi</Badge>}
      </div>
      <Q label="SL release" v={lenh.so_luong_release} tone="text-primary" />
      <div className="mt-1.5 border-t border-line/60 pt-1">
        {lenhStages(lenh).map((s) => (
          <div key={s.key} className="py-px">
            <div className="flex items-center gap-1.5 text-[10px]">
              <span className={`h-1.5 w-1.5 rounded-full ${ST_DOT[s.st]}`} />
              <span className={ST_TXT[s.st]}>{s.label}</span>
              {s.note && <span className={`ml-auto ${s.st === 'skip' ? 'text-amber-600' : s.st === 'done' ? 'text-emerald-600' : 'text-ink-soft'}`}>{s.note}</span>}
            </div>
            {s.sub && <div className="pl-3 text-[9px] leading-tight text-amber-600">{s.sub}</div>}
            {(s.who?.nguoi || s.who?.tg) && (
              <div className="pl-3 text-[9px] leading-tight text-ink-soft">
                {s.who.nguoi ? <span className="text-ink">{s.who.nguoi}</span> : null}
                {s.who.tg ? <span className="tabular-nums"> · {fmtDateTime(s.who.tg)}</span> : null}
              </div>
            )}
          </div>
        ))}
      </div>
      <NhatKy tieuDe="Các lần xác nhận / trả về" dong={dongNhatKyLenh(lenh)} />
      {dsTraVe(traVe, reg)}
    </Node>
  );
}

// Ô "VÀO THẲNG" (19/10/2026): các đợt vải ERP báo KHÔNG cần kiểm tra KT, hệ thống tự xác nhận READY + tự release
//   ⇒ nhánh riêng từ ô Phần in, KHÔNG treo dưới READY. `sx` = mọi lệnh của nhánh cũng bỏ Test Run ⇒ vào thẳng SX.
function VaoThangNode({ dots, sx }) {
  return (
    <Node title={`Vào thẳng ${sx ? 'Sản xuất' : 'Kế hoạch'} · không qua KT`} tone="amber" w={196}>
      {(dots || []).map((d) => (
        <div key={d.id} className="text-[11px]">
          <span className="text-ink-soft">Vải về </span><b>{fmtNum(d.so_luong_vai_ve)}</b>
          {d.loai_dot && <span className="text-ink-soft"> · {d.loai_dot}</span>}
          {d.tg_ready && <span className="text-[10px] text-ink-soft"> · {fmtDateTime(d.tg_ready)}</span>}
        </div>
      ))}
      <div className="mt-1 border-t border-line/60 pt-1 text-[10px] leading-tight text-amber-700 dark:text-amber-300">
        ERP: không cần kiểm tra KT — hệ thống tự xác nhận READY{sx ? ', bỏ Test Run' : ''}
      </div>
    </Node>
  );
}

// MÃ TEM ĐANG TÌM (08/11/2026 — ô tìm nhận mã tem): danh sách `ma_tem` ứng viên của từ khóa (nhãn 15/16 ⇒ tem gốc, tem 17 /
//   13 mã riêng — `maTemUngVien`). Tem khớp (hoặc tem 17 của nó khớp) được viền xanh + nhãn "Tem đang tìm" + tự cuộn tới.
const TemTimContext = createContext([]);
const khopTemTim = (tem, ds) => !!tem && ds.length > 0
  && [tem.ma_tem, ...(tem.tem_con || []).map((c) => c.ma_tem)].some((m) => m && ds.includes(String(m).toUpperCase()));

// Nút "Sản xuất · Chờ khô" (kèm thời gian phơi).
function TemNode({ tem }) {
  const khoLabel = tem.trang_thai === 'DANG_PHOI' ? 'Đang phơi' : tem.trang_thai === 'IN' ? 'Mới in' : 'Đã khô';
  const dur = mins(tem.tg_bd_phoi, tem.tg_kt_phoi);
  const khop = khopTemTim(tem, useContext(TemTimContext));
  const oRef = useRef(null);
  useEffect(() => {
    if (khop && oRef.current) oRef.current.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
  }, [khop]);
  return (
    <div ref={oRef} className={khop ? 'rounded-xl ring-2 ring-primary ring-offset-2 ring-offset-surface' : undefined}>
    <Node title="Sản xuất · Chờ khô" tone="amber" w={168}>
      {khop && <div className="mb-1"><Badge tone="info">Tem đang tìm</Badge></div>}
      <div className="mb-1 flex items-center gap-1.5">
        <span className="font-mono text-[11px] font-bold text-ink">{tem.ma_tem}</span>
        <Badge tone={TEM_TONE[tem.trang_thai] || 'default'}>{khoLabel}</Badge>
      </div>
      <Q label="SL in" v={tem.so_luong} />
      {tem.ten_chuyen && <div className="text-[10px] text-ink-soft">{tem.ten_chuyen}</div>}
      {tem.tg_bd_phoi && (
        <div className="mt-1 border-t border-line/60 pt-1 text-[10px] text-ink-soft">
          🕒 Phơi {khoangPhoi(tem.tg_bd_phoi, tem.tg_kt_phoi)}{dur != null ? ` (${dur}′)` : ''}
        </div>
      )}
    </Node>
    </div>
  );
}
// KCS node — kèm khối "trả về" (nếu OQC đã trả tem về kiểm lại) đặt ngay dưới, có mũi tên quay về + kết quả OQC.
function KcsNode({ tem, label = 'KCS', traVe }) {
  const kiem = (tem.sl_kcs_dat || 0) + (tem.sl_kcs_sua || 0) + (tem.sl_kcs_huy || 0);
  return (
    <Node title={label} tone="sky" w={148}>
      {kiem > 0 ? (
        <>
          <Q label="Kiểm" v={kiem} />
          <Q label="Đạt" v={tem.sl_kcs_dat} tone="text-emerald-600" />
          {tem.sl_kcs_sua > 0 && <Q label="Sửa" v={tem.sl_kcs_sua} tone="text-amber-600" />}
          {tem.sl_kcs_huy > 0 && <Q label="Hủy" v={tem.sl_kcs_huy} tone="text-danger" />}
          <Who nguoi={tem.kcs_nguoi} tg={tem.kcs_tg} />
        </>
      ) : <span className="text-[11px] text-ink-soft">Chờ KCS</span>}
      <ReturnBack items={traVe} />
      <NhatKy tieuDe="Các lượt KCS · Sửa · OQC" dong={dongNhatKyTem(tem)} />
    </Node>
  );
}
// `rejected` = OQC lần này KHÔNG ĐẠT (sẽ trả về) → đổi nhãn SL + màu; ô "Trả về" nằm RIÊNG ở chuỗi.
function OqcNode({ nguon, qty, bocMau, bocMauDat, nguoi, tg, rejected }) {
  return (
    <Node title={`OQC (${nguon})`} tone={rejected ? 'danger' : 'violet'} w={150}>
      {rejected
        ? <Q label="OQC (không đạt)" v={qty} tone="text-danger" />
        : <Q label="Qua OQC" v={qty} tone="text-emerald-600" />}
      {bocMau > 0 && <Q label="Bốc mẫu" v={bocMau} />}
      {bocMauDat > 0 && <Q label="Mẫu đạt" v={bocMauDat} tone="text-emerald-600" />}
      <Who nguoi={nguoi} tg={tg} />
    </Node>
  );
}
function GiaoNode({ nguon, lan = 0, qty, nguoi, tg, phieu }) {
  return (
    <Node title={`Giao (${nguon})${lan ? ` · lần ${lan}` : ''}`} tone="emerald" w={150}>
      <Q label="Đã giao" v={qty} tone="text-emerald-600" />
      {phieu && <div className="text-[10px] text-ink-soft">Phiếu {phieu}</div>}
      <Who nguoi={nguoi} tg={tg} />
    </Node>
  );
}

// Phần đã QUA OQC mà CHƯA GIAO (19/10/2026): trước đây sơ đồ dừng ở ô OQC, không biết hàng đang nằm đâu. `daTich` =
//   Giao nhận đã tích (chờ in phiếu giao) / chưa tích (đang ở hàng đợi Chờ GN tích).
function ChoGiaoNode({ nguon, qty, daTich }) {
  return (
    <Node title={`Chờ giao (${nguon})`} tone="slate" w={150}>
      <Q label="Chờ giao" v={qty} tone="text-amber-600" />
      <div className="text-[10px] text-ink-soft">{daTich ? 'GN đã tích · chờ in phiếu giao' : 'Chờ Giao nhận tích tem'}</div>
    </Node>
  );
}

// Đoạn OQC → các LẦN GIAO (giao trước/giao sau) của 1 nguồn: nhiều lần giao → rẽ nhánh từ OQC. `choGiao` = { qty, daTich }:
//   còn hàng đã qua OQC chưa giao ⇒ thêm 1 nhánh "Chờ giao".
function oqcGiaoSeg(nguon, oqcProps, giaoRecs, choGiao = null) {
  const oqcNode = <OqcNode nguon={nguon} {...oqcProps} />;
  const giaoNodes = giaoRecs.map((g, i) => (
    <GiaoNode key={i} nguon={nguon} lan={giaoRecs.length > 1 ? i + 1 : 0}
      qty={g.so_luong_giao} nguoi={g.nguoi} tg={g.tg} phieu={g.ma_phieu_giao} />
  ));
  if (choGiao && choGiao.qty > 0) giaoNodes.push(<ChoGiaoNode key="cho" nguon={nguon} qty={choGiao.qty} daTich={choGiao.daTich} />);
  if (!giaoNodes.length) return oqcNode;
  return <Fork parent={oqcNode} items={giaoNodes} />;
}
const tongGiao = (recs) => recs.reduce((s, g) => s + (Number(g.so_luong_giao) || 0), 0);

// HÀNG SỬA ĐẠT từ mig 091 nằm trên TEM 17 riêng (tem con — BE gắn vào `tem.tem_con`): OQC / tích / giao ghi trên chính
// tem 17 (OQC `nguon='KCS'` của tem 17), KHÔNG còn ở `sl_oqc_dat_sua` của tem gốc. Gộp số của danh sách tem con `cons`
// (+ phần cũ ghi trên tem gốc `oqcCu` / `giaoCu` cho dữ liệu trước mig 091) thành props cho nhánh Sửa.
function suaTuTemCon(cons, oqcCu, giaoCu) {
  const oqcQty = (oqcCu.qty || 0) + cons.reduce((s, c) => s + (Number(c.sl_oqc_dat) || 0), 0);
  const cuoi = [...cons].filter((c) => c.oqc_kcs_tg).sort((a, b) => new Date(b.oqc_kcs_tg) - new Date(a.oqc_kcs_tg))[0];
  const bocMau = (oqcCu.bocMau || 0) + cons.reduce((s, c) => s + (Number(c.oqc_kcs_boc_mau) || 0), 0);
  const bocMauDat = (oqcCu.bocMauDat || 0) + cons.reduce((s, c) => s + (Number(c.oqc_kcs_boc_mau_dat) || 0), 0);
  const giao = [...giaoCu, ...cons.flatMap((c) => c.giao_records || [])];
  const conCho = cons.filter((c) => (Number(c.sl_oqc_dat) || 0) > tongGiao(c.giao_records || []));
  return {
    oqc: { qty: oqcQty, bocMau, bocMauDat, nguoi: cuoi ? cuoi.oqc_kcs_nguoi : oqcCu.nguoi, tg: cuoi ? cuoi.oqc_kcs_tg : oqcCu.tg },
    giao,
    choGiao: { qty: Math.max(oqcQty - tongGiao(giao), 0), daTich: conCho.length > 0 && conCho.every((c) => c.da_tich_giao) },
    maTem: cons.map((c) => c.ma_tem),
  };
}

// Nhánh Sửa → OQC(Sửa) → các lần giao / chờ giao (dùng chung cho cả 2 chế độ). `maTem17` = mã tem 17 của lượt sửa đạt.
function suaBranch(suaQty, suaDat, suaHuy, nguoi, tg, oqcSuaProps, giaoRecSua, traVeSua, choGiao = null, maTem17 = []) {
  return (
    <Chain nodes={[
      <Node key="s" title="Sửa" tone="amber" w={150}>
        <Q label="SL sửa" v={suaQty} />
        {suaDat != null && <Q label="Sửa đạt" v={suaDat} tone="text-emerald-600" />}
        {suaHuy > 0 && <Q label="Sửa hủy" v={suaHuy} tone="text-danger" />}
        {maTem17.length > 0 && <div className="font-mono text-[10px] text-ink-soft">Tem 17: {maTem17.join(', ')}</div>}
        <Who nguoi={nguoi} tg={tg} />
        <ReturnBack items={traVeSua} />
      </Node>,
      oqcGiaoSeg('Sửa', oqcSuaProps, giaoRecSua, choGiao),
    ]} />
  );
}

// Cây 1 tem. Nếu KIỂM 1 lần → KCS →(đạt) OQC→Giao / (lỗi) Sửa→OQC→Giao.
// Nếu KIỂM NHIỀU LẦN (kiểm trước để giao trước) → KCS TỔNG rẽ ra các KCS con (từng lần kiểm),
// mỗi con → đạt→OQC→Giao(lần đó) / lỗi→Sửa→OQC→Giao.
function TemTree({ tem, reg }) {
  if (!tem) return <Node title="Sản xuất" tone="slate" w={150}><span className="text-[11px] text-ink-soft">Chưa in tem</span></Node>;
  const R = reg || (() => undefined);
  const oqcKcs = (tem.sl_oqc_dat || 0) - (tem.sl_oqc_dat_sua || 0);
  const oqcSua = tem.sl_oqc_dat_sua || 0;
  const gr = tem.giao_records || [];
  const giaoRecKcs = gr.filter((g) => g.nguon !== 'SUA');
  const giaoRecSua = gr.filter((g) => g.nguon === 'SUA');
  const kcsRecs = tem.kcs_records || [];
  const trv = tem.tra_ve || [];
  // 'OQC_PLL' (02/12/2026) = OQC trả về Phân loại lỗi ⇒ hàng đi nhánh lỗi (phân loại → sửa), không kiểm KCS lại.
  const laTraVeSua = (r) => r.loai === 'OQC_SUA' || r.loai === 'OQC_PLL';
  const traVeKcs = trv.filter((r) => !laTraVeSua(r)); // OQC trả về → kiểm KCS lại (cờ cũ 'OQC')
  const traVeSua = trv.filter(laTraVeSua); // OQC trả về → (phân loại lỗi →) sửa lại
  // 2 loại tem con: tem 17 của lượt Sửa (nhánh Sửa, `suaTuTemCon`) · tem 17 của lượt KCS MỘT PHẦN (mig 122) — OQC / giao
  //   của lượt đó nằm trên chính tem 17 nên nhánh "đạt" của lượt đọc từ đây, không đọc từ tem gốc.
  const cons = (tem.tem_con || []).filter((c) => !c.kcs_tach_id);
  const consKcs = (tem.tem_con || []).filter((c) => c.kcs_tach_id);
  const temConCua = (r) => consKcs.find((c) => c.kcs_tach_id === r.id);

  if (kcsRecs.length >= 2 || consKcs.length > 0) {
    // Gán các lần giao cho từng lần kiểm theo THỨ TỰ thời gian (kiểm trước ↔ giao trước).
    // Lần kiểm ĐÃ QUA OQC (KHÔNG bị trả về) mới thực sự có hàng đi GIAO → loại lần bị trả về khỏi map giao.
    const datRecs = kcsRecs.filter((r, idx) => (r.so_luong_dat || 0) > 0 && !traVeKcs[idx] && !temConCua(r));
    const suaRecs = kcsRecs.filter((r) => Math.max((r.so_luong_loi || 0) - (r.so_luong_huy || 0), 0) > 0);
    const giaoMap = new Map(); // record -> { kcs:[], sua:[] }
    kcsRecs.forEach((r) => giaoMap.set(r, { kcs: [], sua: [] }));
    giaoRecKcs.forEach((g, i) => { const r = datRecs[Math.min(i, datRecs.length - 1)]; if (r) giaoMap.get(r).kcs.push(g); });
    giaoRecSua.forEach((g, i) => { const r = suaRecs[Math.min(i, suaRecs.length - 1)]; if (r) giaoMap.get(r).sua.push(g); });

    const kcsBox = (r, i) => {
      const dat = r.so_luong_dat || 0;
      const sua = Math.max((r.so_luong_loi || 0) - (r.so_luong_huy || 0), 0);
      const huy = r.so_luong_huy || 0;
      const kiem = r.so_luong_kiem || (dat + (r.so_luong_loi || 0) + huy);
      return (
        <Node title={`KCS lần ${i + 1}`} tone="sky" w={150}>
          <Q label="Kiểm" v={kiem} />
          <Q label="Đạt" v={dat} tone="text-emerald-600" />
          {sua > 0 && <Q label="Sửa" v={sua} tone="text-amber-600" />}
          {huy > 0 && <Q label="Hủy" v={huy} tone="text-danger" />}
          {temConCua(r) && <div className="font-mono text-[10px] text-ink-soft">Tem 17: {temConCua(r).ma_tem}</div>}
          <Who nguoi={r.nguoi} tg={r.tg} />
        </Node>
      );
    };
    // Rẽ nhánh song song: mỗi lần kiểm là 1 nhánh của KCS tổng.
    // Lần bị OQC TRẢ VỀ → OQC(không đạt) + thêm ĐÚNG 1 NHÁNH TRẢ VỀ (mũi tên đỏ) tới ô "Trả về".
    const kcsChildren = kcsRecs.map((r, i) => {
      const dat = r.so_luong_dat || 0;
      const sua = Math.max((r.so_luong_loi || 0) - (r.so_luong_huy || 0), 0);
      const gm = giaoMap.get(r) || { kcs: [], sua: [] };
      const cKcs = temConCua(r);
      const rej = !!traVeKcs[i] && !cKcs;
      const conNode = kcsBox(r, i);
      const xKcs = cKcs ? suaTuTemCon([cKcs], {}, []) : null;
      // Lần bị OQC TRẢ VỀ: OQC(không đạt) + ô Trả về PHÍA TRÊN; mũi tên Trả về→KCS tổng do SVG overlay vẽ.
      const dBranch = xKcs ? oqcGiaoSeg('KCS', xKcs.oqc, xKcs.giao, xKcs.choGiao) : rej ? (
        <OqcRejectedBranch
          oqc={<OqcNode nguon="KCS" qty={dat} nguoi={tem.oqc_kcs_nguoi} tg={tem.oqc_kcs_tg} rejected />}
          ret={<ReturnBox item={traVeKcs[i]} />}
          retRef={R(`ret-${tem.tem_id}-${i}`)} />
      ) : (dat > 0 ? oqcGiaoSeg('KCS', { qty: dat, nguoi: tem.oqc_kcs_nguoi, tg: tem.oqc_kcs_tg }, gm.kcs) : null);
      // Tem 17 gán cho các lần kiểm có hàng sửa theo THỨ TỰ (như giao) — lần cuối nhận phần dư.
      const iSua = suaRecs.indexOf(r);
      const consR = iSua < 0 ? [] : cons.filter((c, j) => Math.min(j, suaRecs.length - 1) === iSua);
      const sx = consR.length ? suaTuTemCon(consR, {}, gm.sua) : null;
      const sBranch = sua > 0 ? (sx
        ? suaBranch(sua, null, 0, tem.sua_nguoi, tem.sua_tg, sx.oqc, sx.giao, undefined, sx.choGiao, sx.maTem)
        : suaBranch(sua, null, 0, tem.sua_nguoi, tem.sua_tg, { qty: sua, nguoi: tem.oqc_sua_nguoi, tg: tem.oqc_sua_tg }, gm.sua)) : null;
      if (!dBranch && !sBranch) return conNode;
      return <Fork key={i} parent={conNode} items={[dBranch, sBranch]} />;
    });
    return (
      <div className="flex items-center">
        <TemNode tem={tem} />
        <Link />
        <Fork parent={<span ref={R(`kt-${tem.tem_id}`)} className="inline-flex">{<KcsNode tem={tem} label="KCS tổng" />}</span>} items={kcsChildren} />
      </div>
    );
  }

  // Kiểm 1 lần (mặc định)
  const branchKcs = tem.sl_kcs_dat > 0
    ? oqcGiaoSeg('KCS', { qty: oqcKcs, bocMau: tem.oqc_kcs_boc_mau, bocMauDat: tem.oqc_kcs_boc_mau_dat, nguoi: tem.oqc_kcs_nguoi, tg: tem.oqc_kcs_tg },
      giaoRecKcs, { qty: Math.max(oqcKcs - tongGiao(giaoRecKcs), 0), daTich: !!tem.da_tich_giao })
    : null;
  const sx = suaTuTemCon(cons,
    { qty: oqcSua, bocMau: tem.oqc_sua_boc_mau, bocMauDat: tem.oqc_sua_boc_mau_dat, nguoi: tem.oqc_sua_nguoi, tg: tem.oqc_sua_tg }, giaoRecSua);
  const branchSua = tem.sl_kcs_sua > 0
    ? suaBranch(tem.sl_kcs_sua, tem.sl_sua_dat, tem.sl_sua_huy, tem.sua_nguoi, tem.sua_tg, sx.oqc, sx.giao, traVeSua, sx.choGiao, sx.maTem)
    : null;

  return (
    <div className="flex items-center">
      <TemNode tem={tem} />
      <Link />
      <Fork parent={<KcsNode tem={tem} traVe={traVeKcs} />} items={[branchKcs, branchSua]} />
    </div>
  );
}

export default function TinhTrangTramPage() {
  const { toast, show } = useToast();
  const [list, setList] = useState([]);
  const [idx, setIdx] = useState(0);
  const [search, setSearch] = useState('');
  const [graph, setGraph] = useState(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [dangTaiPdf, setDangTaiPdf] = useState(false);
  const khoiSoDoRef = useRef(null);
  // Deep-link từ nút Quét (bottom nav): ?q=<code phần> → tự điền ô tìm kiếm → hiện sơ đồ.
  const [searchParams] = useSearchParams();
  useEffect(() => { const q = searchParams.get('q'); if (q) setSearch(q); }, [searchParams]);
  // Overlay SVG: nối ô "Trả về" → ô "KCS tổng" (khác nhánh) theo vị trí DOM thật.
  const graphWrapRef = useRef(null);
  const boxRefs = useRef({});
  const [svg, setSvg] = useState({ w: 0, h: 0, lines: [] });
  const reg = useCallback((key) => (el) => {
    if (el) boxRefs.current[key] = el; else delete boxRefs.current[key];
  }, []);
  const tvDich = useRef({}); // id lần trả về → chỉ số chu kỳ READY được làm lại (mũi tên `tv-` → `rd-`)
  const recomputeArrows = useCallback(() => {
    const wrap = graphWrapRef.current;
    if (!wrap) return;
    const wr = wrap.getBoundingClientRect();
    const boxes = boxRefs.current;
    const lines = [];
    // Trả về TRƯỚC SX → READY được làm lại: từ cạnh trái khối trả về sang trái 1 nấc, đi dọc tới trên ô READY,
    //   ngang tới giữa ô rồi xuống (đầu mũi tên chỉ vào ô). Mỗi mũi tên lệch 5px để không chồng nhau.
    let k = 0;
    Object.keys(boxes).forEach((key) => {
      if (!key.startsWith('tv-')) return;
      const dich = tvDich.current[key.slice(3)];
      const fromEl = boxes[key]; const toEl = dich != null ? boxes[`rd-${dich}`] : null;
      if (!fromEl || !toEl) return;
      const fb = fromEl.getBoundingClientRect(); const tb = toEl.getBoundingClientRect();
      // Ô READY đích nằm BÊN PHẢI khối (khối đặt ở ô Phần in, sát mép trái sơ đồ) ⇒ thoát ra cạnh PHẢI, không thì trái.
      const tx = tb.left - wr.left + tb.width / 2; const ty = tb.top - wr.top;
      const benPhai = tx > fb.right - wr.left;
      const fx = (benPhai ? fb.right : fb.left) - wr.left; const fy = fb.top - wr.top + fb.height / 2;
      const lx = benPhai ? fx + 10 + k * 5 : fx - 10 - k * 5; const ly = Math.max(2, ty - 12 - k * 5);
      lines.push({ key, pts: `${fx},${fy} ${lx},${fy} ${lx},${ly} ${tx},${ly} ${tx},${ty}` });
      k += 1;
    });
    Object.keys(boxes).forEach((key) => {
      if (!key.startsWith('ret-')) return;
      const rest = key.slice(4); // "<temId>-<i>"
      const temId = rest.slice(0, rest.lastIndexOf('-'));
      const retEl = boxes[key]; const ktEl = boxes[`kt-${temId}`];
      if (!retEl || !ktEl) return;
      const rb = retEl.getBoundingClientRect(); const kb = ktEl.getBoundingClientRect();
      const retCx = rb.left - wr.left + rb.width / 2;
      const retTop = rb.top - wr.top;
      const ktCx = kb.left - wr.left + kb.width / 2;
      const ktTop = kb.top - wr.top;
      const topY = Math.max(2, Math.min(retTop, ktTop) - 14);
      // Trả về (đỉnh) → lên → sang trái → xuống VÀO KCS tổng (đầu mũi tên chỉ xuống).
      lines.push({ key, pts: `${retCx},${retTop} ${retCx},${topY} ${ktCx},${topY} ${ktCx},${ktTop}` });
    });
    // ⚠ offset* (khung bố cục) chứ KHÔNG scroll*: scroll* tính cả chính lớp SVG ⇒ xem 1 sơ đồ cao rồi sang sơ đồ thấp,
    //   SVG giữ chiều cao cũ mãi mãi ⇒ khung hiện thanh cuộn dọc thừa (đo 19/10/2026: 1.143px trên khung 229px).
    const w = wrap.offsetWidth; const h = wrap.offsetHeight;
    setSvg((prev) => (JSON.stringify(prev) === JSON.stringify({ w, h, lines }) ? prev : { w, h, lines }));
  }, []);

  // Tìm rỗng → 1 phần in ĐANG Ở TRẠM GIAO mới nhất (fallback: mới nhất theo đợt vải);
  // có nhập → tối đa 30 khớp (KHÔNG tải hết vài ngàn phần in).
  // `giuChon`: tải lại NGẦM do socket thì phải GIỮ phần in đang xem. Trước đây luôn `setIdx(0)` nên
  // cứ có sự kiện là nhảy về phần in đầu tiên — đang xem dở là mất chỗ, và lớp SVG vẽ mũi tên phải đo
  // lại toàn bộ ⇒ nhìn ra là nháy. Đổi ô tìm kiếm thì vẫn về đầu (đúng ý người dùng).
  // ⚠ Đọc chỉ số đang xem qua `idxRef` chứ KHÔNG đưa `idx` vào deps — nếu không `loadList` đổi mỗi
  // lần bấm sang phần in khác ⇒ `useEffect([loadList])` bắn request thừa.
  const loadList = useCallback(async (giuChon = false) => {
    try {
      const l = await listTinhTrangPhanIn({ search, limit: search.trim() ? 30 : 1 });
      const items = l.data.items;
      const dangXem = giuChon ? listRef.current[idxRef.current] : null;
      const i = dangXem ? items.findIndex((x) => x.id === dangXem.id) : -1;
      setList(items);
      setIdx(i >= 0 ? i : 0);
    } catch (e) { if (!giuChon) show(e.message || 'Lỗi tải', 'error'); }
  }, [search, show]);

  useEffect(() => { const t = setTimeout(loadList, 300); return () => clearTimeout(t); }, [loadList]);
  useSocketReload(['dashboard:refresh', 'production:updated'], () => loadList(true), 500);

  const current = list[idx];
  const idxRef = useRef(idx); idxRef.current = idx;
  const listRef = useRef(list); listRef.current = list;

  useEffect(() => {
    if (!current) { setGraph(null); return undefined; }
    let alive = true;
    getTinhTrangGraph(current.id).then((r) => { if (alive) setGraph(r.data); }).catch(() => {});
    return () => { alive = false; };
  }, [current?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const taiPdf = async () => {
    setDangTaiPdf(true);
    try {
      await taiSoDoPdf({ khoi: khoiSoDoRef.current, maPhan: graph?.phan_in?.ma_phan, veLaiMuiTen: recomputeArrows });
      show('Đã tải sơ đồ PDF');
    } catch (e) {
      show(e.message || 'Không tạo được file PDF', 'error');
    } finally { setDangTaiPdf(false); }
  };

  const go = (delta) => setIdx((i) => (list.length ? (i + delta + list.length) % list.length : 0));
  // Quét QR code phần / mã vạch tem → điền ô tìm kiếm → ra phần in. Giữ NGUYÊN mã quét (backend tự suy nhãn 16 ⇒ tem
  //   gốc 15); bản cũ đổi mọi mã ERP sang `15…` nên quét tem 17 / 13 (mã riêng) ra mã của tem khác.
  const onScan = (code) => { setScanOpen(false); const c = String(code || '').trim(); if (c) setSearch(c); };
  const temTim = useMemo(() => (search.trim() ? maTemUngVien(search).map((x) => x.toUpperCase()) : []), [search]);

  const vaoThang = graph ? graph.vao_thang : null;
  const traVe = graph ? graph.tra_ve || [] : [];
  tvDich.current = Object.fromEntries(traVe.filter((r) => r.t_cycle != null).map((r) => [r.id, r.t_cycle]));
  const traVeLenh = (id) => traVe.filter((r) => r.o_lenh === id);
  const traVeCycle = (ci) => traVe.filter((r) => !r.o_lenh && r.o_cycle === ci);
  const traVeLe = traVe.filter((r) => !r.o_lenh && r.o_cycle == null); // trước lần READY đầu / không có READY để gắn
  const allLenh = graph ? [...graph.ready_cycles.flatMap((c) => c.lenh), ...(vaoThang ? vaoThang.lenh : [])] : [];
  const agg = graph ? allLenh.reduce((a, l) => {
    a.release += l.so_luong_release || 0;
    l.tems.forEach((t) => {
      a.in += t.so_luong || 0; a.kcs_dat += t.sl_kcs_dat || 0; a.sua += t.sl_kcs_sua || 0;
      a.sua_dat += t.sl_sua_dat || 0; a.oqc_dat += t.sl_oqc_dat || 0; a.giao += t.sl_da_giao || 0;
      a.huy += (t.sl_kcs_huy || 0) + (t.sl_sua_huy || 0);
      a.tra_ve += (t.tra_ve || []).length;
      // Hàng sửa đạt đi OQC / giao trên tem 17 (tem con) — cộng vào cho dải tổng khớp sơ đồ.
      (t.tem_con || []).forEach((c) => { a.oqc_dat += c.sl_oqc_dat || 0; a.giao += c.sl_da_giao || 0; });
    });
    return a;
  }, { release: 0, in: 0, kcs_dat: 0, sua: 0, sua_dat: 0, oqc_dat: 0, giao: 0, huy: 0, tra_ve: 0 }) : null;

  // Sau khi vẽ cây (mọi lần render / resize) → tính lại toạ độ mũi tên overlay (guard chống lặp trong recompute).
  useLayoutEffect(() => {
    const id = requestAnimationFrame(recomputeArrows);
    return () => cancelAnimationFrame(id);
  });
  useEffect(() => {
    const on = () => recomputeArrows();
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, [recomputeArrows]);

  // 1 đợt SX → cây tem.
  const lenhTree = (l) => (
    <Fork key={l.id} parent={<LenhNode lenh={l} traVe={traVeLenh(l.id)} reg={reg} />}
      items={(l.tems.length ? l.tems : [null]).map((t, i) => <TemTree key={t ? t.tem_id : `x${i}`} tem={t} reg={reg} />)} />
  );
  const choRelease = (d, note) => (
    <Node key={d.id} title="Đợt vải chờ release" tone="slate" w={170}>
      <Q label="Vải về" v={d.so_luong_vai_ve} />
      <div className="text-[11px] text-amber-600">{note}</div>
    </Node>
  );
  // Mỗi CHU KỲ READY = 1 nhánh: ReadyNode → các đợt SX của chu kỳ đó (+ đợt vải chờ release).
  const cycleBranches = graph ? graph.ready_cycles.map((cy, ci) => (
    <Fork key={ci}
      parent={<ReadyNode checklists={cy.checklists} lan={graph.ready_cycles.length > 1 ? ci + 1 : 0} theoDot={cy.theo_dot} tuDong={cy.tu_dong}
        traVe={traVeCycle(ci)} reg={reg} nodeRef={reg(`rd-${ci}`)} />}
      items={[
        ...(cy.lenh_huy || []).map((l) => <LenhHuyNode key={`huy-${l.id}`} l={l} />),
        ...cy.lenh.map(lenhTree), ...(cy.pending || []).map((d) => choRelease(d, 'Chờ release (READY)')),
      ]} />
  )) : [];
  // Nhánh VÀO THẲNG (đợt ERP không cần KT) — đứng TRƯỚC các chu kỳ READY, nối thẳng từ ô Phần in.
  const thangBranch = vaoThang ? (
    <Fork key="thang"
      parent={<VaoThangNode dots={vaoThang.dots} sx={vaoThang.lenh.length > 0 && vaoThang.lenh.every((l) => boTestRun(l))} />}
      items={[...vaoThang.lenh.map(lenhTree), ...vaoThang.pending.map((d) => choRelease(d, 'Chờ hệ thống release'))]} />
  ) : null;
  const rootItems = [thangBranch, ...cycleBranches].filter(Boolean);
  const soDotThang = vaoThang ? vaoThang.dots.length : 0;

  return (
    <div>
      <div className="mb-4">
        <h1 className="text-xl font-bold text-ink">Sơ đồ phần in</h1>
        <p className="text-sm text-ink-soft">Nhập/quét QR code phần để xem sơ đồ cây: phần in → READY (theo từng lần) hoặc vào thẳng Kế hoạch → đợt sản xuất → tem → KCS → (OQC-KCS / Sửa→OQC-Sửa) → Giao.</p>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Icon name="search" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
          <input value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder="Nhập code phần / mã tem / đơn / màu / kích vải / kích phim..."
            className="h-11 w-full rounded-input border border-line bg-surface pl-9 pr-3 text-sm" />
        </div>
        <Button variant="secondary" icon="scan-line" onClick={() => setScanOpen(true)}>Quét code phần / tem</Button>
        <Button variant="secondary" icon="download" chiXemOk loading={dangTaiPdf} disabled={!graph} onClick={taiPdf}>Tải sơ đồ PDF</Button>
        {list.length > 1 && (
          <div className="flex items-center gap-1.5">
            <button onClick={() => go(-1)} className="rounded-control border border-line px-3 py-2 text-sm hover:bg-surface-muted"><Icon name="chevron-left" size={16} /></button>
            <span className="text-sm text-ink-soft tabular-nums">{idx + 1}/{list.length}</span>
            <button onClick={() => go(1)} className="rounded-control border border-line px-3 py-2 text-sm hover:bg-surface-muted"><Icon name="chevron-right" size={16} /></button>
          </div>
        )}
      </div>

      {!current ? (
        <div className="card p-12 text-center text-ink-soft">
          {search.trim() ? `Không tìm thấy phần in / tem khớp "${search.trim()}".` : 'Nhập code phần / mã tem hoặc quét để xem sơ đồ.'}
        </div>
      ) : !graph ? (
        <div className="card p-12 text-center text-ink-soft">Đang tải...</div>
      ) : (
        <TemTimContext.Provider value={temTim}>
        <div ref={khoiSoDoRef} className="card space-y-3 p-5">
          <div className="flex flex-wrap items-center gap-3 rounded-card border border-primary/30 bg-primary-wash px-4 py-3">
            <Icon name="package" size={20} className="text-primary" />
            <div>
              <div className="text-lg font-bold text-ink">{graph.phan_in.ma_phan}</div>
              <div className="text-sm text-ink-soft">{[graph.phan_in.ten_khach_hang, graph.phan_in.ma_don_hang, graph.phan_in.ma_hang].filter(Boolean).join(' · ')}</div>
              <div className="text-xs text-ink-soft">{[graph.phan_in.mau_vai, graph.phan_in.kich_vai, graph.phan_in.kich_phim].filter(Boolean).join(' · ')}</div>
            </div>
            <div className="ml-auto flex flex-wrap items-center gap-1.5">
              {graph.phan_in.la_in_kieng && <Badge tone="warning">In kiếng</Badge>}
              <Badge tone="info">{graph.dot_vai.length} đợt vải</Badge>
              <Badge tone="default">{allLenh.length} đợt SX</Badge>
              {graph.ready_cycles.length > 1 && <Badge tone="warning">{graph.ready_cycles.length} lần READY</Badge>}
              {soDotThang > 0 && <Badge tone="warning">{soDotThang} đợt vào thẳng · không qua KT</Badge>}
              {traVe.length > 0 && <Badge tone="danger">↩ Trả về trước SX {traVe.length} lần</Badge>}
            </div>
          </div>

          {/* Tổng số lượng */}
          {agg && (agg.release > 0 || agg.in > 0) && (
            <div className="flex flex-wrap gap-2">
              {agg.release > 0 && <Badge tone="info">Release {fmtNum(agg.release)}</Badge>}
              {agg.in > 0 && <Badge tone="default">In {fmtNum(agg.in)} pcs</Badge>}
              {agg.kcs_dat > 0 && <Badge tone="success">KCS đạt {fmtNum(agg.kcs_dat)}</Badge>}
              {agg.sua > 0 && <Badge tone="warning">Qua sửa {fmtNum(agg.sua)}</Badge>}
              {agg.sua_dat > 0 && <Badge tone="success">Sửa đạt {fmtNum(agg.sua_dat)}</Badge>}
              {agg.huy > 0 && <Badge tone="danger">Tổng hủy {fmtNum(agg.huy)}</Badge>}
              {agg.tra_ve > 0 && <Badge tone="danger">↩ Bị trả về {fmtNum(agg.tra_ve)} lần</Badge>}
              {agg.oqc_dat > 0 && <Badge tone="success">OQC đạt {fmtNum(agg.oqc_dat)}</Badge>}
              {agg.giao > 0 && <Badge tone="success">Đã giao {fmtNum(agg.giao)}</Badge>}
              {agg.in > 0 && (agg.kcs_dat > 0 || agg.huy > 0) && <Badge tone="info">% sau kiểm {pct(agg.kcs_dat, agg.in)}%</Badge>}
              {agg.in > 0 && agg.sua_dat > 0 && <Badge tone="info">% sau sửa {pct(agg.kcs_dat + agg.sua_dat, agg.in)}%</Badge>}
            </div>
          )}

          {/* SƠ ĐỒ CÂY */}
          {/* Chú thích ký hiệu */}
          {rootItems.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-ink-soft">
              <span className="inline-flex items-center gap-1.5"><Link /> Đi tiếp</span>
              <span className="inline-flex items-center gap-1.5"><BackArrow /> <span className="text-danger">Bị trả về (nét đứt đỏ)</span></span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-amber-400" /> Không qua bước này</span>
            </div>
          )}

          {rootItems.length === 0 ? (
            <div className="py-4 text-center text-sm text-ink-soft">Phần in chưa có đợt sản xuất.</div>
          ) : (
            <div data-so-do-cuon className="overflow-x-auto pb-3">
              <div ref={graphWrapRef} className="relative flex items-center" style={{ minWidth: 'min-content' }}>
                {/* Lớp SVG vẽ mũi tên TRẢ VỀ → KCS tổng (nối 2 ô khác nhánh, theo vị trí DOM thật) */}
                <svg className="pointer-events-none absolute left-0 top-0 overflow-visible" width={svg.w} height={svg.h} aria-hidden="true">
                  <defs>
                    <marker id="tt-arrow" markerWidth="9" markerHeight="9" refX="6" refY="3.2" orient="auto">
                      <path d="M0,0 L6,3.2 L0,6.4 Z" fill="#EF4444" />
                    </marker>
                  </defs>
                  {svg.lines.map((ln) => (
                    <polyline key={ln.key} points={ln.pts} fill="none" stroke="#EF4444" strokeWidth="1.5" strokeDasharray="4 3" markerEnd="url(#tt-arrow)" />
                  ))}
                </svg>
                <Fork
                  parent={(
                    <Node title="Phần in" tone="primary" w={150}>
                      <div className="text-[11px] font-bold text-ink">{graph.phan_in.ma_phan}</div>
                      <div className="text-[10px] text-ink-soft">{graph.phan_in.mau_vai || ''}</div>
                      <Q label="Đợt vải" v={graph.dot_vai.length} />
                      <Q label="Đợt SX" v={allLenh.length} />
                      {dsTraVe(traVeLe, reg)}
                    </Node>
                  )}
                  items={rootItems}
                />
              </div>
            </div>
          )}
        </div>
        </TemTimContext.Provider>
      )}

      <QrScanner open={scanOpen} onClose={() => setScanOpen(false)} onResult={onScan} title="Quét QR code phần / mã vạch tem" />
      <Toast toast={toast} />
    </div>
  );
}
