import { useEffect, useState } from 'react';
import Modal from '../../../../components/common/Modal';
import Button from '../../../../components/common/Button';
import { Field, Input, Select } from '../../../../components/common/controls';
import { fmtNum } from '../../../../utils/format';
import { caDangMo, khoaCa, ngayNgan, thuCua } from '../../utils/xepLich';
import { spGio } from './NhapDinhMuc';

const SO_CA_HIEN = 10;
const SO_CHUYEN = [5, 6, 7, 8]; // gương BE `kehoachtudong.service SO_CHUYEN`
const TOC_DO = [['DINH_MUC', 'Theo định mức'], ['THUC_TE', 'Theo tốc độ thật của máy']];

// Cài đặt của trang (áp dụng cho mọi người): giờ nghỉ, tốc độ tính, phút / vòng từng máy, ca nào máy nghỉ.
export default function CaiDatTuDongModal({ open, onClose, duLieu, kq, onLuu, dangLuu }) {
  const [f, setF] = useState(null);
  const [caDoi, setCaDoi] = useState({});
  useEffect(() => {
    if (open && duLieu) {
      setF({ ...duLieu.cai_dat, phut_vong: { ...duLieu.cai_dat.phut_vong }, nghi_phan_in_may: { ...(duLieu.cai_dat.nghi_phan_in_may || {}) } });
      setCaDoi({});
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!open || !f) return null;
  const dat = (k, v) => setF((c) => ({ ...c, [k]: v }));
  const ca = kq.may[0] ? kq.may[0].ca.filter((c) => c.kt > kq.bayGio).slice(0, SO_CA_HIEN) : [];
  const caiDatXem = { ...f, ca_doi: { ...(f.ca_doi || {}), ...caDoi } };
  const doiCa = (c, may) => setCaDoi((d) => ({ ...d, [`${khoaCa(c)}|${may}`]: caDangMo(c, may, caiDatXem) ? 'NGHI' : 'CHAY' }));
  const luu = () => onLuu({
    nghi_phan_in: Number(f.nghi_phan_in), so_chuyen: Number(f.so_chuyen), nghi_ca: Number(f.nghi_ca), toc_do: f.toc_do, nghi_chu_nhat: f.nghi_chu_nhat,
    phut_vong: Object.fromEntries(Object.entries(f.phut_vong).map(([k, v]) => [k, Number(v)])), ...(Object.keys(caDoi).length ? { ca_doi: caDoi } : {}),
    // Dọn máy riêng từng máy: ô trống ⇒ null (BE bỏ số riêng, máy về số chung).
    nghi_phan_in_may: Object.fromEntries(duLieu.may.map((m) => {
      const v = (f.nghi_phan_in_may || {})[m.ma];
      return [m.ma, v === '' || v == null ? null : Number(v)];
    })),
  });
  const oSo = (k, ten) => (
    <Field label={ten}><Input type="number" min="0" inputMode="numeric" value={f[k]} onChange={(e) => dat(k, e.target.value)} className="tabular-nums" /></Field>
  );
  return (
    <Modal open onClose={onClose} title="Cài đặt kế hoạch tự động" size="lg"
      footer={<><Button chiXemOk variant="ghost" onClick={onClose}>Hủy</Button><Button loading={dangLuu} onClick={luu}>Lưu</Button></>}>
      <div className="grid gap-x-4 sm:grid-cols-3">
        <Field label="Số chuyền chạy cùng lúc">
          <Select value={f.so_chuyen ?? 5} onChange={(e) => dat('so_chuyen', e.target.value)}>
            {SO_CHUYEN.map((n) => <option key={n} value={n}>{n} chuyền</option>)}
          </Select>
        </Field>
        {oSo('nghi_phan_in', 'Dọn máy giữa 2 phần in (phút)')}
        {oSo('nghi_ca', 'Nghỉ trong 1 ca (phút)')}
      </div>
      <p className="-mt-1 mb-3 text-xs text-ink-soft">Cùng kích vải + kích phim, hoặc cùng màu mực ⇒ in nối tiếp trên 1 chuyền, không dọn máy. Thợ in xong thì sang chuyền trống đã dọn xong. Máy nào cần số phút dọn máy khác thì ghi ở cột "Dọn máy (phút)" bên dưới — để trống = theo số chung.</p>
      <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2">
        {TOC_DO.map(([k, ten]) => (
          <label key={k} className="flex items-center gap-2 text-sm text-ink">
            <input type="radio" name="toc-do" className="h-4 w-4 accent-primary" checked={f.toc_do === k} onChange={() => dat('toc_do', k)} /> {ten}
          </label>
        ))}
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" className="h-4 w-4 accent-primary" checked={!!f.nghi_chu_nhat} onChange={(e) => dat('nghi_chu_nhat', e.target.checked)} /> Nghỉ Chủ nhật
        </label>
      </div>

      <div className="mb-4 overflow-x-auto rounded-control border border-line">
        <table className="w-full text-sm">
          <thead className="bg-surface-muted text-xs text-ink-soft">
            <tr><th className="px-3 py-2 text-left font-medium">Máy</th><th className="px-3 py-2 text-right font-medium">Số mâm</th><th className="px-3 py-2 text-right font-medium">Phút / vòng</th>
              <th className="px-3 py-2 text-right font-medium" title="Phút dọn máy giữa 2 phần in của riêng máy này — trống = theo số chung">Dọn máy (phút)</th>
              <th className="px-3 py-2 text-right font-medium">SP/giờ (1 vòng, 1 vải)</th><th className="px-3 py-2 text-right font-medium">Tốc độ thật 21 ngày</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {duLieu.may.map((m) => (
              <tr key={m.ma}>
                <td className="px-3 py-1.5 font-semibold text-ink">{m.ma}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{m.mam}</td>
                <td className="px-3 py-1.5 text-right"><Input type="number" min="1" value={f.phut_vong[m.ma] ?? ''} onChange={(e) => dat('phut_vong', { ...f.phut_vong, [m.ma]: e.target.value })} className="ml-auto !h-8 !w-20 !px-2 text-right tabular-nums" /></td>
                <td className="px-3 py-1.5 text-right">
                  <Input type="number" min="0" value={(f.nghi_phan_in_may || {})[m.ma] ?? ''} placeholder={String(f.nghi_phan_in ?? '')}
                    onChange={(e) => dat('nghi_phan_in_may', { ...(f.nghi_phan_in_may || {}), [m.ma]: e.target.value })}
                    className="ml-auto !h-8 !w-20 !px-2 text-right tabular-nums" />
                </td>
                <td className="px-3 py-1.5 text-right tabular-nums">{fmtNum(spGio({ mam: m.mam, phut_vong: Number(f.phut_vong[m.ma]) }, 1, 1))}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{m.toc_do_that ? `${Math.round(m.toc_do_that * 100)}%` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mb-1.5 text-sm font-medium text-ink">Máy chạy / nghỉ theo ca</div>
      <div className="overflow-x-auto rounded-control border border-line">
        <table className="w-full text-center text-xs">
          <thead className="bg-surface-muted text-ink-soft">
            <tr><th className="sticky left-0 bg-surface-muted px-3 py-1.5 text-left font-medium">Máy</th>
              {ca.map((c) => <th key={c.khoa} className="whitespace-nowrap px-1.5 py-1.5 font-medium">{thuCua(c.ngay)} {ngayNgan(c.ngay)}<br />{c.ma}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-line">
            {duLieu.may.map((m) => (
              <tr key={m.ma}>
                <td className="sticky left-0 bg-surface px-3 py-1 text-left text-sm font-semibold text-ink">{m.ma}</td>
                {ca.map((c) => {
                  const mo = caDangMo(c, m.ma, caiDatXem);
                  return (
                    <td key={c.khoa} className="px-1 py-1">
                      <button type="button" onClick={() => doiCa(c, m.ma)} className={`w-full rounded-md px-1.5 py-1 font-semibold ${mo ? 'bg-emerald-50 text-emerald-700' : 'bg-surface-muted text-ink-soft'}`}>{mo ? 'Chạy' : 'Nghỉ'}</button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}
