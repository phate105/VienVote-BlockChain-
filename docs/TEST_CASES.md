# Ca kiểm thử

Chạy `npm.cmd test`. Hardhat biên dịch `Voting.sol`, sau đó `node:test` chạy bốn nhóm kiểm thử JavaScript với Ethers.js. Mỗi ca tạo mạng Hardhat mô phỏng mới và triển khai contract. Các ca kiểm tra thời gian sử dụng `evm_setNextBlockTimestamp` và `evm_mine`. Các ca Event đọc log từ receipt thực tế.

| # | Tình huống | Kết quả mong đợi |
| --- | --- | --- |
| 1 | Triển khai Voting | Địa chỉ có bytecode. |
| 2 | Đọc Admin | Trùng địa chỉ triển khai. |
| 3 | Admin tạo cuộc bầu cử | ID và thông tin đúng, bộ đếm tăng. |
| 4 | Ví thường tạo cuộc bầu cử | Revert `Only admin`. |
| 5 | Bắt đầu trong quá khứ hoặc bằng giờ block, kết thúc trước hoặc bằng bắt đầu | Revert theo điều kiện thời gian tương ứng. |
| 6 | Admin thêm ứng cử viên | Đọc được ứng cử viên với đúng ID và nội dung. |
| 7 | Ví thường thêm ứng cử viên | Revert `Only admin`. |
| 8 | Cấp quyền cử tri | Ví xuất hiện đúng một lần trong danh sách, số cử tri là 1. |
| 9 | Cấp quyền trùng | Revert, số cử tri giữ nguyên. |
| 10 | Thu hồi trước giờ bắt đầu | Xóa đúng ví, giữ chính xác chỉ mục của ví còn lại và có thể cấp lại. |
| 11 | Thêm ứng cử viên sau khi đã bắt đầu | Revert `Election already started`. |
| 12 | Cấp hoặc thu hồi quyền khi đang diễn ra hoặc đã kết thúc | Revert `Election already started`. |
| 13 | Bỏ phiếu trước giờ bắt đầu | Revert `Election is not active`. |
| 14 | Cử tri hợp lệ gửi phiếu | Giao dịch thành công, `hasVoted` là true. |
| 15 | Gửi phiếu thứ hai | Revert `Voter already voted`, tổng phiếu không tăng. |
| 16 | Ví chưa được cấp quyền gửi phiếu | Revert `Voter not authorized`. |
| 17 | Chọn ứng cử viên ID 0 hoặc chưa tồn tại | Revert và cờ đã bỏ phiếu giữ nguyên. |
| 18 | Bỏ phiếu khi đã tới giờ kết thúc | Revert `Election is not active`. |
| 19 | Hai ví chọn cùng ứng cử viên | Kết quả có đúng hai phiếu cho ID đã chọn, người thắng duy nhất. |
| 20 | Một ví tham gia hai cuộc bầu cử | Cờ đã bỏ phiếu và số phiếu cập nhật riêng từng cuộc. |
| 21 | Hai ứng cử viên có cùng số phiếu cao nhất | Danh sách người thắng chứa cả hai ID. |
| 22 | Không có phiếu hoặc không có ứng cử viên | Danh sách người thắng rỗng. |
| 23 | Tạo, thêm ứng cử viên, cấp quyền, thu hồi, bỏ phiếu | Năm loại Event xuất hiện với đúng trường chỉ mục và dữ liệu. |
| 24 | Đọc hoặc sửa theo ID cuộc bầu cử không tồn tại | Revert `Election does not exist`. |
| 25 | Đọc tại các mốc biên, bỏ phiếu đúng mốc bắt đầu | Đổi trạng thái đúng giây. Giao dịch được chấp nhận tại giờ bắt đầu và bị từ chối từ giờ kết thúc. |

Bộ kiểm thử còn bao gồm tên rỗng, địa chỉ 0, ví thường cấp hoặc thu hồi quyền và yêu cầu kết quả trước khi kết thúc. Một ca có thể kiểm tra nhiều điều kiện trong bảng.

## Đối chiếu giao diện

1. Chạy `npm.cmd start` theo README, sau đó mở tám trang. Kiểm tra bảng tổng quan, bộ lọc và link chi tiết.
2. Dùng MetaMask với ví `#0`. Kiểm tra form quản trị cho cuộc bầu cử sắp diễn ra, sau đó đổi sang cuộc đang diễn ra để xác nhận các form bị khóa.
3. Đổi sang ví `#1`. Bỏ phiếu trong cuộc **Bầu cử bí thư**. Kiểm tra lúc chờ ký, trạng thái đã gửi, trạng thái đã xác nhận, mã giao dịch và cờ đã bỏ phiếu. Kiểm tra ví `#6` không gửi được phiếu.
4. Thử từ chối một yêu cầu ký và chuyển sang mạng khác. Trang cần báo trạng thái tương ứng và chỉ bật thao tác khi dùng Hardhat Local.
5. Mở kết quả của cuộc đã kết thúc rồi chọn cuộc còn mở. Mở lịch sử và đối chiếu hash, gas, thời điểm với receipt và block trên node.

## Kết quả lần nâng cấp

| Hạng mục | Đạt | Không đạt |
| --- | ---: | ---: |
| Bộ Hardhat trước thay đổi | 27 | 0 |
| Bộ Hardhat sau thay đổi | 34 | 0 |
| Kiểm tra dừng và mở lại Anvil | 1 | 0 |

Bảy ca mới trong `test/Upgrade.test.js` kiểm tra phân quyền, chỉnh sửa, ràng buộc thời gian, hủy, loại ứng cử viên và kiểm đếm theo ID hợp lệ, tình huống hết ứng cử viên và tình trạng cử tri từng được cấp quyền.

`npm.cmd run test:persistence` dùng Anvil 1.7.1 ở cổng 18545. Sau khi lưu, bài kiểm tra dừng tiến trình và kiểm tra RPC đã ngắt trước khi mở lại. Địa chỉ, bytecode, quyền, kết quả, phiếu, cờ hủy và loại, cùng 43 log thuộc 9 Event đều khớp. Bài kiểm tra đối chiếu hash, receipt, block number, timestamp và nonce, sau đó gửi thành công giao dịch mới. Thời gian block đã tiếp tục tiến lên sau khi khôi phục.

Trên bản sao workspace, `npm.cmd start -- --init-new` đã tạo blockchain mẫu. Ctrl+C in xác nhận đã lưu. Lần chạy `npm.cmd start` tiếp theo phục vụ website với HTTP 200 và khôi phục đúng receipt triển khai cùng 31 log mẫu.

Microsoft Edge đã chạy qua tìm kiếm và lịch sử công khai, form quản trị, trang cá nhân, đổi ví, quay lại, từ chối và xác nhận gửi phiếu. Ví được mô phỏng qua giao diện Ethereum của trình duyệt và các trạng thái, giao dịch trong bài kiểm tra đều dùng Anvil. Cửa sổ tiện ích MetaMask thật vẫn cần được kiểm tra thủ công.
