import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Icon from '../../../../components/common/Icon';
import { fmtNum } from '../../../../utils/format';
import { chuyenTho, gioPhut, ngayCua, ngayNgan, thuCua } from '../../utils/xepLich';
import { tenChung, timDich, timMon, xemTruoc } from '../../utils/thaoTacLich';

// ─────────────────────────────────────────────────────────────────────────────
// LỊCH KHU MÁY — hàng = máy, cột = giờ (13/12/2026). Chỉ VẼ + bắt thao tác kéo; mọi phép tính ở `utils/xepLich.js`.
//   · ⚠ MÀU = TÔ KÍN CẢ THANH, đậm + chữ tương phản cao (màn hình xưởng kém) — không dùng nền nhạt / chỉ tô viền / làm mờ chữ. Bảng màu: `MAU`.
//   · Khối đề xuất: xanh dương = đợt đã Ready · hồng tím đậm = chờ Ready · hồng tím nhạt = kế hoạch tạm + phần giữ chỗ · mép đỏ / vàng = trễ / sát hạn giao · ghim = đã sửa tay.
//   · Lệnh đã lên máy: xám đậm (xanh lá = đang chạy · vàng = vừa dời, chưa lưu · xám nhạt = đã in), gom các lệnh cùng giờ thành 1 thanh.
//   · Lệnh đang chạy vẽ theo CA (`doan` của xepLich): xám nhạt = đã in ca trước · xanh lá = ca này · cam "Chuyển ca" = phần in không kịp
//     (SL theo tem đã in) sang ca sau; kế hoạch phía sau tự dời ("dời").
//   · Kéo thân thanh = đổi giờ / đổi máy (cả khối đề xuất lẫn kế hoạch đã xác nhận chưa chạy); thả lên phần in khác ⇒ trang hỏi ghép /
//     chèn / đổi chỗ / thay thế (`utils/thaoTacLich.js`). Kéo mép phải khối đề xuất = đổi giờ kết thúc ⇒ SL đổi theo.
//   · Số chuyền chạy cùng lúc < số máy ⇒ MŨI TÊN THỢ CHUYỂN MÁY (17/12/2026): máy in xong rồi nghỉ, tổ thợ sang máy khác — mũi tên
//     đứt từ đuôi thanh tới đầu thanh máy mới + nhãn "→ M6" ở đuôi thanh (thanh đủ rộng). Đường đi suy bằng `chuyenTho`, chỉ vẽ
//     các lần chuyển từ bây giờ trở đi; tắt / bật ở dòng chú thích.
// ─────────────────────────────────────────────────────────────────────────────

const COT_MAY = 124;
const CAO_MIN = 54; // cao 1 thanh; còn chỗ trống thì giãn tới CAO_MAX và hiện thêm dòng khách hàng
const CAO_MAX = 84;
const CAO_4_DONG = 70;
const KHE = 4;
const DAU_NGAY = 24;
const DAU_CA = 22;
const DAU_GIO = 18; // dòng mốc giờ dưới dòng ca
const DAU = DAU_NGAY + DAU_CA + DAU_GIO;
const BAT_DINH = 15; // phút: kéo tới gần đầu ca thì hít vào đầu ca
const SOC = (mau) => `repeating-linear-gradient(135deg, ${mau} 0 5px, transparent 5px 10px)`;
const MAU_THO = '#0f172a'; // mũi tên thợ chuyển máy — đen, lót viền trắng để nổi trên thanh màu đậm
const KHOA_HIEN_THO = 'khtd.hienTho';
const docHienTho = () => { try { return window.localStorage.getItem(KHOA_HIEN_THO) !== '0'; } catch { return true; } };

