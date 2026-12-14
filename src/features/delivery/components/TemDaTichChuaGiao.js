import { useCallback, useEffect, useMemo, useState } from 'react';
import Badge from '../../../components/common/Badge';
import Button from '../../../components/common/Button';
import Icon from '../../../components/common/Icon';
import { CongDoanDuoiTem } from '../../../components/common/CodePhanCongDoan';
import useSocketReload from '../../../hooks/useSocketReload';
import { listTemChoTich, boTichTemGiao } from '../../../services/deliveryService';
import { fmtNum, fmtDateTime } from '../../../utils/format';
import { chuanTim } from '../../../utils/timKiem';

// ─────────────────────────────────────────────────────────────────────────────
// TEM ĐÃ TÍCH MÀ CHƯA GIAO — ngăn thứ hai của modal "Quét / tích tem cho chuyến giao" (prop `nganPhu` của ScanCollectModal),
// dùng CHUNG cho 2 màn có modal đó (Giao hàng · Hệ thống › Chờ GN tích). "Hủy tích" = API bỏ tích sẵn có ⇒ tem rời Danh sách
// tem giao, về lại Chờ GN tích (giữa OQC và Giao). Tem đã nằm trong phiếu giao còn hiệu lực thì backend chặn, báo mã phiếu.
// `getCodes(r)` = các mã quét được của tem (nhãn 13/15/16/17) · `onDaHuy()` = trang tải ngầm lại danh sách của nó.
// ─────────────────────────────────────────────────────────────────────────────
const LA_CAM_UNG = typeof window !== 'undefined' && window.matchMedia
  ? window.matchMedia('(pointer: coarse)').matches : false;

export default function TemDaTichChuaGiao({ getCodes, onDaHuy }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [hoi, setHoi] = useState(null);     // tem_id đang hỏi lại "có chắc hủy không"
  const [dangHuy, setDangHuy] = useState(false);
  const [bao, setBao] = useState(null);     // { ok, text }

  const load = useCallback(async () => {
    try {
      const res = await listTemChoTich({ daTich: 1 });
      setRows((res.data && res.data.items) || []);
    } catch (e) {
      setBao({ ok: false, text: e.message || 'Không tải được danh sách tem đã tích' });
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  useSocketReload(['delivery:updated', 'quality:updated'], load);

  // Mới tích lên đầu — tem vừa tích lộn nằm ngay trên cùng.
  const ds = useMemo(() => {
    const k = chuanTim(q.trim());
    return rows
      .filter((r) => !k || chuanTim([...getCodes(r), r.khach_list, r.don_list, r.ma_hang, r.phan_list, r.mau_vai].join(' ')).includes(k))
      .sort((a, b) => new Date(b.tg_tich_giao || 0) - new Date(a.tg_tich_giao || 0));
  }, [rows, q, getCodes]);

  const huy = async (r) => {
    setDangHuy(true);
    try {
      const d = (await boTichTemGiao([r.tem_id])).data || {};
      const vuong = (d.vuong_phieu || [])[0];
      if (d.da_bo) setBao({ ok: true, text: `Đã hủy tích tem ${r.ma_tem} — tem về lại Chờ GN tích` });
      else if (vuong) setBao({ ok: false, text: `Tem ${r.ma_tem} đã nằm trong phiếu giao ${vuong.phieu} — hủy phiếu đó trước` });
      else setBao({ ok: false, text: `Tem ${r.ma_tem} đã được người khác hủy tích trước đó` });
      setHoi(null);
      await load();
      if (onDaHuy) onDaHuy();
    } catch (e) {
      setBao({ ok: false, text: e.message || 'Hủy tích thất bại' });
    } finally { setDangHuy(false); }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Icon name="search" size={16} className="shrink-0 text-ink-soft" />
        {/* `text-base` trên điện thoại: iOS tự phóng to trang khi ô nhập < 16px. Enter (đầu đọc) ⇒ bôi đen để quét đè tem kế. */}
        <input value={q} autoFocus={!LA_CAM_UNG} onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.select(); } }}
          placeholder="Quét / gõ mã tem cần hủy, khách, mã hàng, code phần…"
          className="min-w-0 flex-1 rounded-control border border-line bg-surface px-3 py-2 text-base text-ink outline-none focus:border-primary md:text-sm" />
      </div>

      {bao && (
        <div className={`flex items-center gap-1.5 text-sm ${bao.ok ? 'text-success' : 'text-danger'}`}>
          <Icon name={bao.ok ? 'check' : 'x'} size={14} className="shrink-0" />{bao.text}
        </div>
      )}

      <div className="rounded-control border border-line">
        <div className="border-b border-line bg-surface-muted px-3 py-2 text-xs font-semibold uppercase tracking-wide text-ink-soft">
          Đã tích, chưa giao ({q.trim() ? `${fmtNum(ds.length)}/${fmtNum(rows.length)}` : fmtNum(rows.length)})
        </div>
        {ds.length === 0 ? (
          <p className="px-3 py-4 text-center text-xs text-ink-soft">
            {loading ? 'Đang tải…' : rows.length ? 'Không có tem nào khớp' : 'Không có tem nào đã tích mà chưa giao'}
          </p>
        ) : (
          <ul className="max-h-[55vh] divide-y divide-line overflow-auto">
            {ds.map((r) => (
              <li key={r.tem_id} className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 ${hoi === r.tem_id ? 'bg-danger/5' : ''}`}>
                <div className="min-w-0 flex-1 leading-tight">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={r.la_tem_sua ? 'warning' : 'info'}>{r.ma_tem}</Badge>
                    <span className="text-sm font-medium text-ink">{fmtNum(r.con_giao)} pcs</span>
                    <CongDoanDuoiTem r={r} />
                  </div>
                  <div className="mt-1 text-xs text-ink">{[r.khach_list, r.ma_hang, r.phan_list, r.mau_vai].filter(Boolean).join(' · ') || '—'}</div>
                  <div className="text-xs text-ink-soft">Tích: {r.nguoi_tich_giao || '—'} · {fmtDateTime(r.tg_tich_giao)}</div>
                </div>
                {hoi === r.tem_id ? (
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-xs text-ink">Đưa tem về Chờ GN tích?</span>
                    <Button variant="danger" className="px-3 py-1.5 text-xs" loading={dangHuy} onClick={() => huy(r)}>Đồng ý hủy</Button>
                    <Button variant="ghost" chiXemOk className="px-3 py-1.5 text-xs" disabled={dangHuy} onClick={() => setHoi(null)}>Không</Button>
                  </div>
                ) : (
                  <Button variant="ghost" icon="undo" className="shrink-0 border border-danger/40 px-3 py-1.5 text-xs text-danger"
                    disabled={dangHuy} onClick={() => { setBao(null); setHoi(r.tem_id); }}>Hủy tích</Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
