// ─────────────────────────────────────────────────────────────────────────────
// XUẤT "BÁO CÁO ĐIỀU PHỐI NHÀ MÁY" RA PDF · WORD · EXCEL (16/12/2026). Cả 3 vẽ từ CÙNG mô hình `moHinh.dungMoHinh({ xuat: true })`.
//   · Word  = tài liệu HTML kiểu Office (.doc) — Word mở thẳng, bảng/khung/gộp ô giữ nguyên, sửa tiếp được.
//   · PDF   = vẽ HTML đó vào khối ẩn khổ A4 → html2canvas → jsPDF, NGẮT TRANG GIỮA CÁC KHỐI (không cắt ngang bảng nhỏ;
//             khối cao hơn 1 trang thì mới cắt). Chữ tiếng Hàn do trình duyệt vẽ nên không cần nhúng font vào PDF.
//   · Excel = exceljs, 1 sheet khổ A4 dọc; mọi bảng đặt trên lưới 24 cột hẹp, cột của từng bảng = nhóm cột lưới theo trọng số
//             (bảng 5 cột hay 9 cột đều thẳng mép như tờ mẫu).
// Thư viện nạp lười, chỉ tải khi bấm.
// ─────────────────────────────────────────────────────────────────────────────
import { taiExcelJs } from '../../../utils/excelJs';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const nl = (s) => esc(s).replace(/\n/g, '<br>');
const NEN = { dau: '#f3f4f6', do: '#fde2e2' };
const MAU = { do: '#c00000' };
const CO = { lon: 15, vua: 13, nho: 10.5 };

function taiBlob(blob, ten) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = ten;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ── HTML (dùng chung PDF + Word) ─────────────────────────────────────────────
const oCss = (o) => {
  const s = ['border:1px solid #555', 'padding:3px 5px', 'vertical-align:middle', `text-align:${o.canh === 'giua' ? 'center' : (o.kieu === 'so' ? 'right' : 'left')}`];
  if (o.dam) s.push('font-weight:bold');
  if (o.nen) s.push(`background:${NEN[o.nen] || o.nen}`);
  if (o.mau) s.push(`color:${MAU[o.mau] || o.mau}`);
  return s.join(';');
};
const oHtml = (o, the = 'td') => {
  const x = typeof o === 'object' && o ? o : { v: o };
  return `<${the} style="${oCss(x)}"${x.gc > 1 ? ` colspan="${x.gc}"` : ''}${x.gd > 1 ? ` rowspan="${x.gd}"` : ''}>${nl(x.v)}</${the}>`;
};

function khoiHtml(b) {
  switch (b.k) {
    case 'tieu_de':
      return `<div style="text-align:center;margin-bottom:10px">${b.dong.map((d) => `<div style="font-size:${CO[d.co] || 11}pt;${d.dam ? 'font-weight:bold;' : ''}margin:${d.co === 'lon' ? '2px' : '1px'} 0">${esc(d.v)}</div>`).join('')}</div>`;
    case 'thong_tin':
      return `<table style="border-collapse:collapse;margin:2px 0 6px 0;font-size:9.5pt">${b.dong.map(([nhan, o]) => `<tr><td style="padding:1px 40px 1px 0;font-weight:bold;white-space:nowrap">${esc(nhan)}</td><td style="padding:1px 0">${nl(o.v)}</td></tr>`).join('')}</table>`;
    case 'muc':
      return `<div style="font-weight:bold;font-size:${b.nho ? 9 : 9.5}pt;margin:10px 0 4px 0;${b.mau ? `color:${MAU[b.mau]}` : ''}">${esc(b.v)}</div>`;
    case 'chu':
      return `<div style="font-size:9pt;margin:3px 0;${b.dam ? 'font-weight:bold;' : ''}${b.thut ? 'padding-left:60px;' : ''}white-space:pre-wrap">${esc(b.v)}</div>`;
    case 'doan':
      return `<div style="font-size:9pt;margin:4px 0"><b>${esc(b.nhan)}</b> ${b.o.v ? nl(b.o.v) : ''}</div>`;
    case 'bang': {
      const tong = b.cot.reduce((a, x) => a + x, 0);
      const cg = b.cot.map((w) => `<col style="width:${((w / tong) * 100).toFixed(2)}%">`).join('');
      const dau = b.dau.map((r) => `<tr>${r.map((o) => oHtml(o, 'th')).join('')}</tr>`).join('');
      const dong = b.dong.map((r) => `<tr>${r.map((o) => oHtml(o)).join('')}</tr>`).join('');
      return `<table style="width:100%;border-collapse:collapse;table-layout:fixed;font-size:8.5pt;margin:2px 0 4px 0"><colgroup>${cg}</colgroup><thead>${dau}</thead><tbody>${dong}</tbody></table>`;
    }
    default: return '';
  }
}

