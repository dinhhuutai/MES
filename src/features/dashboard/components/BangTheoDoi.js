import { useCallback, useEffect, useMemo, useState } from 'react';
import Icon from '../../../components/common/Icon';
import Badge from '../../../components/common/Badge';
import Spinner from '../../../components/common/Spinner';
import DateRangePicker from '../../../components/common/DateRangePicker';
import { layBangTheoDoi } from '../../../services/siSoService';
import BangTheoDoiModal from './BangTheoDoiModal';
import { fmtNum } from '../../../utils/format';

// ─────────────────────────────────────────────────────────────────────────────
// BẢNG THEO DÕI THỰC HIỆN CỦA CÁC CHECK POINT (Dashboard → Tổng quan, 20/09/2026)
//
// Dựng lại đúng tờ giấy xưởng đang dùng: hàng OPEN (đầu vào) + 10 dòng × 5 cụm (TỒN ĐẦU · NHẬN · XONG · TỒN CUỐI · NGHẼN),
// mỗi cụm có **Phần** (số phần in) và **SL** (pcs). Nguồn số = engine sĩ số (`utils/siSoTram.js`) nên
// 4 ô đầu KHỚP TUYỆT ĐỐI với dải "Theo dõi" của 12 màn xác nhận.
//
// ⚠⚠ Σ 10 DÒNG LỚN HƠN TỔNG SỐ PHẦN IN LÀ ĐÚNG — MES đi theo ĐỢT VẢI nên một code phần có thể nằm ở
//   nhiều checkpoint cùng lúc (release một phần ⇒ vừa còn Release 1 vừa đã sang Test Run). Đây KHÔNG
//   phải các ô "Tổng quan giai đoạn" ngay dưới (mỗi phần in đúng 1 trạm). Đừng "sửa cho khớp".
// ⚠ Cột SL đổi đại lượng theo trạm (vải → tem) — tooltip của từng dòng ghi rõ đang đo gì.
// ─────────────────────────────────────────────────────────────────────────────

