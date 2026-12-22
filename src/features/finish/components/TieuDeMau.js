// TIÊU ĐỀ BẢNG THEO MẪU EXCEL (2–3 tầng) — dùng chung bảng Danh sách đã finish (`BangFinishMau`) và Danh sách đã DONE
//   (`DoneDeliveryModal`). `cot` = cột của mẫu (`p` = đường tiêu đề từ tầng trên xuống, cùng khuôn `exportFinishPhanExcel.veSheet`):
//   ô cùng nhóm liền nhau gộp ngang, ô lá gộp dọc tới tầng cuối. `cotDau` = các cột đứng trước (gộp dọc 3 tầng).
export function tangTieuDe(cot) {
  return [0, 1, 2].map((t) => {
    const o = [];
    for (let i = 0; i < cot.length;) {
      const c = cot[i];
      if (c.p.length - 1 === t) { o.push({ ten: c.p[t], cs: 1, rs: 3 - t, la: true, k: c.k }); i += 1; } else if (c.p.length - 1 > t) {
        let j = i;
        const cung = (x) => x.p.length - 1 > t && x.p.slice(0, t + 1).join('|') === c.p.slice(0, t + 1).join('|');
        while (j + 1 < cot.length && cung(cot[j + 1])) j += 1;
        o.push({ ten: c.p[t], cs: j - i + 1, rs: 1, k: `${c.k}-n${t}` });
        i = j + 1;
      } else i += 1;
    }
    return o;
  });
}

export default function TieuDeMau({ cot, cotDau = [], th }) {
  const tang = tangTieuDe(cot);
  return (
    <thead className="sticky top-0 z-10 bg-surface-muted">
      {tang.map((hang, t) => (
        // eslint-disable-next-line react/no-array-index-key
        <tr key={t} className="border-b border-line">
          {t === 0 && cotDau.map((x) => <th key={x} rowSpan={3} className={`${th} border-r border-line/60`}>{x}</th>)}
          {hang.map((o) => (
            <th key={o.k} colSpan={o.cs} rowSpan={o.rs}
              className={`${th} border-r border-line/60 text-center ${o.la ? 'align-bottom' : ''}`}>
              <div className="whitespace-normal leading-tight">{o.ten}</div>
            </th>
          ))}
        </tr>
      ))}
    </thead>
  );
}
