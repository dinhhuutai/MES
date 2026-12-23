import Icon from '../../../components/common/Icon';

// ─────────────────────────────────────────────────────────────────────────────
// VẼ MÔ HÌNH BÁO CÁO ĐIỀU PHỐI TRÊN MÀN HÌNH (16/12/2026) — cùng mô hình với bản xuất (`moHinh.js`), khác ở chỗ ô có `nhap`
//   là ô SỬA TẠI CHỖ (nền vàng nhạt), bảng danh sách nhập tay có nút thêm / xóa dòng / chọn từ READY; bảng 4.5 / 4.6 có dòng
//   TỰ ĐỘNG ở đầu (`sua.tuDong`; xóa = ẩn khỏi báo cáo ngày đó, hiện lại được), dòng thêm tay ở dưới.
// ─────────────────────────────────────────────────────────────────────────────

const NEN = { dau: 'bg-slate-100', do: 'bg-red-100' };
const CANH = (o) => (o.canh === 'giua' ? 'text-center' : (o.kieu === 'so' ? 'text-right' : 'text-left'));
const O_NHAP = 'w-full rounded border border-amber-200 bg-amber-50/70 px-1.5 py-1 text-[12px] text-ink outline-none focus:border-primary focus:bg-white disabled:cursor-not-allowed disabled:opacity-70';

function ONhap({ o, onDoi, khoa, chuDai }) {
  if (o.dai || chuDai) {
    return (
      <textarea rows={o.dai ? 4 : 2} value={o.v ?? ''} disabled={khoa} onChange={(e) => onDoi(o.nhap, e.target.value)}
        className={`${O_NHAP} resize-y ${CANH(o)}`} />
    );
  }
  if (o.kieu === 'so') {
    return (
      <input inputMode="numeric" value={o.v === '0' ? '' : o.v} placeholder="0" disabled={khoa}
        onChange={(e) => onDoi(o.nhap, e.target.value.replace(/[^\d]/g, ''))} className={`${O_NHAP} text-center`} />
    );
  }
  return <input value={o.v ?? ''} disabled={khoa} onChange={(e) => onDoi(o.nhap, e.target.value)} className={`${O_NHAP} ${CANH(o)}`} />;
}

function O({ o: oGoc, the: The = 'td', onDoi, khoa }) {
  const o = typeof oGoc === 'object' && oGoc ? oGoc : { v: oGoc };
  const lop = [
    'border border-slate-400 px-1.5 py-1 align-middle text-[12px] leading-snug',
    CANH(o), o.dam || The === 'th' ? 'font-semibold' : '', NEN[o.nen] || '', o.mau === 'do' ? 'text-red-700' : '',
  ].join(' ');
  return (
    <The className={lop} colSpan={o.gc > 1 ? o.gc : undefined} rowSpan={o.gd > 1 ? o.gd : undefined}>
      {o.nhap ? <ONhap o={o} onDoi={onDoi} khoa={khoa} /> : <span className="whitespace-pre-line">{o.v}</span>}
    </The>
  );
}

