import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Badge from '../../../components/common/Badge';
import Toast from '../../../components/common/Toast';
import Button from '../../../components/common/Button';
import Icon from '../../../components/common/Icon';
import Spinner from '../../../components/common/Spinner';
import Pagination from '../../../components/common/Pagination';
import DateRangePicker from '../../../components/common/DateRangePicker';
import { Select } from '../../../components/common/controls';
import useToast from '../../../hooks/useToast';
import useSocketReload from '../../../hooks/useSocketReload';
import { getKpiReady } from '../../../services/kpiReadyService';
import { fmtNum } from '../../../utils/format';
import { khopNhieu, chuanTuKhoa } from '../../../utils/timKiem';
import { KpiCard } from '../components/charts';
import KpiDrillModal from '../components/KpiDrillModal';
import BangTheoDoiPo from '../components/BangTheoDoiPo';
import exportTheoDoiPo from '../utils/exportTheoDoiPo';
import { cotPo, mucPo, dongPo, dongTongPo } from '../utils/bangPo';
import { fmtPt, fmtPhut } from '../utils/kpiReadyTable';

// THEO DÕI PO — phạm vi = đơn chọn ở Hệ thống → Chọn đơn hàng (KPI), hoặc MỌI đơn khi bật "Lấy toàn bộ" ở đó. Bảng theo khuôn tờ xưởng (cột + luật gộp: `utils/bangPo`):
//   "Theo khách hàng" (1 dòng / đơn) · "Chi tiết" (1 dòng / phần in) · nút "Có đợt" tách dòng theo đợt vải ở cả 2 chế độ.
//   Bấm mã đơn ⇒ Chi tiết của đơn đó. Mọi chế độ + Excel dùng CHUNG `data.rows` (1 dòng / phần in).

const PAGE_SIZE = { DON: 20, CHI_TIET: 50 };
// Lấy toàn bộ (~12k phần in, vài giây/lượt) ⇒ tải ngầm theo socket tối đa 1 lần mỗi 30 s.
const NHIP_TAI_TOAN_BO = 30000;
// Tải theo NHÓM đơn (BE `lo`/`coLo`, thứ tự khách → đơn) ⇒ bảng hiện dần thay vì xoay tới khi đủ cả phạm vi.
const CO_LO = 40;

// Cộng KPI của 2 nhóm: mọi ô đều là phép đếm (tử/mẫu, tổng phút/số phần in) ⇒ cộng rồi tính lại tỉ lệ.
const pt = (tu, mau) => (mau > 0 ? Math.round((tu / mau) * 1000) / 10 : null);
function congKpi(a, b) {
  if (!a) return b;
  if (!b) return a;
  const rt = { tu_so: a.ready_truoc_release.tu_so + b.ready_truoc_release.tu_so,
    mau_so: a.ready_truoc_release.mau_so + b.ready_truoc_release.mau_so };
  const bt = { tu_so: a.bat_thuong.tu_so + b.bat_thuong.tu_so, mau_so: a.bat_thuong.mau_so + b.bat_thuong.mau_so };
  const ld = { tong_phut: a.lead_time.tong_phut + b.lead_time.tong_phut,
    so_phan_in: a.lead_time.so_phan_in + b.lead_time.so_phan_in };
  return {
    ready_truoc_release: { ...rt, pt: pt(rt.tu_so, rt.mau_so) },
    thieu_sau_release: { so_lan: a.thieu_sau_release.so_lan + b.thieu_sau_release.so_lan,
      mau_so: a.thieu_sau_release.mau_so + b.thieu_sau_release.mau_so },
    rework: { so_lan: a.rework.so_lan + b.rework.so_lan, so_phan_in: a.rework.so_phan_in + b.rework.so_phan_in },
    lead_time: { ...ld, tb_phut: ld.so_phan_in ? Math.round(ld.tong_phut / ld.so_phan_in) : null },
    bat_thuong: { ...bt, pt: pt(bt.tu_so, bt.mau_so), nguong: b.bat_thuong.nguong },
    tong_phan_in: a.tong_phan_in + b.tong_phan_in,
  };
}
const gopLo = (a, b) => (a ? { ...b, rows: [...a.rows, ...b.rows], kpi: congKpi(a.kpi, b.kpi) } : b);

