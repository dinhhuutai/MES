import { useCallback, useEffect, useMemo, useState } from 'react';
import Toolbar from '../../../components/common/Toolbar';
import ChipTabs from '../../../components/common/ChipTabs';
import Badge from '../../../components/common/Badge';
import DateRangePicker from '../../../components/common/DateRangePicker';
import Spinner from '../../../components/common/Spinner';
import Toast from '../../../components/common/Toast';
import useToast from '../../../hooks/useToast';
import useSocketReload from '../../../hooks/useSocketReload';
import { chuanTim } from '../../../utils/timKiem';
import { getDaRai, getKhoanThu } from '../../../services/congNoService';
import NutDongBo from '../components/NutDongBo';
import BangRai from '../components/BangRai';
import BangDaRai from '../components/BangDaRai';
import { KHOP, LOAI_THU, homNay, ngay, tien } from '../utils/nhanNo';

// RẢI NỢ (mig 145): trái = khoản tiền thu chưa rải hết, phải = rải khoản đang chọn xuống từng đơn trong từng hóa đơn.
const dauThang = () => `${homNay().slice(0, 8)}01`;

export default function RaiNoPage() {
  const { toast, show } = useToast();
  const [tab, setTab] = useState('CHO');
  const [ds, setDs] = useState(null);
  const [chon, setChon] = useState(null);
  const [tim, setTim] = useState('');
  const [soDaRai, setSoDaRai] = useState(null);
  const [range, setRange] = useState({ from: dauThang(), to: homNay() });

  const tai = useCallback(async () => {
    try { setDs((await getKhoanThu()).data); } catch (e) { show(e.message || 'Lỗi tải khoản thu', 'error'); setDs((c) => c || []); }
  }, [show]);
  useEffect(() => { tai(); }, [tai]);
  useSocketReload(['finance:updated'], tai, 500);

  // Số ở mục Đã rải khi chưa mở mục đó (mở rồi thì `BangDaRai` báo số).
  const demDaRai = useCallback(() => getDaRai({ tuNgay: range.from, denNgay: range.to }).then((r) => setSoDaRai(r.data.length)).catch(() => {}), [range.from, range.to]);
  useEffect(() => { if (tab !== 'DA') demDaRai(); }, [tab, ds, demDaRai]);

  const rows = useMemo(() => {
    const q = chuanTim(tim);
    return (ds || []).filter((k) => (tab !== 'CHAC' || k.khop === 'CHAC') && (!q || chuanTim([k.khach, k.so_ct, k.dien_giai].join(' ')).includes(q)));
  }, [ds, tab, tim]);
  // Khoản đang chọn hết trong danh sách (rải xong, đổi mục) ⇒ sang khoản đầu.
  const dang = rows.some((k) => k.id === chon) ? chon : (rows[0] ? rows[0].id : null);
  useEffect(() => { if (dang !== chon) setChon(dang); }, [dang, chon]);

  const dem = { CHO: ds ? ds.length : 0, CHAC: ds ? ds.filter((k) => k.khop === 'CHAC').length : 0, DA: soDaRai || 0 };
  const tabs = [{ v: 'CHO', label: 'Chờ rải' }, { v: 'CHAC', label: 'Khớp chắc chắn' }, { v: 'DA', label: 'Đã rải' }];

  return (
    <div>
      <Toolbar title="Rải nợ" search={tim} onSearch={setTim} searchPlaceholder={tab === 'DA' ? 'Khách, chứng từ, hóa đơn, đơn, PO' : 'Khách, chứng từ, nội dung'}>
        {tab === 'DA' && <div className="w-60"><DateRangePicker value={range} onChange={(v) => v && v.from && v.to && setRange(v)} /></div>}
        <NutDongBo show={show} />
      </Toolbar>
      <ChipTabs gon tabs={tabs} value={tab} counts={dem} onChange={setTab} />
      {tab === 'DA' ? <BangDaRai range={range} tim={tim} show={show} onDoi={tai} onSo={setSoDaRai} />
        : !ds ? <div className="flex justify-center py-20"><Spinner size={40} /></div>
          : !rows.length ? <div className="rounded-card border border-line bg-surface py-16 text-center text-sm text-ink-soft">Không có khoản thu nào</div> : (
            <div className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:h-[calc(100dvh-16.5rem)] lg:min-h-[28rem] lg:grid-cols-[19rem_minmax(0,1fr)]">
              <section aria-label="Khoản tiền thu" className="max-h-60 min-w-0 overflow-y-auto rounded-card border border-line bg-surface lg:max-h-none">
                {rows.map((k) => (
                  <button key={k.id} type="button" onClick={() => setChon(k.id)} aria-pressed={k.id === dang}
                    className={`block w-full border-b border-line/70 px-3 py-2 text-left text-sm ${k.id === dang ? 'bg-primary-wash' : 'hover:bg-surface-muted'}`}>
                    <span className="flex justify-between gap-2 font-semibold text-ink"><span>{k.khach}</span><span className="tabular-nums">{tien(k.chua_rai)}</span></span>
                    <span className="mt-0.5 flex items-center justify-between gap-2 text-xs text-ink-soft">
                      <span className="truncate">{ngay(k.ngay_ct)} · {LOAI_THU[k.loai] || k.loai}</span><Badge tone={KHOP[k.khop].tone} className="shrink-0 !px-2 !text-[11px]">{KHOP[k.khop].nhan}</Badge>
                    </span>
                  </button>
                ))}
              </section>
              <section aria-label="Rải vào đơn hàng" className="flex min-h-0 min-w-0 flex-col rounded-card border border-line bg-surface p-3">
                {dang && <BangRai key={dang} id={dang} show={show} onXong={tai} />}
              </section>
            </div>
          )}
      <Toast toast={toast} />
    </div>
  );
}
