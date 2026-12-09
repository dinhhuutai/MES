import { io } from 'socket.io-client';
import { API_GOC } from './apiGoc';

let socket = null;

export function getSocket() {
  if (!socket) {
    // Gốc rỗng (bản Docker, cùng địa chỉ) ⇒ `io(undefined)` = nối về chính địa chỉ trang.
    socket = io(API_GOC || undefined, {
      // Bắt đầu bằng polling rồi nâng lên WebSocket (03/11/2026: IIS ARR đã trả 101). Mạng / proxy nào chặn WebSocket thì
      // lượt nâng cấp hỏng và socket vẫn chạy polling như trước, không ảnh hưởng người dùng.
      transports: ['polling', 'websocket'],
      upgrade: true,
      withCredentials: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
    });
    if (process.env.NODE_ENV !== 'production') {
      socket.on('connect', () => console.log('[socket] connected', socket.id));
      socket.on('connect_error', (e) => console.warn('[socket] connect_error', e.message));
    }
  }
  return socket;
}