function Bang({ b, onDoi, khoa, onThemDong, onXoaDong, onChon, onAnDong, onHienLai }) {
  const tong = b.cot.reduce((a, x) => a + x, 0);
  const sua = b.sua;
  const tuDong = (sua && sua.tuDong) || 0; // dòng tự động ở đầu bảng (4.5 / 4.6), dòng tay đếm từ sau
  const soTay = b.dong.length - tuDong;
  return (
    <div className="my-1 overflow-x-auto">
      <table className="w-full min-w-[640px] table-fixed border-collapse">
        <colgroup>
          {b.cot.map((w, i) => <col key={i} style={{ width: `${(w / tong) * 100}%` }} />)}
          {sua && <col style={{ width: 36 }} />}
        </colgroup>
        <thead>
          {b.dau.map((r, ri) => (
            <tr key={ri}>
              {r.map((o, ci) => <O key={ci} o={o} the="th" onDoi={onDoi} khoa={khoa} />)}
              {sua && ri === 0 && <th className="border border-slate-400 bg-slate-100" rowSpan={b.dau.length} />}
            </tr>
          ))}
        </thead>
        <tbody>
          {b.dong.map((r, ri) => (
            <tr key={ri}>
              {r.map((o, ci) => <O key={ci} o={o} onDoi={onDoi} khoa={khoa} />)}
              {sua && ri < tuDong && (
                <td className="border border-slate-400 text-center">
                  {sua.khoaTu && sua.khoaTu[ri] && (
                    <button type="button" disabled={khoa} onClick={() => onAnDong(sua.ds, sua.khoaTu[ri])} title="Xóa khỏi báo cáo (dòng hệ thống tự lấy)"
                      className="rounded p-1 text-ink-soft hover:bg-red-50 hover:text-danger disabled:opacity-40">
                      <Icon name="trash-2" size={14} />
                    </button>
                  )}
                </td>
              )}
              {sua && ri >= tuDong && (
                <td className="border border-slate-400 text-center">
                  <button type="button" disabled={khoa} onClick={() => onXoaDong(sua.ds, ri - tuDong)} title="Xóa dòng"
                    className="rounded p-1 text-ink-soft hover:bg-red-50 hover:text-danger disabled:opacity-40">
                    <Icon name="trash-2" size={14} />
                  </button>
                </td>
              )}
            </tr>
          ))}
          {sua && !b.dong.length && (
            <tr><td colSpan={b.cot.length + 1} className="border border-slate-400 px-2 py-2 text-center text-[12px] text-ink-soft">
              Chưa có dòng — bản xuất ghi “Đã kiểm tra và không phát sinh”
            </td></tr>
          )}
        </tbody>
      </table>
      {sua && (
        <div className="mt-1.5 flex flex-wrap gap-2">
          <button type="button" disabled={khoa || soTay >= sua.toiDa} onClick={() => onThemDong(sua.ds)}
            className="inline-flex items-center gap-1 rounded-control border border-line px-2.5 py-1 text-xs font-medium text-primary hover:bg-primary-wash disabled:opacity-40">
            <Icon name="plus" size={14} /> Thêm dòng
          </button>
          {sua.chon && (
            <button type="button" disabled={khoa || soTay >= sua.toiDa} onClick={() => onChon(sua.ds, sua.chon)}
              className="inline-flex items-center gap-1 rounded-control border border-line px-2.5 py-1 text-xs font-medium text-primary hover:bg-primary-wash disabled:opacity-40">
              <Icon name="list" size={14} /> {sua.chon === 'READY' ? 'Chọn từ READY' : 'Chọn từ OPEN / READY'}
            </button>
          )}
          {sua.daAn > 0 && (
            <button type="button" disabled={khoa} onClick={() => onHienLai(sua.ds)}
              className="inline-flex items-center gap-1 rounded-control border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-40">
              <Icon name="rotate-cw" size={14} /> Hiện lại {sua.daAn} dòng đã xóa
            </button>
          )}
          <span className="self-center text-[11px] text-ink-soft">{tuDong ? `Thêm tay tối đa ${sua.toiDa} dòng (dưới danh sách tự động)` : `Tối đa ${sua.toiDa} dòng`}</span>
        </div>
      )}
    </div>
  );
}

export default function KhoiBaoCao({ khoi, onDoi, khoa, onThemDong, onXoaDong, onChon, onAnDong, onHienLai, phuOpen }) {
  return (
    <div className="space-y-1 font-[Inter] text-ink">
      {khoi.map((b, i) => {
        const key = `${b.k}-${i}`;
        if (b.k === 'tieu_de') {
          return (
            <div key={key} className="mb-3 text-center">
              {b.dong.map((d) => (
                <div key={d.v} className={`${d.co === 'lon' ? 'text-base sm:text-lg' : d.co === 'vua' ? 'text-sm sm:text-[15px]' : 'text-xs'} ${d.dam ? 'font-bold' : 'text-ink-soft'}`}>{d.v}</div>
              ))}
            </div>
          );
        }
        if (b.k === 'thong_tin') {
          return (
            <div key={key} className="grid max-w-xl grid-cols-[minmax(0,15rem)_1fr] gap-x-6 gap-y-0.5 py-1 text-[13px]">
              {b.dong.map(([nhan, o]) => [
                <div key={`n-${nhan}`} className="font-semibold">{nhan}</div>,
                <div key={`v-${nhan}`}>{o.nhap ? <ONhap o={o} onDoi={onDoi} khoa={khoa} /> : o.v}</div>,
              ])}
            </div>
          );
        }
        if (b.k === 'muc') {
          const laOpen = b.v.startsWith('2.1.');
          return (
            <div key={key} className={`flex flex-wrap items-center gap-2 pt-3 ${b.nho ? 'text-[13px]' : 'text-sm'} font-bold ${b.mau === 'do' ? 'text-red-700' : ''}`}>
              <span>{b.v}</span>
              {laOpen && phuOpen}
            </div>
          );
        }
        if (b.k === 'chu') {
          return <div key={key} className={`whitespace-pre-wrap text-[12.5px] ${b.dam ? 'font-semibold' : ''} ${b.thut ? 'sm:pl-16' : ''} ${b.mau === 'do' ? 'text-red-700' : ''}`}>{b.v}</div>;
        }
        if (b.k === 'doan') {
          return (
            <div key={key} className={`py-1 text-[12.5px] ${b.cung ? 'flex flex-col gap-1 sm:flex-row sm:items-start sm:gap-3' : ''}`}>
              <div className="shrink-0 font-semibold sm:min-w-[16rem]">{b.nhan}</div>
              <div className="min-w-0 flex-1"><ONhap o={b.o} onDoi={onDoi} khoa={khoa} chuDai /></div>
            </div>
          );
        }
        if (b.k === 'bang') {
          return <Bang key={key} b={b} onDoi={onDoi} khoa={khoa} onThemDong={onThemDong} onXoaDong={onXoaDong} onChon={onChon}
            onAnDong={onAnDong} onHienLai={onHienLai} />;
        }
        return null;
      })}
    </div>
  );
}
