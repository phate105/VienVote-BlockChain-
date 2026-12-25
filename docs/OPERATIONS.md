# Vận hành

## Dừng hệ thống

Chờ các giao dịch đang thực hiện được xác nhận, rồi nhấn **Ctrl+C** trong terminal đã chạy `npm.cmd start`. Đợi dòng **Đã lưu trạng thái Anvil.** trước khi đóng terminal. Nếu Windows hỏi `Terminate batch job (Y/N)?`, nhập `Y` sau khi đã thấy dòng đó. Trong lúc chạy, trạng thái cũng được lưu mỗi 15 giây.

## Sao lưu và khôi phục

Dữ liệu blockchain gồm hai tệp phải đi cùng nhau:

- `data/anvil-state.hex`: trạng thái và lịch sử của blockchain.
- `data/anvil-deployment.json`: địa chỉ, ABI và receipt của hợp đồng.

**Sao lưu:** dừng hệ thống rồi chép cả hai tệp.

**Khôi phục:** dừng hệ thống, cất bản hiện tại sang thư mục khác, đặt cả hai tệp từ cùng một bản sao vào `data/`, rồi chạy `npm.cmd start`. Tệp `frontend/deployment.json` được tạo lại tự động.

Thư mục `data/` không được đưa lên Git. Mỗi bản clone tạo blockchain riêng với dữ liệu mẫu.

## Tạo blockchain mới khi còn deployment cũ

Nếu terminal báo **Có deployment cũ**, nghĩa là có `frontend/deployment.json` nhưng không có bản lưu Anvil đi kèm. Lệnh sau sao lưu cấu hình cũ vào `data/legacy/`, triển khai hợp đồng mới và nạp dữ liệu mẫu. Dữ liệu của blockchain cũ không được chuyển sang.

```powershell
npm.cmd start -- --init-new
```

## Xử lý lỗi thường gặp

| Hiện tượng | Xử lý |
| --- | --- |
| Cổng 8080 đang được dịch vụ khác sử dụng | Dừng ứng dụng đang giữ cổng. Web chạy trong WSL hoặc Docker cũng có thể chiếm cổng này trên Windows. Tìm tiến trình bằng `Get-NetTCPConnection -LocalPort 8080 -State Listen`. |
| Cổng 8545 đang được dùng | Kiểm tra terminal khác đang chạy Hardhat hoặc Anvil. Lưu dữ liệu cần giữ trước khi dừng tiến trình đó. |
| Không tìm thấy Anvil | Cài theo [README](../README.md), hoặc đặt `$env:ANVIL_BIN` thành đường dẫn tới `anvil.exe`. |
| Sai Chain ID hoặc sai ví | Chọn mạng có Chain ID `31337` và tài khoản thử nghiệm đã nhập. |
| `Nonce too high` sau khi tạo blockchain mới | Trong MetaMask, chọn ví thử nghiệm rồi mở **Settings → Developer tools → Delete activity and nonce data**. [Hướng dẫn MetaMask](https://support.metamask.com/configure/accounts/how-to-clear-your-account-activity-reset-account/) |
| Thời gian không hợp lệ | Xem giờ blockchain trên trang Quản trị. Giờ bắt đầu phải ở tương lai và trước giờ kết thúc. |
| Deployment hoặc ABI không khớp, thiếu tệp trạng thái | Giữ nguyên các tệp trong `data/`, rồi khôi phục cặp tệp được sao lưu cùng thời điểm và đúng phiên bản mã nguồn. |
