// MÃ SỐ NHÂN VIÊN Ở Ô PHÂN CÔNG (Chuyền trưởng · Thợ in) phải TOÀN CHỮ SỐ (26/12/2026) — gương phần chữ số của backend
//   `utils/maNhanVien.js loiMaNhanVien`. Backend kiểm thêm mã có thật trong danh sách nhân viên (FE chỉ có danh sách đang hoạt động).
//   Chỉ tên, không mã ⇒ hợp lệ (người chưa có tài khoản). Trả câu lỗi đầu tiên | ''.
export function loiMaNhanVien(chuoi) {
  const ds = String(chuoi == null ? '' : chuoi).split(',').map((x) => x.trim()).filter(Boolean);
  for (let i = 0; i < ds.length; i += 1) {
    const m = ds[i].match(/^(?:.*\S)?\s+-(?:\s+(.*))?$/) || ds[i].match(/^-\s*(.*)$/);
    if (m || /\d/.test(ds[i])) {
      const ma = (m ? m[1] || '' : ds[i]).trim();
      if (!ma) return `"${ds[i]}" thiếu mã số nhân viên sau dấu gạch.`;
      if (!/^\d+$/.test(ma)) return `"${ds[i]}": mã số nhân viên chỉ được gồm chữ số, đang có ký tự lạ "${ma.replace(/\d/g, '').trim() || ' '}". Sửa lại mới lưu được.`;
    }
  }
  return '';
}
