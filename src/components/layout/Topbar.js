import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Menu } from '@headlessui/react';
import Icon from '../common/Icon';
import NotificationBell from './NotificationBell';
import SoDoDongChayNut from './SoDoDongChay';
import TimTrangModule from './TimTrangModule';
import { findModuleByPath } from '../../constants/modules';
import { logout, selectAuth } from '../../store/authSlice';
import { LOGO_SRC, avatarFor } from '../../utils/brand';
import useChiXem from '../../hooks/useChiXem';

export default function Topbar() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user } = useSelector(selectAuth);
  const chiXem = useChiXem();
  // Module nhiều trang có khai `nhom` (Hệ thống) ⇒ ô TÌM TRANG ở giữa header (02/12/2026); điện thoại ở hàng đầu `ModuleLayout`.
  const { pathname } = useLocation();
  const moduleTimTrang = findModuleByPath(pathname);

  const handleLogout = () => {
    dispatch(logout());
    navigate('/login', { replace: true });
  };

  return (
    // ⚠⚠ `z-[45]` chứ KHÔNG phải `z-30` (fix 21/08/2026 — panel chuông "bị một số trang che"):
    //   Topbar `sticky` + z-index tạo STACKING CONTEXT, nên `z-40` của `Popover.Panel` bên trong chỉ
    //   có nghĩa với anh em cùng Topbar — so với phần còn lại của trang thì cả Topbar chỉ là z-30,
    //   thua BottomNav (z-40) và hoà với thanh "Đã chọn" (z-30, DOM sau nên thắng).
    // ⚠ Chọn ĐÚNG 45: phải LỚN hơn BottomNav 40 nhưng NHỎ hơn 50 để Sidebar drawer (mobile) và
    //   Modal/SidePanel (Headless UI Dialog, z-50) vẫn phủ được Topbar như thiết kế.
    <header className="sticky top-0 z-[45] flex h-header items-center justify-between border-b border-line bg-surface px-4 sm:px-6">
      <Link to="/" className="flex items-center gap-3">
        <img src={LOGO_SRC} alt="THLA" className="h-9 w-9 object-contain" />
        <div className="leading-tight">
          <div className="text-base font-bold text-ink">THLA MES</div>
          <div className="hidden text-[11px] font-medium uppercase tracking-wider text-ink-soft sm:block">
            Manufacturing Execution
          </div>
        </div>
      </Link>

      {/* Giữa thanh: nút "Sơ đồ dòng chảy" — tự ẩn ở trang không thuộc dòng chảy (21/10/2026) — + ô tìm trang của module. */}
      <div className="flex min-w-0 flex-1 items-center justify-center gap-2 px-2">
        <SoDoDongChayNut />
        {moduleTimTrang?.nhom && (
          <div className="hidden md:block"><TimTrangModule module={moduleTimTrang} kieu="header" /></div>
        )}
      </div>

      <div className="flex items-center gap-1">
      {/* ⚠ TÀI KHOẢN CHỈ XEM (mig 096) — phải NÓI RÕ ngay trên đầu màn hình.
          Không có dấu hiệu này thì khách thấy hàng loạt nút xám và tưởng hệ thống hỏng
          (đúng họ sự cố "hàng bị ẩn/khóa mà không để lại dấu vết nào trên giao diện"). */}
      {chiXem && (
        <span
          title="Tài khoản chỉ xem — xem được mọi màn hình nhưng không lưu/xác nhận/in được gì"
          className="mr-1 hidden items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold
            text-amber-700 ring-1 ring-amber-200 sm:inline-flex dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-900/60"
        >
          <Icon name="eye" size={14} /> Chế độ chỉ xem
        </span>
      )}

      {/* Chuông thông báo — tự ẩn nếu người dùng không thuộc diện nhận (mig 085). */}
      <NotificationBell />

      <Menu as="div" className="relative">
        <Menu.Button className="flex items-center gap-3 rounded-control px-2 py-1.5 hover:bg-surface-muted">
          <img
            src={avatarFor(user)}
            alt={user?.hoTen || user?.tenDangNhap || 'avatar'}
            className="h-9 w-9 rounded-full object-cover ring-1 ring-line"
          />
          <div className="hidden text-left sm:block">
            <div className="text-sm font-semibold text-ink">{user?.hoTen || user?.tenDangNhap}</div>
            <div className="text-xs text-ink-soft">{user?.chucVu || user?.phongBan || '—'}</div>
          </div>
        </Menu.Button>
        <Menu.Items className="absolute right-0 mt-2 w-52 overflow-hidden rounded-control border border-line bg-surface py-1 shadow-card-hover focus:outline-none">
          <Menu.Item>
            {({ active }) => (
              <button
                onClick={() => navigate('/thong-tin-ca-nhan')}
                className={`flex w-full items-center gap-2 px-4 py-2.5 text-sm text-ink ${active ? 'bg-surface-muted' : ''}`}
              >
                <Icon name="user" size={16} /> Thông tin cá nhân
              </button>
            )}
          </Menu.Item>
          <div className="my-1 border-t border-line" />
          <Menu.Item>
            {({ active }) => (
              <button
                onClick={handleLogout}
                className={`flex w-full items-center gap-2 px-4 py-2.5 text-sm text-ink ${active ? 'bg-surface-muted' : ''}`}
              >
                <Icon name="log-out" size={16} /> Đăng xuất
              </button>
            )}
          </Menu.Item>
        </Menu.Items>
      </Menu>
      </div>
    </header>
  );
}