const FONT = "'Times New Roman', 'Malgun Gothic', 'Noto Sans KR', serif";
export function dungHtml(khoi) {
  // `flow-root` giữ lề của khối con bên trong khung ⇒ mép dưới khung = chỗ ngắt trang an toàn (PDF). Tiêu đề mục / dòng đậm
  //   đứng ngay trước 1 bảng đi CHUNG khung với bảng đó ⇒ không bị rơi cuối trang tách khỏi bảng.
  const nhom = [];
  khoi.forEach((b, i) => {
    const truoc = khoi[i - 1];
    const dinh = truoc && (truoc.k === 'muc' || (truoc.k === 'chu' && truoc.dam && b.k === 'bang'));
    if (dinh && nhom.length) nhom[nhom.length - 1].push(b); else nhom.push([b]);
  });
  return nhom.map((g) => `<div data-khoi="1" style="display:flow-root">${g.map(khoiHtml).join('')}</div>`).join('');
}

// ── WORD (.doc) ──────────────────────────────────────────────────────────────
export function xuatWord(khoi, tenGoc) {
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"><title>${esc(tenGoc)}</title>
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]-->
<style>@page WordSection1{size:21cm 29.7cm;margin:1.4cm 1.3cm 1.4cm 1.3cm}div.WordSection1{page:WordSection1}
body{font-family:${FONT};mso-fareast-font-family:"Malgun Gothic";font-size:9pt}table{mso-table-lspace:0;mso-table-rspace:0}</style></head>
<body><div class="WordSection1">${dungHtml(khoi)}</div></body></html>`;
  taiBlob(new Blob(['﻿', html], { type: 'application/msword' }), `${tenGoc}.doc`);
}

// ── PDF ──────────────────────────────────────────────────────────────────────
const RONG_PX = 760; // ~ khổ A4 trừ lề ở 96 dpi
export async function xuatPdf(khoi, tenGoc) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')]);
  const vo = document.createElement('div');
  vo.style.cssText = `position:absolute;left:0;top:0;z-index:-9999;pointer-events:none;width:${RONG_PX}px;box-sizing:border-box;padding:0 6px 0 3px;background:#fff;color:#000;font-family:${FONT};font-size:9pt;line-height:1.3;padding:0`;
  vo.innerHTML = dungHtml(khoi);
  document.body.appendChild(vo);
  try {
    await new Promise((r) => { setTimeout(r, 50); });
    const tiLe = 2;
    // Vẽ chữ bằng chính trình duyệt (SVG foreignObject) ⇒ chữ khớp khung y như màn hình; cách vẽ thường của html2canvas đẩy chữ
    //   lệch xuống, bị đường kẻ bảng cắt. Safari từ chối xuất ảnh kiểu này ⇒ lùi về cách thường (cùng cách `taiSoDoPdf`).
    const chup = (foreignObjectRendering) => html2canvas(vo, {
      foreignObjectRendering, scale: tiLe, backgroundColor: '#ffffff', logging: false, useCORS: true,
      windowWidth: Math.max(RONG_PX, window.innerWidth), windowHeight: Math.max(Math.ceil(vo.scrollHeight), window.innerHeight),
      x: 0, y: 0, scrollX: 0, scrollY: 0, width: Math.ceil(vo.scrollWidth) + 6, height: Math.ceil(vo.scrollHeight) + 4,
      // Bản sao: đưa khối về góc trên-trái, bỏ phần còn lại của trang (khối thật nằm ngoài màn hình).
      onclone: (doc, el) => {
        doc.documentElement.classList.remove('dark');
        doc.body.style.margin = '0';
        doc.body.replaceChildren(el);
        el.style.position = 'absolute';
        el.style.left = '0';
        el.style.top = '0';
        el.style.zIndex = '0';
      },
    });
    let canvas;
    try {
      canvas = await chup(true);
      canvas.toDataURL('image/jpeg', 0.1);
    } catch {
      canvas = await chup(false);
    }
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const LE = 10;
    const rongMm = 210 - LE * 2;
    const caoTrangPx = Math.floor(((297 - LE * 2) / rongMm) * canvas.width); // chiều cao 1 trang tính theo px canvas
    // Mép dưới các khối (px canvas) — chỗ ngắt trang hợp lệ.
    const top0 = vo.getBoundingClientRect().top;
    const mep = [...vo.querySelectorAll('[data-khoi]')].map((el) => Math.round((el.getBoundingClientRect().bottom - top0) * tiLe));
    let dau = 0;
    let trang = 0;
    while (dau < canvas.height - 2) {
      let cuoi = Math.min(dau + caoTrangPx, canvas.height);
      if (cuoi < canvas.height) {
        const tu = dau + caoTrangPx * 0.35;
        const den = cuoi;
        const ngat = mep.filter((m) => m > tu && m <= den);
        if (ngat.length) cuoi = ngat[ngat.length - 1];
      }
      const cat = document.createElement('canvas');
      cat.width = canvas.width;
      cat.height = cuoi - dau;
      cat.getContext('2d').drawImage(canvas, 0, dau, canvas.width, cuoi - dau, 0, 0, canvas.width, cuoi - dau);
      if (trang) pdf.addPage();
      pdf.addImage(cat.toDataURL('image/jpeg', 0.92), 'JPEG', LE, LE, rongMm, ((cuoi - dau) / canvas.width) * rongMm);
      trang += 1;
      dau = cuoi;
    }
    pdf.save(`${tenGoc}.pdf`);
  } finally {
    vo.remove();
  }
}