// Gom lệnh đã lên máy thành thanh: đang chạy ⇒ 1 thanh mỗi ca; còn lại theo cùng giờ bắt đầu; đã xong ⇒ các lệnh chồng giờ nhau.
function gomBan(ban) {
  const nhom = [];
  const chay = new Map();
  ban.filter((x) => x.tt === 'DANG_CHAY').forEach((x) => x.doan.forEach((d) => {
    const khoa = `${d.loai}|${d.ca ? d.ca.khoa : ''}`;
    if (!chay.has(khoa)) chay.set(khoa, { id: `B:${x.id}|${khoa}`, tt: d.loai === 'DANG' ? 'DANG_CHAY' : d.loai, doi: false, bd: d.bd, kt: d.kt, sl: 0, chuyen: false, ds: [] });
    const c = chay.get(khoa);
    c.ds.push(x); c.bd = Math.min(c.bd, d.bd); c.kt = Math.max(c.kt, d.kt); c.sl += d.sl; c.chuyen = c.chuyen || !!d.chuyen;
  }));
  nhom.push(...chay.values());
  ban.filter((x) => x.tt !== 'DANG_CHAY').sort((a, b) => a.bd - b.bd || a.kt - b.kt).forEach((x) => {
    const c = nhom.find((n) => n.tt === x.tt && n.doi === x.doi && (n.bd === x.bd || (x.tt === 'XONG' && x.bd < n.kt)));
    if (c) { c.ds.push(x); c.kt = Math.max(c.kt, x.kt); c.bd = Math.min(c.bd, x.bd); } else nhom.push({ id: `B:${x.id}`, tt: x.tt, doi: x.doi, bd: x.bd, kt: x.kt, ds: [x] });
  });
  return nhom;
}
// Chia làn cho các thanh chồng giờ nhau trên 1 máy.
function chiaLan(thanh) {
  const lan = [];
  thanh.sort((a, b) => a.bd - b.bd || b.kt - a.kt).forEach((t) => {
    let i = lan.findIndex((kt) => kt <= t.bd);
    if (i < 0) { i = lan.length; lan.push(0); }
    lan[i] = t.kt; t.lan = i;
  });
  return Math.max(1, lan.length);
}

const MAU = {
  READY: 'bg-primary text-white',
  CHO_READY: 'bg-fuchsia-700 text-white',
  TAM: 'bg-fuchsia-300 text-fuchsia-950',
  DANG_CHAY: 'bg-green-700 text-white',
  CHUYEN_CA: 'bg-orange-700 text-white',
  CHO: 'bg-slate-600 text-white',
  CHUA_LUU: 'bg-yellow-300 text-slate-900',
  DA_IN: 'bg-slate-300 text-slate-800',
};
const VIEN = 'border border-black/30'; // tách 2 thanh cùng màu đứng sát nhau
const DANG_CHON = 'z-10 ring-[3px] ring-slate-900 dark:ring-white';
const LA_DICH = 'z-10 ring-4 ring-amber-400';
const KIEU_BAN = {
  XONG: MAU.DA_IN, DANG_CHAY: MAU.DANG_CHAY, CHO: MAU.CHO, TAM: MAU.TAM, DA_IN: MAU.DA_IN, CHUYEN_CA: MAU.CHUYEN_CA,
};
const NHAN_BAN = { XONG: 'Đã in xong', DANG_CHAY: 'Đang chạy', CHO: 'Đã lên kế hoạch', TAM: 'Kế hoạch tạm', DA_IN: 'Đã in ca trước', CHUYEN_CA: 'Chuyển ca — phần chưa in kịp' };

const tenKhoi = (k) => tenChung(k.dong);
// Số phần in chạy cùng lúc trong khối: 'set 3' (chung 1 HSKT) / 'chung 2' (người dùng ghép).
const chuCum = (k) => (k.dong.length > 1 ? `${k.viec.thanhVien ? 'chung' : 'set'} ${k.dong.length}` : '');
// Chữ trong thanh bám mép trái khung nhìn: thanh dài bắt đầu từ ngoài màn hình vẫn đọc được.
const BAM_TRAI = { left: COT_MAY + 6 };
const khachCua = (ds) => [...new Set(ds.map((r) => r.ten_khach_hang).filter(Boolean))].join(', ');

const ThanhBan = memo(function ThanhBan({ t, x, w, top, cao, chon, mo, dangKeo, laDich, khoaKeo, onNhan }) {
  const sl = t.sl ?? t.ds.reduce((s, r) => s + r.sl, 0);
  const chuSl = t.tt === 'CHUYEN_CA' ? `Chuyển ca ${fmtNum(sl)}` : t.tt === 'DA_IN' ? `Đã in ${fmtNum(sl)}`
    : t.tt === 'DANG_CHAY' ? `${t.chuyen ? 'Chuyển ca ' : ''}${fmtNum(sl)} còn` : fmtNum(sl);
  const lui = t.ds.some((r) => r.lui); const nhap = t.ds.some((r) => r.goc);
  return (
    <div role="button" tabIndex={0} data-ban={t.ds.map((r) => r.id).join(' ')} onPointerDown={(e) => onNhan(e, t, 'DOI')} onKeyDown={(e) => { if (e.key === 'Enter') onNhan(null, t, 'CHON'); }}
      title={`${NHAN_BAN[t.tt]}${nhap ? ' — đã dời, chưa lưu' : ''} · ${t.ds.length} lệnh · ${chuSl} · ${gioPhut(t.bd)} → ${gioPhut(t.kt)}`}
      className={`absolute flex select-none overflow-clip rounded-lg px-1.5 py-1 text-left text-[11px] font-medium leading-tight transition ${VIEN} ${nhap ? MAU.CHUA_LUU : KIEU_BAN[t.tt]}
        ${t.doi && !khoaKeo ? 'cursor-grab touch-none hover:shadow-card-hover active:cursor-grabbing' : 'cursor-pointer'} ${laDich ? LA_DICH : chon ? DANG_CHON : ''} ${mo || dangKeo ? 'opacity-25' : ''}`}
      style={{ left: x, width: Math.max(w, 6), top, height: cao }}>
      {w > 44 && (
        <span className="sticky block max-w-full self-start" style={BAM_TRAI}>
          <span className="block truncate text-xs font-bold leading-tight">{tenChung(t.ds)}</span>
          <span className="block truncate">{t.ds.length > 1 ? `${t.ds.length} lệnh · ` : ''}{chuSl}</span>
          <span className="block truncate">{gioPhut(t.bd)}–{gioPhut(t.kt)}{nhap ? ' · chưa lưu' : lui ? ' · dời' : ''}</span>
          {cao >= CAO_4_DONG && <span className="block truncate">{khachCua(t.ds)}</span>}
        </span>
      )}
    </div>
  );
});

