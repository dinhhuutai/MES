import { fmtNum } from '../../../utils/format';

// CỘT "SL TEST RUN" (02/12/2026, người dùng: "ở Đã hoàn thành với Lịch sử của Test Run thêm cột số lượng test run") — BE trả
//   `sl_test` = Σ SL các lần test (bỏ lượt HỦY) của lệnh (`planning.repository testDoneByDate`; Lịch sử: tính tới lượt đó).
//   Dùng chung DonePanel của Test Run - QA (`TestRunPage`) và Test Run - CNSP (`TestRunCnspPage`). `merge` = ô mức LỆNH.
export const COT_SL_TEST = [{
  key: 'sl_test', header: 'SL test run', className: 'text-right tabular-nums', headerClassName: 'text-right', merge: true,
  render: (r) => (r.sl_test != null ? fmtNum(r.sl_test) : '—'),
}];
export const COT_SL_TEST_EXCEL = [{ header: 'SL test run', value: (r) => (r.sl_test != null ? Number(r.sl_test) : ''), num: true }];
