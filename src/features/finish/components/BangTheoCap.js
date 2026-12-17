// ─────────────────────────────────────────────────────────────────────────────
// BẢNG FINISH / DONE THEO MÃ HÀNG · THEO ĐƠN (17/12/2026) — khối Chi tiết của Báo cáo tổng finish và Bảng theo dõi DONE tổng,
//   nút trượt "Theo phần / Theo mã / Theo đơn". Luật công ty: mã xong khi TẤT CẢ phần in của mã xong, đơn xong khi TẤT CẢ mã
//   xong — chỉ xét phần in trong tập đang xem (gom ở `utils/baoCaoTongFinish gomCap`). Bấm 1 dòng ⇒ xổ các phần in của nhóm.
// ─────────────────────────────────────────────────────────────────────────────
import { Fragment, useEffect, useState } from 'react';
import Icon from '../../../components/common/Icon';
import Pagination from '../../../components/common/Pagination';
import { fmtNum } from '../../../utils/format';
import { canhBaoHan, ngayDMY, moTaPhanIn } from '../utils/baoCaoTongFinish';
import { soO, ptO } from './BaoCaoTongChung';

const MOI_TRANG = 100;
const TONE = {
  danger: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:ring-rose-900',
  warning: 'bg-orange-50 text-orange-700 ring-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:ring-orange-900',
  ok: 'bg-surface-muted text-ink-soft ring-line',
  xong: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-900',
  chua: 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-900',
};
const Vien = ({ tone, children, title }) => (
  <span title={title} className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${TONE[tone]}`}>{children}</span>
);
const CanhBao = ({ han, homNay, xong }) => {
  const cb = canhBaoHan(han, homNay, xong);
  return cb ? <Vien tone={cb.tone}>{cb.text}</Vien> : <span className="text-ink-soft">—</span>;
};

/**
 * `nhom` = mảng nhóm đã lọc + sắp (`gomCap`) · `cap` = 'MA' | 'DON' · `nhan` = 'finish' | 'DONE' · `nhanSl` = nhãn cột SL đạt ·
 * `nhanHan` = nhãn cột hạn · `hanHt` = có cột Hạn hoàn tất (finish) · `ttPhan(r)` / `vuongPhan(r)` / `ngayPhan(r)` = trạng thái / còn thiếu / ngày xong của 1 phần in.
 */
export default function BangTheoCap({ nhom, cap, homNay, nhan, nhanSl, nhanHan, hanHt = false, ttPhan, vuongPhan, ngayPhan, rong }) {
  const [trang, setTrang] = useState(1);
  const [mo, setMo] = useState(null);
  useEffect(() => { setTrang(1); setMo(null); }, [nhom, cap]);
  const soTrang = Math.max(1, Math.ceil(nhom.length / MOI_TRANG));
  const trangHopLe = Math.min(trang, soTrang);
  const dong = nhom.slice((trangHopLe - 1) * MOI_TRANG, trangHopLe * MOI_TRANG);
  const laDon = cap === 'DON';
  const nhanCap = laDon ? 'đơn' : 'mã';

  const th = 'border-b border-l border-line px-2 py-1.5 text-left text-xs font-semibold text-ink whitespace-nowrap align-bottom';
  const td = 'border-b border-l border-line/60 px-2 py-1.5 align-top';
  const so = `${td} text-right tabular-nums whitespace-nowrap`;
  const soCot = 14 + (laDon ? 1 : 0) + (hanHt ? 2 : 0);

  return (
    <>
      <div className="max-h-[70vh] overflow-auto">
        <table className="w-full min-w-max border-separate border-spacing-0 text-xs">
          <thead className="sticky top-0 z-10 bg-surface-muted">
            <tr>
              <th className={th}>STT</th>
              <th className={th}>Khách hàng</th>
              <th className={th}>PO</th>
              {laDon
                ? <th className={`${th} cursor-help text-right`} title={`Mã hàng đã ${nhan} / tổng số mã của đơn (mã ${nhan} khi mọi phần in của mã ${nhan})`}>Mã đã {nhan}</th>
                : <th className={th} title="Bấm dòng để xem các phần in của mã">Mã hàng</th>}
              <th className={`${th} text-right`}>Số phần</th>
              <th className={`${th} text-right`}>Phần đã {nhan}</th>
              <th className={`${th} text-right`}>Phần chưa {nhan}</th>
              <th className={`${th} text-right`}>% phần</th>
              <th className={`${th} text-right`}>SLĐH</th>
              <th className={`${th} text-right`}>{nhanSl}</th>
              <th className={`${th} cursor-help`} title={`Sớm nhất của các phần in chưa ${nhan} (đã ${nhan} hết ⇒ sớm nhất mọi phần in)`}>{nhanHan}</th>
              <th className={th}>Cảnh báo hạn</th>
              {hanHt && <th className={`${th} cursor-help`} title={`Sớm nhất của các phần in chưa ${nhan}`}>Hạn hoàn tất</th>}
              {hanHt && <th className={th}>Cảnh báo hạn hoàn tất</th>}
              <th className={`${th} cursor-help`} title={`Ngày phần in cuối cùng ${nhan}`}>Ngày {nhan}</th>
              <th className={th}>Trạng thái</th>
              <th className={th}>Phần còn vướng</th>
            </tr>
          </thead>
          <tbody>
            {dong.length === 0 ? (
              <tr><td colSpan={soCot} className="px-4 py-8 text-center text-sm text-ink-soft">{rong}</td></tr>
            ) : dong.map((g, i) => {
              const dangMo = mo === g.khoa;
              return (
                <Fragment key={g.khoa}>
                  <tr className={`cursor-pointer ${dangMo ? 'bg-primary-wash/30' : 'hover:bg-surface-muted/50'}`}
                    onClick={() => setMo((v) => (v === g.khoa ? null : g.khoa))} title="Bấm để xem các phần in">
                    <td className={`${td} text-center text-ink-soft`}>{(trangHopLe - 1) * MOI_TRANG + i + 1}</td>
                    <td className={`${td} max-w-[9rem] break-words`}>{g.ten_khach_hang || '—'}</td>
                    <td className={`${td} whitespace-nowrap`}>
                      <span className="inline-flex items-center gap-1">
                        {laDon && <Icon name={dangMo ? 'chevron-down' : 'chevron-right'} size={14} className="shrink-0 text-primary" />}
                        {g.ma_don_hang || '—'}
                      </span>
                    </td>
                    {laDon ? (
                      <td className={so}>{fmtNum(g.so_ma_xong)} / {fmtNum(g.so_ma)}</td>
                    ) : (
                      <td className={`${td} max-w-[12rem] break-words font-medium`}>
                        <span className="inline-flex items-start gap-1">
                          <Icon name={dangMo ? 'chevron-down' : 'chevron-right'} size={14} className="mt-0.5 shrink-0 text-primary" />
                          {g.ma_hang || '—'}
                        </span>
                      </td>
                    )}
                    <td className={so}>{fmtNum(g.so_phan)}</td>
                    <td className={`${so} text-emerald-700 dark:text-emerald-300`}>{soO(g.so_phan_xong)}</td>
                    <td className={`${so} ${g.xong ? '' : 'font-semibold text-amber-700 dark:text-amber-300'}`}>{soO(g.so_phan - g.so_phan_xong)}</td>
                    <td className={so}>{ptO(g.so_phan ? (g.so_phan_xong / g.so_phan) * 100 : null)}</td>
                    <td className={so}>{soO(g.sldh)}</td>
                    <td className={`${so} font-semibold text-primary`}>{soO(g.sl)}</td>
                    <td className={`${td} whitespace-nowrap tabular-nums`}>{ngayDMY(g.han) || '—'}</td>
                    <td className={`${td} whitespace-nowrap`}><CanhBao han={g.han} homNay={homNay} xong={g.xong} /></td>
                    {hanHt && <td className={`${td} whitespace-nowrap tabular-nums`}>{ngayDMY(g.han_ht) || '—'}</td>}
                    {hanHt && <td className={`${td} whitespace-nowrap`}><CanhBao han={g.han_ht} homNay={homNay} xong={g.xong} /></td>}
                    <td className={`${td} whitespace-nowrap tabular-nums`}>{ngayDMY(g.ngay_xong) || '—'}</td>
                    <td className={`${td} whitespace-nowrap`}>
                      <Vien tone={g.xong ? 'xong' : 'chua'}>{g.xong ? `Đã ${nhan}` : `Chưa ${nhan}`}</Vien>
                    </td>
                    <td className={`${td} min-w-[12rem] max-w-[24rem] whitespace-normal break-words text-ink-soft`}>
                      {g.vuong.length ? `${g.vuong.slice(0, 6).join(', ')}${g.vuong.length > 6 ? ` … (+${g.vuong.length - 6})` : ''}` : '—'}
                    </td>
                  </tr>
                  {dangMo && (
                    <tr>
                      <td colSpan={soCot} className="border-b border-line bg-surface-muted/40 px-3 py-2">
                        <div className="sticky left-3 max-w-[calc(100vw-5rem)] overflow-x-auto">
                          <div className="mb-1 text-[11px] font-semibold text-ink-soft">
                            {fmtNum(g.so_phan)} phần in của {nhanCap} {laDon ? g.ma_don_hang : g.ma_hang} — {nhanCap} chỉ {nhan} khi mọi phần in {nhan}
                          </div>
                          <table className="min-w-max border-separate border-spacing-0 text-xs">
                            <thead>
                              <tr>
                                {laDon && <th className={th}>Mã hàng</th>}
                                <th className={th}>Phần in</th><th className={th}>Tổ</th><th className={th}>{nhanHan}</th>
                                <th className={`${th} text-right`}>SLĐH</th><th className={th}>Trạng thái</th>
                                <th className={th}>Ngày {nhan}</th><th className={th}>Nguyên nhân / còn thiếu</th>
                              </tr>
                            </thead>
                            <tbody>
                              {g.ds.map((r) => (
                                <tr key={r.phan_in_id} className="bg-surface">
                                  {laDon && <td className={`${td} max-w-[12rem] break-words`}>{r.ma_hang || '—'}</td>}
                                  <td className={`${td} min-w-[14rem]`}>
                                    <div className="font-medium text-ink">{r.ma_phan}</div>
                                    <div className="text-[11px] leading-tight text-ink-soft">{moTaPhanIn(r) || '—'}</div>
                                  </td>
                                  <td className={`${td} whitespace-nowrap`}>{r.to_ten || '—'}</td>
                                  <td className={`${td} whitespace-nowrap tabular-nums`}>{ngayDMY(r.han_finish) || '—'}</td>
                                  <td className={so}>{soO(r.sldh)}</td>
                                  <td className={`${td} whitespace-nowrap`}>{ttPhan(r)}</td>
                                  <td className={`${td} whitespace-nowrap tabular-nums`}>{ngayDMY(ngayPhan(r)) || '—'}</td>
                                  <td className={`${td} min-w-[16rem] max-w-[28rem] whitespace-normal break-words`}>
                                    {vuongPhan(r) || <span className="text-ink-soft">—</span>}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="px-4 pb-3">
        <Pagination page={trangHopLe} totalPages={soTrang} total={nhom.length} onPage={setTrang} />
      </div>
    </>
  );
}