const ThanhKhoi = memo(function ThanhKhoi({ k, x, w, top, cao, chon, mo, dangKeo, laDich, khoaKeo, dangGui, onNhan }) {
  const { ready, giuCho } = k.viec;
  const canhBao = k.canhBao.filter((c) => c !== 'Trễ hạn giao').length > 0;
  const kieu = giuCho ? MAU.TAM : ready ? MAU.READY : MAU.CHO_READY;
  return (
    <div role="button" tabIndex={0} data-khoi={k.id}
      onPointerDown={(e) => onNhan(e, k, 'DOI')} onKeyDown={(e) => { if (e.key === 'Enter') onNhan(null, k, 'CHON'); }}
      title={`${k.dong.map((g) => g.ma_phan).join(', ')}\n${fmtNum(k.tongSl)} · ${gioPhut(k.bd)} → ${gioPhut(k.kt)} · ${fmtNum(k.spGio)} SP/giờ${k.canhBao.length ? `\n${k.canhBao.join('\n')}` : ''}`}
      className={`group absolute flex ${khoaKeo ? '' : 'touch-none'} select-none overflow-clip rounded-lg px-1.5 py-1 text-left text-[11px] font-medium leading-tight shadow-sm transition-shadow
        ${VIEN} ${kieu} ${giuCho || khoaKeo ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'} ${laDich ? LA_DICH : chon ? DANG_CHON : 'hover:shadow-card-hover'} ${mo || dangKeo ? 'opacity-25' : ''} ${dangGui ? 'animate-pulse' : ''}`}
      style={{ left: x, width: Math.max(w, 8), top, height: cao }}>
      {k.han && <span className={`absolute inset-y-0 left-0 ${w > 24 ? 'w-2 border-r-2 border-white' : 'w-1'} ${k.han === 'TRE' ? 'bg-danger' : 'bg-warning'}`} />}
      {w > 44 && (
        <div className={`sticky max-w-full self-start ${k.han ? 'pl-1.5' : ''}`} style={BAM_TRAI}>
          <span className="flex items-center gap-1 text-xs font-bold leading-tight">
            {canhBao && <Icon name="alert-triangle" size={11} className={`shrink-0 ${giuCho ? '' : 'text-yellow-300'}`} />}
            {k.ghim && <Icon name="map-pin" size={11} className="shrink-0" />}
            <span className="truncate">{tenKhoi(k)}</span>
          </span>
          <span className="block truncate">{[chuCum(k), k.chung && 'chạy chung'].filter(Boolean).map((c) => `${c} · `).join('')}{fmtNum(k.tongSl)}{k.thuTu > 0 || k.tongSl < k.viec.tongSl ? ` / ${fmtNum(k.viec.tongSl)}` : ''}</span>
          <span className="block truncate">{gioPhut(k.bd)}–{gioPhut(k.kt)}</span>
          {cao >= CAO_4_DONG && <span className="block truncate">{[k.viec.khach, k.viec.han && `giao ${ngayNgan(k.viec.han)}`].filter(Boolean).join(' · ')}</span>}
        </div>
      )}
      {!giuCho && !khoaKeo && (
        <span onPointerDown={(e) => { e.stopPropagation(); onNhan(e, k, 'DAI'); }}
          className="absolute inset-y-0 right-0 w-2 cursor-ew-resize bg-current opacity-0 transition-opacity group-hover:opacity-20" />
      )}
    </div>
  );
});

