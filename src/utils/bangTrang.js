// CHIỀU CAO BẢNG CỦA TRANG DẠNG "BẢNG LỚN" (21/12/2026, người dùng: "bấm bộ lọc thì bảng dữ liệu bị nhỏ lại — cho bảng cố định
//   chiều cao gần bằng 1 màn hình để xem cùng lúc nhiều dòng"). Bản cũ: khung trang cao đúng 1 màn, bảng `flex-1` ăn phần còn lại
//   ⇒ mở panel lọc / khối tổng xuống dòng là bảng co lại. Nay: khung trang cao tự nhiên, VÙNG CUỘN của bảng cao cố định = màn hình
//   − thanh trên (72 px) − đệm (~88 px) ⇒ cuộn trang xuống là bảng chiếm gần trọn màn; mở bộ lọc thì trang dài thêm, bảng giữ nguyên.
//   Dùng cho vùng cuộn của bảng (kèm `overflow-auto`), tiêu đề bảng `sticky top-0` vẫn dính trong vùng cuộn.
export const BANG_TRANG = 'h-[calc(100dvh-10rem)] min-h-[24rem]';

// BẢNG TRONG MODAL LẤP ĐẦY (`Modal lapDay`, 21/12/2026): bảng chiếm phần còn lại nhưng KHÔNG co dưới ~55% màn hình — mở bộ lọc
//   thì thân modal cuộn (Modal lapDay cho thân cuộn dọc khi nội dung dài hơn), bảng giữ chiều cao để xem được nhiều dòng.
export const BANG_MODAL = 'min-h-[55dvh] flex-1';
