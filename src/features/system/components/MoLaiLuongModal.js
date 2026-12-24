import { useCallback, useEffect, useMemo, useState } from 'react';
import Button from '../../../components/common/Button';
import Badge from '../../../components/common/Badge';
import Icon from '../../../components/common/Icon';
import Modal from '../../../components/common/Modal';
import Spinner from '../../../components/common/Spinner';
import { Field, Textarea } from '../../../components/common/controls';
import { fmtNum, fmtDate, fmtDateTime } from '../../../utils/format';
import { getLuongDaHuy, moLaiLuongQt } from '../../../services/quanTriPhanInService';

// ───────────────────────────────────────────────────────────────────────────
// MỞ LẠI LUỒNG ĐÃ HỦY (24/12/2026) — sơ đồ từng bước của lệnh: Lệnh → Phiếu chạy → mỗi tem 1 hàng (Tem → KCS → … → Phiếu giao).
// Bấm vào ô ĐÃ HỦY để chọn mở lại: tự chọn kèm các bước trước nó (`can` do BE tính); bỏ chọn ⇒ bỏ luôn các bước sau dựa vào nó.
// BE `phaninadmin/moLaiLuong.js` giữ toàn bộ luật (bước nào mở được, thứ tự chạy, lệnh nào đang giữ đợt vải) — đây chỉ vẽ + chọn.
// ───────────────────────────────────────────────────────────────────────────
const COT = [
  ['TEM', 'Tem in'], ['KCS', 'KCS'], ['PLL', 'Phân loại lỗi'], ['NHAN_SUA', 'Nhận sửa'], ['SUA', 'Sửa'], ['OQC', 'OQC'], ['TICH', 'Tích giao'], ['GIAO', 'Phiếu giao'],
];
const VE = { DANG_CHAY: 'đang chạy', HOAN_TAT: 'đã hoàn tất' };
const KIEU = {
  song: 'border-emerald-400 bg-emerald-50 text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200',
  chon: 'border-primary bg-primary-wash text-ink ring-2 ring-primary/40',
  huy: 'border-dashed border-ink-soft/50 bg-surface text-ink-soft hover:border-primary',
  chan: 'border-dashed border-danger/60 bg-danger/5 text-ink-soft',
};
const NHAN = { song: 'Đang có', chon: 'Sẽ mở lại', huy: 'Đã hủy', chan: 'Không mở được' };

const kieuCua = (x, chon) => (!x.huy ? 'song' : x.chan ? 'chan' : chon.has(x.key) ? 'chon' : 'huy');

function O({ x, chon, onBam }) {
  const k = kieuCua(x, chon);
  const bam = k === 'chon' || k === 'huy';
  const chu = [x.tg && `${fmtDateTime(x.tg)}${x.nguoi ? ` · ${x.nguoi}` : ''}`, x.huy && `Hủy ${x.huy.tg ? fmtDateTime(x.huy.tg) : ''}${x.huy.nguoi ? ` · ${x.huy.nguoi}` : ''}${x.huy.ly_do ? ` · ${x.huy.ly_do}` : ''}`, x.chan].filter(Boolean).join('\n');
  return (
    <button type="button" data-key={x.key} data-kieu={k} aria-pressed={k === 'chon'} disabled={!bam} onClick={() => onBam(x)} title={chu || undefined}
      className={`w-full rounded-lg border px-2 py-1.5 text-left text-xs leading-snug transition ${KIEU[k]} ${bam ? 'cursor-pointer' : 'cursor-default'}`}>
      <span className="flex items-center justify-between gap-1">
        <b className={`truncate text-ink ${k === 'huy' || k === 'chan' ? 'line-through decoration-ink-soft/60' : ''}`}>{x.ten}</b>
        {k === 'chon' && <Icon name="check" size={14} className="shrink-0 text-primary" />}
      </span>
      {x.mo_ta && <span className="block tabular-nums">{x.mo_ta}</span>}
      {x.phu && <span className="block text-[11px]">{x.phu}</span>}
      {x.tg && <span className="block truncate text-[11px] text-ink-soft">{fmtDateTime(x.tg)}{x.nguoi ? ` · ${x.nguoi}` : ''}</span>}
      <span className={`block text-[11px] font-semibold ${k === 'chon' ? 'text-primary' : k === 'chan' ? 'text-danger' : k === 'song' ? 'text-emerald-700 dark:text-emerald-300' : ''}`}>
        {NHAN[k]}{k === 'chon' && x.loai === 'PHIEU' && VE[x.ve] ? ` (${VE[x.ve]})` : ''}
      </span>
    </button>
  );
}