const pad = (n) => String(n).padStart(2, '0');
// Ngày VN — ⚠ KHÔNG `toISOString()` (giờ VN trước 07:00 sẽ lùi 1 ngày).
const homNayVN = () => {
  const d = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' }));
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const TH1 = 'border border-line px-2 py-1 text-center text-[11px] font-semibold uppercase tracking-wide';
const TH2 = 'border border-line px-2 py-1 text-center text-[11px] font-semibold';
const TD = 'border border-line px-2 py-1 text-right text-xs tabular-nums';

// Ô % — rỗng (mẫu số 0) hiện "—" chứ KHÔNG phải 0%: "0% trên 0 mẫu" khác hẳn "0% trên 100 mẫu".
const Pt = ({ v, canhBao }) => {
  if (v === null || v === undefined) return <span className="text-ink-soft">—</span>;
  return <span className={canhBao && v > 0 ? 'font-semibold text-danger' : ''}>{Math.round(v * 10) / 10}%</span>;
};

export default function BangTheoDoi() {
  const [range, setRange] = useState(() => ({ from: homNayVN(), to: homNayVN() }));
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loi, setLoi] = useState('');

  const khoa = `${range.from}|${range.to}`;
  const load = useCallback(async () => {
    setLoading(true);
    setLoi('');
    try {
      const r = await layBangTheoDoi({ tu: range.from || homNayVN(), den: range.to || range.from || homNayVN() });
      setData(r.data);
    } catch (e) {
      // ⚠ Bảng này là số liệu tổng hợp — hỏng nó KHÔNG được chặn phần còn lại của Dashboard.
      setLoi(e.message || 'Không tải được bảng theo dõi');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [khoa]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load(); }, [load]);

  const rows = useMemo(() => data?.rows || [], [data]);
  const lech = useMemo(() => rows.filter((r) => !r.can).length, [rows]);

  // Dòng TỔNG — cộng dọc 10 checkpoint. ⚠ Con số này KHÔNG phải "tổng phần in của nhà máy" (một
  // phần in nằm ở nhiều trạm) mà là TỔNG LƯỢT VIỆC đang nằm trên 10 checkpoint.
  // ⚠ Hàng OPEN (đầu vào — 02/10/2026) KHÔNG cộng vào dòng Tổng: nó là đợt vải ERP đưa lên MES, cộng vào là
  //   đếm đôi với READY KT (cùng phần in vừa "Nhận" ở OPEN vừa "Nhận" ở READY).
  const tong = useMemo(() => {
    const c = (k, f) => rows.filter((r) => r.ma !== 'OPEN').reduce((s, r) => s + (Number(r[k][f]) || 0), 0);
    // ⚠ % ở dòng Tổng tính theo cột **Phần** (giống hệt từng dòng) — backend cũng trả `pt_sl` nhưng
    //   bảng chỉ có MỘT ô % cho mỗi cụm, trộn 2 mẫu số vào một ô là không đọc ra được gì.
    const vao = c('ton_dau', 'phan') + c('nhan', 'phan');
    const pt = (t, m) => (m > 0 ? (t / m) * 100 : null);
    return {
      ton_dau: { phan: c('ton_dau', 'phan'), sl: c('ton_dau', 'sl') },
      nhan: { phan: c('nhan', 'phan'), sl: c('nhan', 'sl') },
      xong: { phan: c('xong', 'phan'), sl: c('xong', 'sl'), pt: pt(c('xong', 'phan'), vao) },
      ton_cuoi: { phan: c('ton_cuoi', 'phan'), sl: c('ton_cuoi', 'sl'), pt: pt(c('ton_cuoi', 'phan'), vao) },
      nghen: {
        phan: c('nghen', 'phan'), sl: c('nghen', 'sl'),
        pt: pt(c('nghen', 'phan'), vao),
        gio: Math.round(c('nghen', 'gio') * 10) / 10,
        xong: c('nghen', 'xong'), chua: c('nghen', 'chua'),
      },
    };
  }, [rows]);

  // Bấm 1 cụm của 1 dòng ⇒ mở danh sách phần in đã chọn sẵn toggle đó (26/09/2026). `dong` null =
  // dòng Tổng (không bấm được — cộng dọc lượt việc, không có danh sách phần in riêng).
  const [mo, setMo] = useState(null); // { dong, o }
  const oPhanSl = (o, key, dong = null) => {
    const bam = dong ? (e) => { e.stopPropagation(); setMo({ dong, o: key }); } : undefined;
    const cls = dong ? 'cursor-pointer hover:bg-primary-wash' : '';
    return (
      <>
        <td onClick={bam} className={`${TD} ${cls} ${o.phan ? 'font-medium text-ink' : 'text-ink-soft'}`}>{fmtNum(o.phan)}</td>
        <td onClick={bam} className={`${TD} ${cls} ${o.sl ? '' : 'text-ink-soft'}`}>{fmtNum(o.sl)}</td>
        {key !== 'ton_dau' && key !== 'nhan' && (
          <td onClick={bam} className={`${TD} ${cls} ${key === 'nghen' ? '' : 'text-ink-soft'}`}>
            <Pt v={o.pt} canhBao={key === 'nghen'} />
          </td>
        )}
        {key === 'nghen' && oNghenThem(o, dong)}
      </>
    );
  };
  // 3 cột thêm của cụm Nghẽn (01/10/2026): Thời gian nghẽn (giờ) · Kết quả xử lý Xong / Chưa (phần).
  // Bấm Xong/Chưa ⇒ modal mở đúng toggle "Nghẽn – đã / chưa xác nhận".
  const oNghenThem = (o, dong) => {
    const bam = (k) => (dong ? (e) => { e.stopPropagation(); setMo({ dong, o: k }); } : undefined);
    const cls = dong ? 'cursor-pointer hover:bg-primary-wash' : '';
    return (
      <>
        <td onClick={bam('nghen')} className={`${TD} ${cls} ${o.gio ? 'font-medium text-danger' : 'text-ink-soft'}`}>
          {fmtNum(o.gio || 0)}
        </td>
        <td onClick={bam('nghen_xong')} className={`${TD} ${cls} ${o.xong ? 'font-medium text-success' : 'text-ink-soft'}`}>
          {fmtNum(o.xong || 0)}
        </td>
        <td onClick={bam('nghen_chua')} className={`${TD} ${cls} ${o.chua ? 'font-semibold text-danger' : 'text-ink-soft'}`}>
          {fmtNum(o.chua || 0)}
        </td>
      </>
    );
  };

  return (
    <div className="card mb-5 overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
        <Icon name="layout" size={15} className="text-ink-soft" />
        <span className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
          Bảng theo dõi thực hiện của các check point
        </span>
        <div className="ml-auto flex items-center gap-2">
          {loading && <Spinner size={15} />}
          {/* ⚠ `Badge` KHÔNG nhận prop `title` (chỉ có children/tone/className) ⇒ bọc `<span>` để
              người đọc còn biết "lệch" nghĩa là gì. */}
          {lech > 0 && (
            <span title="Tồn đầu + Nhận − Xong ≠ Tồn cuối ở dòng đó — dữ liệu có mốc ra sớm hơn mốc vào">
              <Badge tone="warning">⚠ {lech} dòng lệch</Badge>
            </span>
          )}
          <DateRangePicker value={range} onChange={(v) => setRange({
            from: v.from || homNayVN(), to: v.to || v.from || homNayVN(),
          })} />
        </div>
      </div>

      {loi ? (
        <div className="px-3 py-6 text-center text-sm text-ink-soft">{loi}</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead className="bg-surface-muted text-ink">
              {/* 3 tầng: cụm Nghẽn tách HIỆN TRẠNG (Phần · SL · % · Giờ) và KẾT QUẢ XỬ LÝ (Xong · Chưa)
                  như tờ giấy xưởng; các cụm khác gộp 2 tầng trên bằng rowSpan. */}
              <tr>
                <th rowSpan={3} className={TH1}>STT</th>
                <th rowSpan={3} className={`${TH1} text-left`}>Check point</th>
                <th rowSpan={2} colSpan={2} className={TH1}>Tồn đầu</th>
                <th rowSpan={2} colSpan={2} className={TH1}>Nhận</th>
                <th rowSpan={2} colSpan={3} className={TH1}>Xong</th>
                <th rowSpan={2} colSpan={3} className={TH1}>Tồn cuối</th>
                <th colSpan={6} className={TH1}>Nghẽn</th>
                <th rowSpan={3} className={`${TH1} text-left`}>Ghi chú</th>
              </tr>
              <tr>
                <th colSpan={4} className={TH1}>Hiện trạng</th>
                <th colSpan={2} className={TH1}>Kết quả xử lý</th>
              </tr>
              <tr>
                {['Phần', 'SL', 'Phần', 'SL'].map((t, i) => <th key={`a${i}`} className={TH2}>{t}</th>)}
                {['Phần', 'SL', '%', 'Phần', 'SL', '%', 'Phần', 'SL', '%'].map((t, i) => (
                  <th key={`b${i}`} className={TH2}>{t}</th>
                ))}
                <th className={TH2}>Thời gian nghẽn (giờ)</th>
                <th className={TH2} title="Phần in đã quá SLA và đã được xác nhận qua trạm trong kỳ">Xong (phần)</th>
                <th className={TH2} title="Phần in đang quá SLA, chưa được xác nhận">Chưa (phần)</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.ma} className="cursor-pointer hover:bg-surface-muted/60"
                  title="Bấm để xem danh sách phần in"
                  onClick={() => setMo({ dong: r, o: r.nghen.phan > 0 ? 'nghen' : (r.ma === 'OPEN' ? 'nhan' : 'ton_cuoi') })}>
                  <td className={`${TD} text-center text-ink-soft`}>{i + 1}</td>
                  <td className="border border-line px-2 py-1 text-xs font-semibold text-primary underline-offset-2 hover:underline">
                    {r.ten}
                    {!r.can && <span className="ml-1 text-danger" title="4 ô không cân — xem lại dữ liệu mốc">⚠</span>}
                  </td>
                  {oPhanSl(r.ton_dau, 'ton_dau', r)}
                  {oPhanSl(r.nhan, 'nhan', r)}
                  {oPhanSl(r.xong, 'xong', r)}
                  {oPhanSl(r.ton_cuoi, 'ton_cuoi', r)}
                  {oPhanSl(r.nghen, 'nghen', r)}
                  <td className="border border-line px-2 py-1 text-[11px] leading-snug text-ink-soft">
                    <span title={r.ghi_chu || ''}>
                      SL = {r.don_vi_sl}
                      {r.sla_phut ? ` · SLA ${fmtNum(r.sla_phut)}${r.sla_den_phut > r.sla_phut ? `–${fmtNum(r.sla_den_phut)}` : ''}p` : ' · chưa đặt SLA'}
                    </span>
                  </td>
                </tr>
              ))}
              {!rows.length && !loading && (
                <tr>
                  {/* 19 cột = STT + Check point + (2+2+3+3+6) + Ghi chú. Đổi bộ cột thì sửa kèm số này. */}
                  <td colSpan={19} className="px-3 py-8 text-center text-sm text-ink-soft">Không có dữ liệu</td>
                </tr>
              )}
            </tbody>
            {rows.length > 0 && (
              <tfoot className="bg-surface-muted font-semibold text-ink">
                <tr>
                  <td className={`${TD} text-center`} colSpan={2}>Tổng 10 check point</td>
                  {oPhanSl(tong.ton_dau, 'ton_dau')}
                  {oPhanSl(tong.nhan, 'nhan')}
                  {oPhanSl(tong.xong, 'xong')}
                  {oPhanSl(tong.ton_cuoi, 'ton_cuoi')}
                  {oPhanSl(tong.nghen, 'nghen')}
                  <td className="border border-line px-2 py-1 text-[11px] font-normal text-ink-soft">
                    Cộng dọc lượt việc — KHÔNG phải tổng phần in (1 phần in có thể ở nhiều check point)
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}

      <p className="border-t border-line px-3 py-1.5 text-[11px] text-ink-soft">
        Xong% · Tồn cuối% chia (Tồn đầu + Nhận) — cộng lại = 100% · Nghẽn = phần in quá SLA trong kỳ = Xong (đã xác nhận) + Chưa (đang tồn), Nghẽn% chia (Tồn đầu + Nhận) · Thời gian nghẽn = tổng giờ vượt SLA.
        Số liệu làm mới tối đa mỗi 30 giây. Bấm 1 dòng / 1 ô để xem danh sách phần in (nghẽn bao lâu, lý do, owner).
      </p>
      <BangTheoDoiModal open={!!mo} onClose={() => setMo(null)} dong={mo?.dong} oMacDinh={mo?.o || ''}
        range={{ from: range.from || homNayVN(), to: range.to || range.from || homNayVN() }} />
    </div>
  );
}
