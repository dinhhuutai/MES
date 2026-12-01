import Icon from './Icon';

// KHỐI "BỊ TRẢ VỀ" TRÊN ĐẦU MÀN (01/12/2026, người dùng: "bên Sửa với KCS hiện thị tem trả về lên trên đầu giống của Release 1")
//   — cùng khuôn khối "Test Run trả về" của Release 1: khung đỏ + tiêu đề có số dòng, bên trong là bảng của chính màn đó
//   (truyền `children`, thường là DataTable cùng bộ cột). Không có dòng ⇒ không vẽ gì.
export default function KhoiTraVeTrenDau({ tieuDe, so, children }) {
  if (!so) return null;
  return (
    <section className="mb-4 rounded-card border border-rose-200 bg-rose-50/70 p-2 dark:border-rose-900/60 dark:bg-rose-950/30">
      <div className="mb-2 flex items-center gap-2 px-1 text-sm font-semibold text-rose-700 dark:text-rose-300">
        <Icon name="undo" size={15} /> {tieuDe} ({so})
      </div>
      {children}
    </section>
  );
}

// Dòng bị OQC trả về (badge `tra_ve` / `tra_ve_ly_do` mà KCS · Sửa đang vẽ).
export const biTraVe = (r) => !!(r && (r.tra_ve || r.tra_ve_ly_do));

// Bộ cột cho bảng trong khối: bỏ ô "chọn tất cả" ở tiêu đề (ô đó tích theo bảng chính), ô tích từng dòng giữ nguyên.
export const cotKhoiTraVe = (columns) => columns.map((c) => (c.selection ? { ...c, header: '' } : c));