// ── EXCEL ────────────────────────────────────────────────────────────────────
const LUOI = 24;
const RONG_O = 4.4; // ký tự / cột lưới
// Trọng số cột → số cột lưới (dư lớn nhất), mỗi cột ≥ 1.
function chiaLuoi(cot) {
  const tong = cot.reduce((a, x) => a + x, 0);
  const tho = cot.map((w) => (w / tong) * LUOI);
  const nguyen = tho.map((x) => Math.max(1, Math.floor(x)));
  let du = LUOI - nguyen.reduce((a, x) => a + x, 0);
  const thuTu = tho.map((x, i) => [x - Math.floor(x), i]).sort((a, b) => b[0] - a[0]);
  for (let i = 0; du > 0; i = (i + 1) % thuTu.length, du -= 1) nguyen[thuTu[i][1]] += 1;
  while (du < 0) { const i = nguyen.indexOf(Math.max(...nguyen)); nguyen[i] -= 1; du += 1; }
  return nguyen;
}
const soDongChu = (v, rongKyTu) => String(v ?? '').split('\n')
  .reduce((a, d) => a + Math.max(1, Math.ceil((d.length * 1.05) / Math.max(4, rongKyTu))), 0);

export async function xuatExcel(khoi, tenGoc) {
  const ExcelJS = await taiExcelJs();
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('BAO_CAO_DIEU_PHOI', {
    pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0,
      margins: { left: 0, right: 0, top: 0, bottom: 0, header: 0, footer: 0 } },
    views: [{ showGridLines: false }],
  });
  ws.columns = Array.from({ length: LUOI }, () => ({ width: RONG_O }));
  const vien = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
  const font = (o = {}) => ({ name: 'Times New Roman', size: o.size || 9, bold: !!o.dam, color: o.mau ? { argb: 'FFC00000' } : undefined });
  let r = 1;
  const dongGop = (v, o = {}) => {
    ws.mergeCells(r, 1, r, LUOI);
    const c = ws.getCell(r, 1);
    c.value = v;
    c.font = font(o);
    c.alignment = { horizontal: o.giua ? 'center' : 'left', vertical: 'middle', wrapText: true, indent: o.thut ? 6 : 0 };
    ws.getRow(r).height = Math.max(15, soDongChu(v, LUOI * RONG_O) * 13);
    r += 1;
  };

  khoi.forEach((b) => {
    if (b.k === 'tieu_de') {
      b.dong.forEach((d) => dongGop(d.v, { giua: true, dam: d.dam, size: d.co === 'lon' ? 13 : d.co === 'vua' ? 11 : 9 }));
      r += 1;
    } else if (b.k === 'thong_tin') {
      b.dong.forEach(([nhan, o]) => {
        ws.mergeCells(r, 1, r, 9); ws.mergeCells(r, 10, r, LUOI);
        Object.assign(ws.getCell(r, 1), { value: nhan, font: font({ dam: true }) });
        Object.assign(ws.getCell(r, 10), { value: o.v ?? '', font: font(), alignment: { wrapText: true, vertical: 'top' } });
        r += 1;
      });
    } else if (b.k === 'muc') {
      r += 1;
      dongGop(b.v, { dam: true, mau: b.mau, size: 9.5 });
    } else if (b.k === 'chu') {
      dongGop(b.v, { dam: b.dam, mau: b.mau, thut: b.thut });
    } else if (b.k === 'doan') {
      dongGop(`${b.nhan} ${b.o.v || ''}`.trim(), {});
    } else if (b.k === 'bang') {
      const span = chiaLuoi(b.cot);
      const batDau = span.map((_, i) => 1 + span.slice(0, i).reduce((a, x) => a + x, 0));
      const tatCa = [...b.dau.map((d) => ({ d, dau: true })), ...b.dong.map((d) => ({ d, dau: false }))];
      const chiem = tatCa.map(() => new Array(b.cot.length).fill(false));
      const r0 = r;
      const caoDong = tatCa.map(() => 15);
      tatCa.forEach(({ d, dau }, ri) => {
        let ci = 0;
        d.forEach((oGoc) => {
          const o = typeof oGoc === 'object' && oGoc ? oGoc : { v: oGoc };
          while (ci < b.cot.length && chiem[ri][ci]) ci += 1;
          if (ci >= b.cot.length) return;
          const gc = Math.min(o.gc || 1, b.cot.length - ci);
          const gd = Math.min(o.gd || 1, tatCa.length - ri);
          for (let a = 0; a < gd; a += 1) for (let c2 = 0; c2 < gc; c2 += 1) chiem[ri + a][ci + c2] = true;
          const c1 = batDau[ci];
          const c2 = batDau[ci + gc - 1] + span[ci + gc - 1] - 1;
          const hang1 = r0 + ri;
          const hang2 = hang1 + gd - 1;
          if (c2 > c1 || hang2 > hang1) ws.mergeCells(hang1, c1, hang2, c2);
          const cell = ws.getCell(hang1, c1);
          const laSo = o.kieu === 'so' && o.v !== '' && !Number.isNaN(Number(String(o.v).replace(/\./g, '')));
          cell.value = laSo ? Number(String(o.v).replace(/\./g, '')) : (o.v ?? '');
          if (laSo) cell.numFmt = '#,##0';
          cell.font = font({ dam: o.dam || dau, mau: o.mau });
          cell.alignment = { horizontal: o.canh === 'giua' || dau ? 'center' : (laSo ? 'right' : 'left'), vertical: 'middle', wrapText: true };
          const nen = dau ? 'FFF3F4F6' : (o.nen === 'do' ? 'FFFDE2E2' : null);
          for (let a = hang1; a <= hang2; a += 1) {
            for (let c = c1; c <= c2; c += 1) {
              const x = ws.getCell(a, c);
              x.border = vien;
              if (nen) x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: nen } };
            }
          }
          if (gd === 1) {
            const rongKyTu = (c2 - c1 + 1) * RONG_O;
            caoDong[ri] = Math.max(caoDong[ri], soDongChu(o.v, rongKyTu) * 12.5 + 3);
          }
          ci += gc;
        });
      });
      caoDong.forEach((h, i) => { ws.getRow(r0 + i).height = h; });
      r = r0 + tatCa.length;
    }
  });

  const buf = await wb.xlsx.writeBuffer();
  taiBlob(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${tenGoc}.xlsx`);
}