const O_MAU = 'inline-block h-3.5 w-6 shrink-0 rounded-[3px]';
const oMau = (mau) => <span className={`${O_MAU} ${VIEN} ${mau}`} />;
const CHU_THICH = [
  ['Đã Ready', oMau(MAU.READY)], ['Chờ Ready', oMau(MAU.CHO_READY)], ['Kế hoạch tạm', oMau(MAU.TAM)], ['Đã lên kế hoạch', oMau(MAU.CHO)],
  ['Đang chạy', oMau(MAU.DANG_CHAY)], ['Chuyển ca', oMau(MAU.CHUYEN_CA)], ['Đã in', oMau(MAU.DA_IN)], ['Chưa lưu', oMau(MAU.CHUA_LUU)],
  ['Dọn máy', <span className={O_MAU} style={{ backgroundImage: SOC('rgb(245 158 11 / 0.45)') }} />],
  ['Trễ hạn giao', <span className="inline-block h-3.5 w-2 shrink-0 bg-danger" />], ['Xong đúng ngày giao', <span className="inline-block h-3.5 w-2 shrink-0 bg-warning" />],
];

// `chiXem` = khóa kéo thả (tài khoản chỉ xem · đang gửi · điện thoại: vuốt là cuộn lịch, sửa trong chi tiết). `xem(nguon, { may, bd, kt })` = tính thử chỗ phần in sẽ rơi khi thả (trang truyền vào).
export default function LichMay({ kq, tu, den, pxGio, chon, onChon, onKeo, xem, khopTim, dangGui, chiXem, nhay }) {
  const px = pxGio / 60;
  const rong = (den - tu) * px;
  const cuon = useRef(null);
  const hangRef = useRef({});
  const [keo, setKeo] = useState(null); // { nguon, kieu, may, bd, kt, sl, hopLe, dich, khongChay }
  const keoRef = useRef(null);
  const dauVao = useRef({}); dauVao.current = { kq, px, tu, onKeo, onChon, xem, chiXem };
  const [hienTho, setHienTho] = useState(docHienTho);
  const doiHienTho = () => setHienTho((x) => { try { window.localStorage.setItem(KHOA_HIEN_THO, x ? '0' : '1'); } catch { /* bỏ qua */ } return !x; });
  // Tổ thợ chuyển máy — tính trên CẢ lịch (không chỉ khung đang xem), chỉ giữ lần chuyển từ bây giờ trở đi.
  const duongTho = useMemo(() => chuyenTho(
    kq.may.map((m) => ({ may: m.ma, thanh: [...gomBan(m.ban).map((t) => ({ id: t.id, bd: t.bd, kt: t.kt })), ...m.khoi.map((k) => ({ id: k.id, bd: k.bd, kt: k.kt }))] })),
    (kq.may[0] && kq.may[0].ca) || [], kq.soChuyen,
  ).filter((d) => d.den.t >= kq.bayGio), [kq]);
  const sangMay = useMemo(() => {
    const m = new Map();
    duongTho.forEach((d) => m.set(d.tu.id, [...(m.get(d.tu.id) || []), d]));
    return m;
  }, [duongTho]);

  const hang = useMemo(() => kq.may.map((m) => {
    const thanh = [...gomBan(m.ban).map((t) => ({ ...t, may: m.ma })), ...m.khoi.map((k) => ({ khoi: k, id: k.id, bd: k.bd, kt: k.kt }))].filter((t) => t.kt > tu && t.bd < den);
    return { m, thanh, soLan: chiaLan(thanh) };
  }), [kq, tu, den]);

  const [caoKhung, setCaoKhung] = useState(0);
  useEffect(() => {
    const o = cuon.current;
    if (!o || typeof ResizeObserver === 'undefined') return undefined;
    const q = new ResizeObserver(() => setCaoKhung(o.clientHeight));
    q.observe(o);
    return () => q.disconnect();
  }, []);
  const tongLan = hang.reduce((t, h) => t + h.soLan, 0);
  const cao = Math.max(CAO_MIN, Math.min(CAO_MAX, Math.floor((caoKhung - DAU - 2 - hang.length * (KHE + 1)) / Math.max(1, tongLan)) - KHE));

  // Ca dùng cho dòng tiêu đề (mọi máy chung khung ca).
  const caHien = useMemo(() => ((kq.may[0] && kq.may[0].ca) || []).filter((c) => c.kt > tu && c.bd < den), [kq, tu, den]);
  const ngay = useMemo(() => {
    const ds = [];
    for (let d = Math.floor(tu / 1440) * 1440; d < den; d += 1440) ds.push({ bd: Math.max(d, tu), kt: Math.min(d + 1440, den), iso: ngayCua(d) });
    return ds;
  }, [tu, den]);
  const buocGio = pxGio >= 44 ? 1 : pxGio >= 22 ? 2 : pxGio >= 11 ? 6 : 12;
  const vachGio = useMemo(() => {
    const ds = []; const b = buocGio * 60;
    for (let g = Math.ceil(tu / b) * b; g < den; g += b) ds.push(g);
    return ds;
  }, [tu, den, buocGio]);

  // `nhay` = { den: phút, may?, lan } — trang yêu cầu cuộn tới 1 mốc.
  useLayoutEffect(() => {
    if (!nhay || !cuon.current) return;
    const o = cuon.current;
    o.scrollTo({ left: Math.max(0, (nhay.den - tu) * px - (nhay.giua ? (o.clientWidth - COT_MAY) / 3 : 12)), behavior: nhay.muot ? 'smooth' : 'auto' });
    if (nhay.may && hangRef.current[nhay.may]) hangRef.current[nhay.may].scrollIntoView({ block: 'nearest', behavior: nhay.muot ? 'smooth' : 'auto' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nhay]);

  // `mon` = khối đề xuất (có `viec`) hoặc thanh kế hoạch đã xác nhận (có `ds`).
  const onNhan = useCallback((e, mon, kieu) => {
    const v = dauVao.current;
    const nguon = mon.viec ? { loai: 'KHOI', id: mon.id } : { loai: 'BAN', ids: mon.ds.map((r) => r.id) };
    if (kieu === 'CHON' || !e) { v.onChon(nguon); return; }
    if (e.button !== 0) return;
    const khoa = v.chiXem || (mon.viec ? mon.viec.giuCho : !mon.doi);
    const goc = { x: e.clientX, y: e.clientY, cuonX: cuon.current ? cuon.current.scrollLeft : 0 };
    keoRef.current = { mon, nguon, kieu, goc, dong: false, khoa };
    const doi = (ev) => {
      const k = keoRef.current; if (!k) return;
      const dx = ev.clientX - k.goc.x + ((cuon.current ? cuon.current.scrollLeft : 0) - k.goc.cuonX);
      if (!k.dong && Math.abs(dx) < 5 && Math.abs(ev.clientY - k.goc.y) < 5) return;
      if (k.khoa) { k.bo = true; return; } // kéo thanh bị khóa (vuốt cuộn lịch) thì không tính là bấm chọn
      k.dong = true;
      const { kq: q, px: p } = dauVao.current;
      const tron = (n) => Math.round(n / 5) * 5;
      let dat; let dich = null;
      if (k.kieu === 'DAI') {
        dat = { may: k.mon.may, bd: k.mon.bd, kt: Math.max(k.mon.bd + 15, tron(k.mon.kt + dx / p)) };
      } else {
        const ma = Object.keys(hangRef.current).find((h) => {
          const r = hangRef.current[h] && hangRef.current[h].getBoundingClientRect();
          return r && ev.clientY >= r.top && ev.clientY < r.bottom;
        }) || k.mon.may;
        let bd = Math.max(Math.ceil(q.bayGio / 5) * 5, tron(k.mon.bd + dx / p));
        const ca = q.may.find((m) => m.ma === ma).ca.find((c) => Math.abs(c.bd - bd) <= BAT_DINH);
        if (ca && ca.bd >= q.bayGio) bd = ca.bd;
        dat = { may: ma, bd };
        const hang0 = hangRef.current[ma].getBoundingClientRect();
        dich = timDich(q, ma, dauVao.current.tu + (ev.clientX - hang0.left - COT_MAY) / p, k.nguon);
      }
      const x = dich ? xemTruoc(q, k.nguon, dat) : dauVao.current.xem(k.nguon, dat);
      if (!x) return;
      k.dat = dat; k.dich = x.hopLe ? dich : null;
      setKeo({ nguon: k.nguon, kieu: k.kieu, ...x, dich: k.dich });
      // Kéo sát mép thì cuộn theo.
      const o = cuon.current; const r = o && o.getBoundingClientRect();
      if (r && ev.clientX > r.right - 40) o.scrollLeft += 14;
      else if (r && ev.clientX < r.left + COT_MAY + 30) o.scrollLeft -= 14;
    };
    const tha = () => {
      window.removeEventListener('pointermove', doi); window.removeEventListener('pointerup', tha); window.removeEventListener('pointercancel', huy);
      const k = keoRef.current; keoRef.current = null; setKeo(null);
      if (!k) return;
      if (!k.dong) { if (!(k.khoa && k.bo)) dauVao.current.onChon(k.nguon); return; }
      if (k.dat) dauVao.current.onKeo(k.nguon, k.dat, k.dich);
    };
    const huy = () => { keoRef.current = null; setKeo(null); window.removeEventListener('pointermove', doi); window.removeEventListener('pointerup', tha); window.removeEventListener('pointercancel', huy); };
    window.addEventListener('pointermove', doi); window.addEventListener('pointerup', tha); window.addEventListener('pointercancel', huy);
  }, []);
  useEffect(() => () => { keoRef.current = null; }, []);

  const monKeo = keo ? timMon(kq, keo.nguon) : null;
  const tenDich = keo && keo.dich ? (timMon(kq, keo.dich) || {}).ten : '';
  // Máy không chạy được phần in đang kéo thì mờ đi.
  const khongChay = useMemo(() => (monKeo && keo.kieu === 'DOI' ? new Set(kq.may.filter((m) => !(xemTruoc(kq, keo.nguon, { may: m.ma, bd: monKeo.bd }) || {}).hopLe).map((m) => m.ma)) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [kq, keo && keo.kieu, monKeo && monKeo.ten]);
  const chonBan = chon && chon.loai === 'BAN' ? chon.ids : null;
  const dichBan = keo && keo.dich && keo.dich.loai === 'BAN' ? keo.dich.ids : null;
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-card border border-line bg-surface">
    <div ref={cuon} className="min-h-0 flex-1 overflow-auto overscroll-x-contain">
      <div className="relative" style={{ width: COT_MAY + rong, minWidth: '100%' }}>
        {/* Tiêu đề: ngày + ca + giờ */}
        <div className="sticky top-0 z-30 flex border-b border-line bg-surface" style={{ height: DAU }}>
          <div className="sticky left-0 z-10 flex shrink-0 items-end border-r border-line bg-surface px-3 pb-1 text-xs font-medium text-ink-soft" style={{ width: COT_MAY }}>Máy</div>
          <div className="relative" style={{ width: rong }}>
            {ngay.map((n) => (
              <div key={n.iso} className={`absolute top-0 flex items-center border-l border-line px-2 text-xs font-semibold ${thuCua(n.iso) === 'CN' ? 'text-danger' : 'text-ink'}`}
                style={{ left: (n.bd - tu) * px, width: (n.kt - n.bd) * px, height: DAU_NGAY }}>
                <span className="sticky truncate" style={{ left: COT_MAY + 8 }}>{thuCua(n.iso)} {ngayNgan(n.iso)}</span>
              </div>
            ))}
            {caHien.map((c) => (
              <div key={c.khoa} className="absolute flex items-center justify-center overflow-hidden border-l border-t border-line bg-surface-muted text-[11px] font-medium text-ink-soft"
                style={{ left: (Math.max(c.bd, tu) - tu) * px, width: (Math.min(c.kt, den) - Math.max(c.bd, tu)) * px, top: DAU_NGAY, height: DAU_CA }}
                title={`Ca ${c.ma} ngày ${ngayNgan(c.ngay)}: ${gioPhut(c.bd)} – ${gioPhut(c.kt)}`}>
                <span className="truncate px-1">{c.ma} · {ngayNgan(c.ngay)}</span>
              </div>
            ))}
            <div className="absolute inset-x-0 border-t border-line" style={{ top: DAU_NGAY + DAU_CA, height: DAU_GIO }}>
              {vachGio.map((g) => (
                <span key={g} className="absolute inset-y-0 border-l border-line pl-0.5 text-[10px] leading-[17px] tabular-nums text-ink-soft" style={{ left: (g - tu) * px }}>
                  {gioPhut(g)}
                </span>
              ))}
            </div>
          </div>
        </div>

        {hang.map(({ m, thanh, soLan }) => {
          const caoHang = soLan * (cao + KHE) + KHE;
          const caNay = m.ca.find((c) => c.bd <= kq.bayGio && kq.bayGio < c.kt);
          const sapToi = m.ca.filter((c) => c.mo && c.kt > kq.bayGio).slice(0, 4);
          const tai = sapToi.length ? sapToi.reduce((s, c) => s + c.tai, 0) / sapToi.length : 0;
          return (
            <div key={m.ma} ref={(el) => { hangRef.current[m.ma] = el; }} className={`relative flex border-b border-line ${khongChay && khongChay.has(m.ma) ? 'bg-surface-muted opacity-50' : ''}`} style={{ height: caoHang }}>
              <div className="sticky left-0 z-20 flex shrink-0 flex-col justify-center border-r border-line bg-surface px-3" style={{ width: COT_MAY }}
                title={`${m.mam} mâm · ${m.phut_vong || '?'} phút/vòng${m.toc_do_that ? ` · tốc độ thật 21 ngày ≈ ${Math.round(m.toc_do_that * 100)}% định mức` : ''}`}>
                <span className="flex items-baseline gap-1.5">
                  <span className="text-sm font-bold text-ink">{m.ma}</span>
                  <span className="text-[11px] text-ink-soft">{m.mam} mâm</span>
                </span>
                <span className="mt-1 flex items-center gap-1.5">
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
                    <span className={`block h-full rounded-full ${tai > 0.95 ? 'bg-danger' : tai > 0.7 ? 'bg-warning' : 'bg-success'}`} style={{ width: `${Math.round(tai * 100)}%` }} />
                  </span>
                  <span className="w-8 text-right text-[11px] tabular-nums text-ink-soft">{Math.round(tai * 100)}%</span>
                </span>
              </div>
              <div className="relative overflow-clip" style={{ width: rong }}>
                {vachGio.map((g) => <span key={g} className="absolute inset-y-0 w-px bg-line/50" style={{ left: (g - tu) * px }} />)}
                {m.ca.filter((c) => c.kt > tu && c.bd < den).map((c) => (
                  <div key={c.khoa} className="absolute inset-y-0 border-l border-slate-300"
                    style={{ left: (c.bd - tu) * px, width: (c.kt - c.bd) * px, ...(c.mo ? {} : { backgroundImage: SOC('rgb(var(--c-line) / 0.8)') }) }}>
                    {c.mo && c.kt > c.ktSx && <span className="absolute inset-y-0 right-0 bg-slate-400/10" style={{ width: (c.kt - c.ktSx) * px }} title="Nghỉ trong ca" />}
                    {!c.mo && <span className="absolute inset-0 flex items-center justify-center text-[11px] font-medium text-ink-soft">Nghỉ</span>}
                    {c === caNay && <span className="absolute inset-y-0 left-0 bg-slate-400/10" style={{ width: Math.max(0, (kq.bayGio - c.bd) * px) }} />}
                  </div>
                ))}
                {m.don.filter((d) => d.kt > tu && d.bd < den).map((d) => (
                  <div key={`${d.bd}-${d.kt}`} className="absolute flex items-center justify-center overflow-hidden rounded text-[10px] text-amber-700" title={`Dọn máy + chuẩn bị ${d.phut} phút`}
                    style={{ left: (d.bd - tu) * px, width: (d.kt - d.bd) * px, top: KHE + 14, height: cao - 28, backgroundImage: SOC('rgb(245 158 11 / 0.28)') }}>
                    {(d.kt - d.bd) * px > 30 && <span className="rounded bg-surface/80 px-1">{d.phut}′</span>}
                  </div>
                ))}
                {thanh.map((t) => {
                  const x = (t.bd - tu) * px; const w = (t.kt - t.bd) * px - 1; const top = KHE + t.lan * (cao + KHE);
                  return t.khoi ? (
                    <ThanhKhoi key={t.id} k={t.khoi} x={x} w={w} top={top} cao={cao} khoaKeo={chiXem} chon={!!chon && chon.id === t.id} onNhan={onNhan} dangGui={dangGui === t.id}
                      mo={khopTim ? !t.khoi.dong.some(khopTim) : false} dangKeo={!!keo && keo.nguon.id === t.id} laDich={!!keo && !!keo.dich && keo.dich.id === t.id} />
                  ) : (
                    <ThanhBan key={t.id} t={t} x={x} w={w} top={top} cao={cao} khoaKeo={chiXem} onNhan={onNhan} mo={khopTim ? !t.ds.some(khopTim) : false}
                      chon={!!chonBan && t.ds.some((r) => chonBan.includes(r.id))} laDich={!!dichBan && t.ds.some((r) => dichBan.includes(r.id))}
                      dangKeo={!!keo && keo.nguon.loai === 'BAN' && keo.nguon.ids.includes(t.ds[0].id)} />
                  );
                })}
                {hienTho && !keo && thanh.filter((t) => sangMay.has(t.id)).map((t) => {
                  const xDuoi = (Math.min(t.kt, den) - tu) * px - 1; const top = KHE + t.lan * (cao + KHE);
                  return sangMay.get(t.id).filter((d) => d.tu.t > tu && d.tu.t <= den).map((d) => {
                    const xd = (d.tu.t - tu) * px;
                    const rongThanh = xd - Math.max(0, (t.bd - tu) * px);
                    if (rongThanh < 56) return null; // thanh hẹp: chỉ mũi tên
                    return (
                      <span key={`${t.id}>${d.den.id}`} className="pointer-events-none absolute z-[11] rounded-full border border-slate-900 bg-white px-1.5 text-[10px] font-bold leading-4 text-slate-900 shadow-sm"
                        style={{ right: `calc(100% - ${Math.min(xd, xDuoi + 1) - 3}px)`, top: top + cao - 18 }}>
                        → {d.den.may}
                      </span>
                    );
                  });
                })}
                {keo && keo.may === m.ma && (
                  <div className={`pointer-events-none absolute z-20 flex items-center rounded-lg border-2 px-2 text-xs font-semibold shadow-card-hover ${keo.dich ? 'border-amber-400 bg-amber-50 text-amber-800' : keo.hopLe ? 'border-primary bg-primary-wash text-primary' : 'border-danger bg-rose-50 text-danger'}`}
                    style={{ left: (keo.bd - tu) * px, width: Math.max(170, (keo.kt - keo.bd) * px), top: KHE, height: cao }}>
                    <span className="min-w-0">
                      <span className="block truncate">{!keo.hopLe ? `${keo.may} không có định mức` : keo.dich ? `Thả vào ${tenDich}` : `${gioPhut(keo.bd)} → ${gioPhut(keo.kt)}`}</span>
                      {keo.hopLe && <span className="block truncate font-medium">SL {fmtNum(keo.tong ?? Object.values(keo.sl).reduce((s, n) => s + n, 0))}{keo.giam ? ` · dư ${fmtNum(keo.du)} sang ca sau` : ''}</span>}
                    </span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
        {hienTho && !keo && duongTho.length > 0 && (() => {
          // Toạ độ dọc: đỉnh mỗi hàng máy = DAU + Σ cao các hàng trước; thanh nằm ở làn `lan` của hàng.
          const viTri = new Map(); let y = DAU;
          hang.forEach(({ thanh, soLan }) => {
            thanh.forEach((t) => viTri.set(t.id, y + KHE + t.lan * (cao + KHE) + cao / 2));
            y += soLan * (cao + KHE) + KHE;
          });
          const ve = duongTho.filter((d) => viTri.has(d.tu.id) && viTri.has(d.den.id) && d.den.t >= tu && d.tu.t <= den);
          if (!ve.length) return null;
          return (
            <svg className="pointer-events-none absolute left-0 top-0 z-[15]" width={COT_MAY + rong} height={y} aria-hidden="true">
              <defs>
                <marker id="mui-tho" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                  <path d="M0 0 L10 5 L0 10 z" fill={MAU_THO} stroke="#fff" strokeWidth="1" />
                </marker>
              </defs>
              {ve.map((d) => {
                const x1 = COT_MAY + (d.tu.t - tu) * px; const y1 = viTri.get(d.tu.id);
                const x2 = COT_MAY + (d.den.t - tu) * px + 2; const y2 = viTri.get(d.den.id);
                const dx = Math.max(28, Math.abs(x2 - x1) / 2);
                const net = `M${x1} ${y1} C${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
                return (
                  <g key={`${d.tu.id}>${d.den.id}`}>
                    <path d={net} fill="none" stroke="#fff" strokeWidth={5} opacity={0.9} />
                    <circle cx={x1} cy={y1} r={3.5} fill={MAU_THO} stroke="#fff" />
                    <path d={net} fill="none" stroke={MAU_THO} strokeWidth={1.75}
                      strokeDasharray="5 3" markerEnd="url(#mui-tho)" opacity={0.9} />
                  </g>
                );
              })}
            </svg>
          );
        })()}
        {/* Vạch bây giờ */}
        {kq.bayGio >= tu && kq.bayGio < den && (
          <div className="pointer-events-none absolute bottom-0 z-10 w-0.5 bg-danger" style={{ left: COT_MAY + (kq.bayGio - tu) * px, top: DAU }} />
        )}
      </div>
    </div>
    <div className="flex h-8 shrink-0 items-center gap-x-3 overflow-x-auto whitespace-nowrap border-t border-line px-3 text-[11px] text-ink">
      {CHU_THICH.map(([ten, o]) => <span key={ten} className="flex items-center gap-1.5">{o}{ten}</span>)}
      {kq.soChuyen > 0 && kq.soChuyen < kq.may.length && (
        <label className="flex cursor-pointer items-center gap-1.5" title={`Chạy cùng lúc ${kq.soChuyen} chuyền: máy in xong rồi nghỉ thì tổ thợ sang máy có mũi tên chỉ tới`}>
          <input type="checkbox" checked={hienTho} onChange={doiHienTho} className="h-3 w-3" />
          <svg width="22" height="8" aria-hidden="true"><path d="M1 4 H16" stroke={MAU_THO} strokeWidth="1.75" strokeDasharray="4 2" /><path d="M15 0 L21 4 L15 8 z" fill={MAU_THO} /></svg>
          Thợ chuyển máy{duongTho.length ? ` (${duongTho.length})` : ''}
        </label>
      )}
    </div>
    </div>
  );
}

export { tenKhoi, chuCum, NHAN_BAN, MAU };
