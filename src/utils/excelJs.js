// Nạp exceljs (lười, 1 lần) — MỌI chỗ xuất Excel phải đi qua `taiExcelJs()`, KHÔNG `import('exceljs')` trực tiếp.
// Luật: file Excel xuất ra là IN ĐƯỢC NGAY ⇒ lề trang = 0 (trái · phải · trên · dưới · đầu trang · chân trang)
// cho MỌI sheet. Đặt ngay trước lúc ghi file (vá `XLSX.prototype.write` — `writeBuffer` cũng đi qua `write`)
// ⇒ hàm xuất nào tự đặt `pageSetup` / quên đặt lề cũng không sót. Các thiết lập in khác (khổ giấy, xoay ngang,
// fitToPage, lặp dòng tiêu đề…) giữ nguyên theo từng hàm xuất.
export const LE_IN_0 = Object.freeze({ left: 0, right: 0, top: 0, bottom: 0, header: 0, footer: 0 });

function vaLeIn(ExcelJS) {
  const proto = Object.getPrototypeOf(new ExcelJS.Workbook().xlsx);
  if (!proto || proto.__leIn0) return;
  const ghiGoc = proto.write;
  proto.write = function ghiLe0(...args) {
    this.workbook.eachSheet((ws) => {
      ws.pageSetup = { ...(ws.pageSetup || {}), margins: { ...LE_IN_0 } };
    });
    return ghiGoc.apply(this, args);
  };
  proto.__leIn0 = true;
}

let hua = null;
export function taiExcelJs() {
  if (!hua) {
    hua = import('exceljs')
      .then((m) => {
        const ExcelJS = m.default || m;
        vaLeIn(ExcelJS);
        return ExcelJS;
      })
      .catch((e) => { hua = null; throw e; }); // mạng xưởng rớt chunk ⇒ bấm lại được
  }
  return hua;
}