function SoDo({ lenh, chon, onBam, hienHet }) {
  const theo = (loai) => lenh.nodes.filter((x) => x.loai === loai);
  const [nLenh] = theo('LENH');
  const cots = COT.filter(([k]) => theo(k).length);
  const phieus = theo('PHIEU');
  const oCua = (loai, temId) => lenh.nodes.filter((x) => x.loai === loai && (loai === 'GIAO' ? x.tem_gocs.includes(temId) : x.tem_goc === temId));
  const tems = theo('TEM').filter((t) => hienHet || !t.huy || hangChinh(lenh, t.id, chon));
  const luoi = { gridTemplateColumns: `repeat(${cots.length}, minmax(0, 1fr))` };
  return (
    <div className="space-y-3" data-testid="so-do-mo-lai">
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-44"><O x={nLenh} chon={chon} onBam={onBam} /></div>
        {phieus.map((p) => (
          <div key={p.key} className="flex items-center gap-2">
            <Icon name="chevron-right" size={16} className="text-ink-soft" />
            <div className="w-44"><O x={p} chon={chon} onBam={onBam} /></div>
          </div>
        ))}
      </div>
      {tems.length > 0 && (
        <div className="overflow-x-auto rounded-control border border-line">
          <div style={{ minWidth: cots.length * 164 }}>
            <div className="grid gap-x-4 border-b border-line bg-surface-muted px-3 py-1.5 text-[11px] font-bold uppercase tracking-wide text-ink-soft" style={luoi}>
              {cots.map(([k, ten]) => <span key={k}>{ten}</span>)}
            </div>
            {tems.map((t) => {
              const cells = cots.map(([k]) => oCua(k, t.id));
              const het = cells.reduce((m, c, i) => (c.length ? i : m), 0);
              return (
                <div key={t.key} className="grid items-stretch gap-x-4 border-b border-line/60 px-3 py-2 last:border-b-0" style={luoi}>
                  {cells.map((ds, i) => (
                    <div key={cots[i][0]} className="relative flex flex-col justify-center gap-1">
                      {i > 0 && i <= het && <span aria-hidden="true" className="absolute -left-4 top-1/2 h-0.5 w-4 bg-ink-soft/40" />}
                      {!ds.length && i < het && <span aria-hidden="true" className="h-0.5 w-full bg-ink-soft/40" />}
                      {ds.map((x) => <O key={x.key} x={x} chon={chon} onBam={onBam} />)}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// Hàng tem đáng xem ngay: có bước đang chọn, hoặc thuộc lượt hủy gần nhất.
const hangChinh = (lenh, temId, chon) => {
  const md = new Set(lenh.mac_dinh);
  return lenh.nodes.some((x) => (chon.has(x.key) || md.has(x.key)) && (x.id === temId || x.tem_goc === temId));
};

export default function MoLaiLuongModal({ phanInId, maPhan, open, onClose, onDone, show }) {
  const [data, setData] = useState(null);
  const [lenhId, setLenhId] = useState(null);
  const [chon, setChon] = useState(new Set());
  const [huyLenh, setHuyLenh] = useState(new Set());
  const [hienHet, setHienHet] = useState(false);
  const [lyDo, setLyDo] = useState('');
  const [busy, setBusy] = useState(false);
  const [kq, setKq] = useState(null);

  const chonLenh = (l) => { setLenhId(l ? l.id : null); setChon(new Set(l ? l.mac_dinh : [])); setHuyLenh(new Set()); setHienHet(false); };
  const tai = useCallback(async (giuLenh) => {
    try {
      const d = (await getLuongDaHuy(phanInId)).data;
      setData(d);
      chonLenh((giuLenh && d.lenh.find((x) => x.id === giuLenh)) || (giuLenh ? null : d.lenh[0]) || null);
    } catch (e) { setData({ lenh: [] }); show(e.message || 'Không tải được sơ đồ', 'error'); }
  }, [phanInId, show]);
  useEffect(() => { if (open) { setData(null); setKq(null); setLyDo(''); tai(null); } }, [open, tai]);

  const lenh = data && data.lenh.find((x) => x.id === lenhId);
  const theoKey = useMemo(() => new Map(((lenh && lenh.nodes) || []).map((x) => [x.key, x])), [lenh]);
  // Chọn 1 bước ⇒ kèm mọi bước trước; bỏ 1 bước ⇒ bỏ mọi bước dựa vào nó.
  const bam = (x) => {
    const s = new Set(chon);
    if (!s.has(x.key)) {
      const cho = [x.key];
      while (cho.length) { const k = cho.pop(); if (!s.has(k)) { s.add(k); cho.push(...(theoKey.get(k).can || [])); } }
    } else {
      s.delete(x.key);
      for (let doi = true; doi;) { doi = false; for (const k of [...s]) if (theoKey.get(k).can.some((c) => !s.has(c))) { s.delete(k); doi = true; } }
    }
    setChon(s);
  };
  const coLenh = lenh && chon.has(`LENH:${lenh.id}`);
  const thieu = (lenh && coLenh && lenh.dot_thieu) || [];
  const vuongDot = thieu.filter((d) => d.con + lenh.xung_dot.filter((x) => huyLenh.has(x.id)).reduce((a, x) => a + (Number((x.theo_dot || {})[d.id]) || 0), 0) < d.can);
  const chan = lenh ? [...new Set(lenh.nodes.filter((x) => x.chan && !x.chan.startsWith('Vướng bước trước')).map((x) => `${x.ten}: ${x.chan}`))] : [];
  const temAn = lenh ? lenh.nodes.filter((x) => x.loai === 'TEM' && x.huy && !hangChinh(lenh, x.id, chon)).length : 0;

  const chay = async () => {
    if (!lyDo.trim()) { show('Nhập lý do mở lại', 'error'); return; }
    setBusy(true); setKq(null);
    try {
      const r = await moLaiLuongQt(phanInId, { lenhId: lenh.id, chon: [...chon], huyLenh: thieu.length ? [...huyLenh] : [], lyDo: lyDo.trim() });
      show(r.message, r.data?.loi ? 'error' : 'success');
      onDone();
      if (r.data?.loi) { setKq(r.data); await tai(lenh.id); } else onClose();
    } catch (e) { show(e.message || 'Mở lại thất bại', 'error'); } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} size="full" gon title={`Mở lại luồng đã hủy — ${maPhan || ''}`}
      footer={(
        <>
          <Button chiXemOk variant="secondary" onClick={onClose}>Đóng</Button>
          <Button loading={busy} disabled={busy || !chon.size || vuongDot.length > 0} onClick={chay}>
            {chon.size ? `Mở lại ${chon.size} bước` : 'Chưa chọn bước nào'}
          </Button>
        </>
      )}>
      {!data && <div className="flex justify-center py-10"><Spinner /></div>}
      {data && !lenh && <p className="py-8 text-center text-sm text-ink-soft">{kq ? 'Không còn bước nào đã hủy ở lệnh này.' : 'Phần in này không có bước nào đã hủy.'}</p>}
      {lenh && (
        <div className="space-y-3">
          {data.lenh.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {data.lenh.map((l) => (
                <button key={l.id} type="button" onClick={() => chonLenh(l)}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold ${l.id === lenh.id ? 'border-primary bg-primary text-white' : 'border-line text-ink hover:bg-surface-muted'}`}>
                  {l.ma_lenh_san_xuat}{l.luot_huy ? ` · hủy ${fmtDateTime(l.luot_huy.tg)}` : ''}
                </button>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-ink-soft">
            {lenh.luot_huy && (
              <span>Lượt hủy gần nhất: <b className="text-ink">{fmtDateTime(lenh.luot_huy.tg)}</b>{lenh.luot_huy.nguoi ? ` · ${lenh.luot_huy.nguoi}` : ''} · {lenh.luot_huy.so} bước</span>
            )}
            <Button variant="secondary" className="px-2 py-1 text-xs" onClick={() => setChon(new Set(lenh.mac_dinh))}>Chọn lượt này</Button>
            <Button variant="ghost" className="px-2 py-1 text-xs" onClick={() => setChon(new Set())}>Bỏ chọn hết</Button>
            {(temAn > 0 || hienHet) && (
              <label className="flex cursor-pointer items-center gap-1.5"><input type="checkbox" checked={hienHet} onChange={(e) => setHienHet(e.target.checked)} /> Hiện tem hủy từ trước{temAn ? ` (${temAn})` : ''}</label>
            )}
            <span className="ml-auto flex flex-wrap gap-2">
              {['song', 'chon', 'huy', 'chan'].map((k) => <span key={k} className={`rounded border px-2 py-0.5 ${KIEU[k]}`}>{NHAN[k]}</span>)}
            </span>
          </div>
          {(lenh.canh_bao || []).map((c) => <div key={c} className="rounded-control bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">{c}</div>)}
          {thieu.length > 0 && (
            <div className="rounded-control border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
              <div className="font-semibold">Đợt vải đã được lập sang lệnh khác — phải hủy lệnh đó mới mở lại được {lenh.ma_lenh_san_xuat}</div>
              {lenh.xung_dot.map((x) => (
                <label key={x.id} className={`mt-1.5 flex items-start gap-2 ${x.huy_duoc ? 'cursor-pointer' : 'opacity-70'}`}>
                  <input type="checkbox" className="mt-1" disabled={!x.huy_duoc} checked={huyLenh.has(x.id)}
                    onChange={() => { const s = new Set(huyLenh); if (s.has(x.id)) s.delete(x.id); else s.add(x.id); setHuyLenh(s); }} />
                  <span>Hủy <b>{x.ma_lenh_san_xuat}</b> <Badge tone="warning">{x.ten_tram}</Badge> · {x.ma_chuyen || 'chưa gán chuyền'} · {fmtNum(x.so_luong)} pcs
                    {x.ngay_ke_hoach ? ` · kế hoạch ${fmtDate(x.ngay_ke_hoach)}` : ''}{x.nguoi_lap ? ` · ${x.nguoi_lap} lập ${fmtDateTime(x.created_date)}` : ''}
                    {!x.huy_duoc && <span className="block text-xs">Lệnh này đã chạy — dùng "Lùi về trạm" của lệnh đó trước.</span>}
                  </span>
                </label>
              ))}
            </div>
          )}
          <p className="text-xs text-ink-soft">Bấm ô cuối cùng muốn mở — các bước trước tự chọn theo. Bấm lại để bỏ.</p>

          <SoDo lenh={lenh} chon={chon} onBam={bam} hienHet={hienHet} />

          {chan.length > 0 && (
            <ul className="space-y-0.5 rounded-control border border-danger/30 bg-danger/5 px-3 py-2 text-xs text-ink">
              {chan.map((c) => <li key={c}>{c}</li>)}
            </ul>
          )}
          {kq?.loi && <div className="rounded-control border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">Đã mở {kq.xong.length}/{kq.tong} bước rồi dừng ở “{kq.loi.buoc}”: {kq.loi.message}</div>}
          <Field label="Lý do mở lại" required hint="Chứng từ ERP đã bị hủy theo sẽ được gửi lại">
            <Textarea rows={2} value={lyDo} onChange={(e) => setLyDo(e.target.value)} />
          </Field>
        </div>
      )}
    </Modal>
  );
}
