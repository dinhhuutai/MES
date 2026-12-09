// GỐC ĐỊA CHỈ BACKEND — dùng chung cho axios, API công khai và socket.
//   · REACT_APP_BASE_URL = "https://api-mes…" ⇒ gọi sang tên miền API riêng (cách triển khai IIS cũ).
//   · REACT_APP_BASE_URL = ""  (ĐẶT RỖNG, bản Docker) ⇒ CÙNG ĐỊA CHỈ với trang: nginx chuyển /api, /socket.io, /uploads
//     vào backend ⇒ 1 tên miền, không CORS. Dùng `??` để chuỗi rỗng được giữ, không rơi về localhost.
//   · Không đặt ⇒ localhost:5000 (chạy dev).
export const API_GOC = process.env.REACT_APP_BASE_URL ?? 'http://localhost:5000';
