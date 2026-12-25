# VienVote

Hệ thống bầu cử trên Ethereum cho lớp học và tổ chức nhỏ. Đồ án học phần Lập trình Blockchain.

Quản trị viên tạo cuộc bầu cử và cấp quyền cho từng ví, cử tri bỏ phiếu qua MetaMask, còn hợp đồng thông minh kiểm tra điều kiện và kiểm phiếu.

![Trang tổng quan VienVote](docs/images/tong-quan.png)

## Chức năng

- **Quản trị viên:** tạo, sửa, hủy cuộc bầu cử; quản lý ứng cử viên; cấp và thu hồi quyền bỏ phiếu trước giờ bắt đầu.
- **Cử tri:** bỏ một phiếu trong mỗi cuộc bầu cử được cấp quyền, xem các cuộc bầu cử và lịch sử bỏ phiếu của mình.
- **Khách:** xem cuộc bầu cử, ứng cử viên, kết quả sau khi kết thúc và lịch sử giao dịch mà không cần ví.

## Công nghệ

| Thành phần | Công nghệ |
| --- | --- |
| Hợp đồng thông minh | Solidity 0.8.28 |
| Biên dịch và kiểm thử | Hardhat 3, `node:test` |
| Blockchain cục bộ | Anvil 1.7.1 (Foundry) |
| Giao diện | HTML, CSS, JavaScript thuần, Ethers.js 6 |
| Ví | MetaMask |

## Cài đặt

Hướng dẫn dành cho Windows x64. Cần có [Node.js](https://nodejs.org/) từ 22.13 (đã thử với Node.js 24) và tiện ích [MetaMask](https://metamask.io/).

1. Tải mã nguồn và cài thư viện:

   ```powershell
   git clone https://github.com/phate105/VienVote-BlockChain-.git
   cd VienVote-BlockChain-
   npm.cmd ci
   ```

2. Cài Anvil vào thư mục dự án:

   ```powershell
   New-Item -ItemType Directory -Force data/tools
   npm.cmd pack @foundry-rs/anvil-win32-amd64@1.7.1 --pack-destination data/tools
   tar.exe -xf data/tools/foundry-rs-anvil-win32-amd64-1.7.1.tgz -C data/tools
   Copy-Item data/tools/package/bin/anvil.exe data/tools/anvil.exe
   ```

   Nếu đã cài Anvil, có thể thêm vào `PATH` hoặc đặt `$env:ANVIL_BIN` thành đường dẫn tới `anvil.exe`.

## Chạy

```powershell
npm.cmd start
```

Giữ terminal mở và truy cập <http://127.0.0.1:8080>. Lần đầu, hệ thống tự triển khai hợp đồng và tạo ba cuộc bầu cử mẫu. Những lần sau, dữ liệu cũ được nạp lại.

Để dừng, nhấn **Ctrl+C** và đợi dòng **Đã lưu trạng thái Anvil.** Cách sao lưu và xử lý lỗi nằm trong [Vận hành](docs/OPERATIONS.md).

## Kết nối MetaMask

Nhấn **Kết nối ví** trên trang web. Nếu cần thêm mạng thủ công:

| Mục | Giá trị |
| --- | --- |
| Tên mạng | Hardhat Local |
| RPC | `http://127.0.0.1:8545` |
| Chain ID | `31337` |
| Ký hiệu | ETH |

Lấy khóa của một ví thử nghiệm, thay `0` bằng số ví cần dùng, rồi [nhập vào MetaMask](https://support.metamask.com/start/use-an-existing-wallet/#import-using-a-private-key):

```powershell
npm.cmd run seed:more -- --account 0
```

| Ví | Vai trò trong dữ liệu mẫu |
| --- | --- |
| `#0` | Quản trị viên |
| `#1`–`#5` | Cử tri được cấp quyền ở ba cuộc bầu cử mẫu |
| `#6` | Chưa được cấp quyền ở ba cuộc bầu cử mẫu |

> [!WARNING]
> Khóa của các ví này là công khai. Chỉ dùng trên máy cục bộ, không gửi tài sản thật vào và không dùng để triển khai lên mạng công cộng.

Khi hệ thống đang chạy, có thể nạp thêm 12 cuộc bầu cử mẫu bằng `npm.cmd run seed:more`.

## Kiểm thử

```powershell
npm.cmd test
npm.cmd run test:persistence
```

Lệnh đầu chạy 34 ca kiểm thử hợp đồng. Lệnh sau cần Anvil, dùng để kiểm tra việc lưu và khôi phục dữ liệu.

## Cấu trúc

```text
contracts/   Hợp đồng Voting.sol
frontend/    Giao diện web
scripts/     Khởi động, triển khai, tạo dữ liệu mẫu
test/        Kiểm thử hợp đồng
docs/        Tài liệu
```

## Giới hạn

- **Chưa có phiếu kín.** Địa chỉ ví và ứng cử viên được chọn có thể đọc từ blockchain, kể cả khi cuộc bầu cử đang diễn ra.
- Quyền bỏ phiếu gắn với địa chỉ ví, chưa xác minh danh tính người dùng.
- Chỉ có một quản trị viên, là ví triển khai hợp đồng.
- Hệ thống chạy trên blockchain cục bộ, chưa triển khai lên mạng công cộng.

## Tài liệu

- [Thông tin dự án](docs/PROJECT_INFORMATION.md)
- [Kiến trúc](docs/ARCHITECTURE.md)
- [Hợp đồng thông minh](docs/SMART_CONTRACT.md)
- [Ca kiểm thử](docs/TEST_CASES.md)
- [Vận hành](docs/OPERATIONS.md)