export default function KpiReadyPage() {
  const { toast, show } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [cheDo, setCheDo] = useState('DON'); // DON = Theo khách hàng · CHI_TIET
  const [coDot, setCoDot] = useState(false);
  const [search, setSearch] = useState('');
  const [range, setRange] = useState({ from: '', to: '' });
  const [loaiNgay, setLoaiNgay] = useState('TG_LEN_MES');
  const [donLoc, setDonLoc] = useState([]);      // [] = mọi đơn trong phạm vi
  const [page, setPage] = useState(1);
  const [drill, setDrill] = useState(null); // mã KPI đang xem chi tiết (KPI_DRILL)
  const [tienDo, setTienDo] = useState(null); // { xong, tong } nhóm đơn đã tải — null = không tải dở

  const lanTai = useRef(0);    // mốc lượt tải gần nhất (giãn nhịp khi Lấy toàn bộ)
  const henTai = useRef(null);

  const theHe = useRef(0);      // lượt tải mới nhất — lượt cũ (đổi bộ lọc giữa chừng) tự dừng

  // ⚠ Tải thường: hiện NGAY từng nhóm (bảng dài dần). Tải ngầm (socket): gom đủ rồi mới thay một lần
  //   — thay dần sẽ làm bảng đang xem co lại rồi dài ra.
  const load = useCallback(async (silent = false) => {
    const luot = ++theHe.current;
    lanTai.current = Date.now();
    if (!silent) setLoading(true);
    const thamSo = { donHangIds: donLoc.join(','), loaiNgay, ngayTu: range.from || '', ngayDen: range.to || '', coLo: CO_LO };
    try {
      let gop = null;
      for (let lo = 0, soLo = 1; lo < soLo; lo += 1) {
        const r = await getKpiReady({ ...thamSo, lo });
        if (luot !== theHe.current) return;
        gop = gopLo(gop, r.data);
        soLo = r.data.so_lo || 1;
        if (!silent) {
          setData(gop);
          setTienDo(lo + 1 < soLo ? { xong: lo + 1, tong: soLo } : null);
        }
      }
      if (silent) setData(gop);
    } catch (e) {
      if (!silent && luot === theHe.current) show(e.message || 'Lỗi tải Theo dõi PO', 'error');
    } finally {
      if (luot === theHe.current) { setLoading(false); setTienDo(null); }
    }
  }, [donLoc, loaiNgay, range.from, range.to, show]);

  useEffect(() => { load(); }, [load]);
  const loadRef = useRef(load);   // hẹn giờ gọi bản `load` MỚI NHẤT (đổi bộ lọc trong lúc chờ)
  loadRef.current = load;
  // ⚠ Tải NGẦM khi có xác nhận ở nơi khác: `load(true)` không bật spinner (bảng không bị thay
  //   bằng khối "Đang tải") và không bắn toast đỏ khi người dùng không hề bấm gì.
  // ⚠ Lấy toàn bộ: giãn nhịp (`NHIP_TAI_TOAN_BO`) — xưởng xác nhận liên tục, mỗi lượt tải lại cả nghìn phần in.
  useEffect(() => () => clearTimeout(henTai.current), []);
  useSocketReload(['ready:confirmed', 'workflow:updated', 'quality:updated', 'delivery:updated', 'finance:updated'], () => {
    if (!data?.lay_toan_bo) { load(true); return; }
    if (henTai.current) return;
    const cho = Math.max(0, lanTai.current + NHIP_TAI_TOAN_BO - Date.now());
    henTai.current = setTimeout(() => { henTai.current = null; loadRef.current(true); }, cho);
  });

  // Người phụ trách từng cột (gán ở Hệ thống → Owner checkpoint/checklist) — hiện ở tooltip tiêu đề.
  const owner = useMemo(() => Object.fromEntries((data?.cot || []).map((c) => [c.ma, c.owner])), [data]);

  // Ô tìm lọc Ở FE (dữ liệu đã tải trọn phạm vi) ⇒ gõ tới đâu thấy tới đó, không bắn request.
  const rows = useMemo(() => {
    const ds = data?.rows || [];
    if (!chuanTuKhoa(search)) return ds;
    return ds.filter((r) => khopNhieu(
      [r.ten_khach_hang, r.ma_don_hang, r.so_po, r.ma_hang, r.ma_phan, r.mau_vai, r.kich_vai, r.kich_phim],
      search));
  }, [data, search]);

  useEffect(() => { setPage(1); }, [cheDo, search, donLoc, loaiNgay, range.from, range.to]);
  const cols = useMemo(() => cotPo(cheDo, coDot), [cheDo, coDot]);
  // Phân trang theo đơn / phần in (không theo dòng) ⇒ khối đợt vải không bị cắt ngang trang.
  const muc = useMemo(() => mucPo(rows, cheDo), [rows, cheDo]);
  const coTrang = PAGE_SIZE[cheDo];
  const totalPages = Math.max(1, Math.ceil(muc.length / coTrang));
  const trang = Math.min(page, totalPages);
  const dongs = useMemo(() => dongPo(muc.slice((trang - 1) * coTrang, trang * coTrang),
    { cheDo, coDot, batDau: (trang - 1) * coTrang, tatCa: rows }), [muc, trang, coTrang, cheDo, coDot, rows]);
  const tong = useMemo(() => dongTongPo(rows), [rows]);
  const kpi = data?.kpi;
  const toanBo = !!data?.lay_toan_bo;
  // Đơn đang lọc (bấm mã đơn ở "Theo khách hàng") — tên lấy từ dòng đã tải.
  const donDangLoc = useMemo(() => {
    if (!donLoc.length) return null;
    const r = (data?.rows || []).find((x) => donLoc.includes(x.don_hang_id));
    return r ? r.ma_don_hang : `${donLoc.length} đơn`;
  }, [donLoc, data]);
  const trong = (() => {
    if (loading) return 'Đang tải...';
    if (data && !toanBo && !(data.don_hang || []).length) {
      return data.co_bang === false
        ? 'Chưa chạy migration 093 — bảng kpi_don_hang chưa tồn tại.'
        : 'Chưa chọn đơn hàng nào. Vào Hệ thống → Chọn đơn hàng (KPI) để tích đơn hoặc bật Lấy toàn bộ.';
    }
    return 'Không có dữ liệu trong phạm vi đang chọn';
  })();

  // Bấm mã đơn ở "Theo khách hàng" ⇒ xem từng phần in của đơn đó.
  const xemDon = (id) => { setDonLoc([id]); setCheDo('CHI_TIET'); };

  const doExport = async () => {
    try {
      await exportTheoDoiPo({
        rows, cheDo, coDot,
        moTa: [range.from || range.to ? `${range.from || '…'} → ${range.to || '…'}` : '', search && `tìm: ${search}`].filter(Boolean).join(' · '),
      });
    } catch (e) {
      show(e.message || 'Lỗi xuất Excel', 'error');
    }
  };

  return (
    <div>
      {/* ===== Header ===== */}
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ink">Theo dõi PO</h1>
          <p className="mt-0.5 text-sm text-ink-soft">
            Theo dõi phần in đi qua từng checklist —{' '}
            {data ? (
              <span className="font-medium text-ink">
                {toanBo ? `toàn bộ đơn hàng (${fmtNum(data.so_don_pham_vi)} đơn)`
                  : `${fmtNum(data.so_don_pham_vi)} đơn chọn ở Hệ thống → Chọn đơn hàng (KPI)`}
              </span>
            ) : 'đang tải phạm vi'}.
          </p>
        </div>
        <Badge tone="success">Realtime</Badge>
      </div>

      {/* ===== 5 KPI ===== */}
      <div className="mb-4 flex flex-wrap gap-2.5">
        <KpiCard tone="emerald" icon="✅" label="% đơn READY đủ trước Release" onClick={kpi ? () => setDrill('READY_TRUOC') : undefined}
          value={kpi ? fmtPt(kpi.ready_truoc_release.pt) : '—'}
          sub={kpi ? `${fmtNum(kpi.ready_truoc_release.tu_so)}/${fmtNum(kpi.ready_truoc_release.mau_so)} phần in đã release` : ''} />
        <KpiCard tone="rose" icon="⚠" label="Số lần thiếu sau Release" onClick={kpi ? () => setDrill('THIEU_SAU') : undefined}
          value={kpi ? fmtNum(kpi.thieu_sau_release.so_lan) : '—'}
          sub="Đã Release 1 mà IQC chưa xác nhận READY" />
        <KpiCard tone="amber" icon="↩" label="Số lần quay lại / rework" onClick={kpi ? () => setDrill('REWORK') : undefined}
          value={kpi ? fmtNum(kpi.rework.so_lan) : '—'}
          sub={kpi ? `trên ${fmtNum(kpi.rework.so_phan_in)} phần in bị trả về` : ''} />
        <KpiCard tone="sky" icon="⏱" label="Lead time đến READY" onClick={kpi ? () => setDrill('LEAD') : undefined}
          value={kpi && kpi.lead_time.tb_phut != null ? fmtPhut(kpi.lead_time.tb_phut) : '—'}
          sub={kpi ? `TB · tổng ${fmtNum(kpi.lead_time.tong_phut)} phút / ${fmtNum(kpi.lead_time.so_phan_in)} phần in` : ''} />
        <KpiCard tone="violet" icon="🔀" label="% bất thường xử lý đúng quyền" onClick={kpi ? () => setDrill('BAT_THUONG') : undefined}
          value={kpi ? fmtPt(kpi.bat_thuong.pt) : '—'}
          sub={kpi ? `${fmtNum(kpi.bat_thuong.tu_so)}/${fmtNum(kpi.bat_thuong.mau_so)} phần in đổi PA in > ${kpi.bat_thuong.nguong} lần` : ''} />
      </div>

      {/* ===== Thanh lọc ===== */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-control border border-line bg-surface p-0.5">
          {[['DON', 'Theo khách hàng'], ['CHI_TIET', 'Chi tiết']].map(([v, label]) => (
            <button key={v} type="button" onClick={() => setCheDo(v)}
              className={`rounded-[10px] px-3 py-1.5 text-sm font-medium transition ${cheDo === v
                ? 'bg-primary text-white' : 'text-ink-soft hover:text-ink'}`}>{label}</button>
          ))}
        </div>
        <button type="button" onClick={() => setCoDot((v) => !v)} aria-pressed={coDot}
          title="Tách dòng theo từng đợt vải về"
          className={`h-10 rounded-control border px-3 text-sm font-medium transition ${coDot
            ? 'border-primary bg-primary/10 text-primary' : 'border-line text-ink-soft hover:text-ink'}`}>
          Có đợt
        </button>
        <div className="w-44">
          <Select value={loaiNgay} onChange={(e) => setLoaiNgay(e.target.value)} className="!h-10">
            {(data?.loai_ngay || []).map((n) => <option key={n.ma} value={n.ma}>{n.ten}</option>)}
          </Select>
        </div>
        <DateRangePicker value={range} onChange={(v) => setRange({ from: v.from || '', to: v.to || '' })} />
        <input value={search} onChange={(e) => setSearch(e.target.value)}
          placeholder="Tìm khách, đơn, mã hàng, code phần, màu..."
          className="h-10 w-full max-w-xs rounded-control border border-line px-3 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/10" />
        {donDangLoc && (
          <button type="button" onClick={() => setDonLoc([])} title="Bỏ lọc đơn"
            className="inline-flex h-10 items-center gap-1.5 rounded-control border border-primary bg-primary/10 px-3 text-sm font-medium text-primary">
            Đơn: {donDangLoc}
            <Icon name="x" size={14} />
          </button>
        )}
        <div className="ml-auto flex items-center gap-2">
          {loading && <Spinner size={16} />}
          {tienDo && (
            <span className="text-xs text-ink-soft tabular-nums">
              Đang tải {fmtNum(tienDo.xong * CO_LO)}/{fmtNum(data?.so_don_pham_vi)} đơn
            </span>
          )}
          <Button chiXemOk variant="secondary" icon="download" onClick={doExport} disabled={!rows.length || loading}>
            Excel
          </Button>
        </div>
      </div>

      {/* ===== Bảng ===== */}
      <BangTheoDoiPo cols={cols} dongs={dongs} tong={tong} owner={owner} onChonDon={xemDon}
        trong={trong} />
      <Pagination page={trang} totalPages={totalPages} total={muc.length} onPage={setPage} />

      {/* Bấm 1 ô KPI → danh sách phần in tạo nên con số đó (nguồn = `data.rows`, cùng tập tính KPI). */}
      <KpiDrillModal ma={drill} rows={data?.rows || []} nguong={kpi?.bat_thuong?.nguong ?? 2}
        onClose={() => setDrill(null)} />
      <Toast toast={toast} />
    </div>
  );
}
