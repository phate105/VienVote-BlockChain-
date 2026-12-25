# Thông tin dự án VienVote

## Mục đích và phạm vi

VienVote là đồ án Lập trình Blockchain dành cho các cuộc bầu cử trong lớp học hoặc tổ chức nhỏ. Hệ thống minh họa quản lý quyền theo địa chỉ ví, ký giao dịch, kiểm tra lịch bầu cử và tra cứu kết quả trên Ethereum cục bộ.

| Đối tượng | Quyền |
| --- | --- |
| Khách | Xem tổng quan, danh sách, ứng cử viên hợp lệ, kết quả đã công bố và giao dịch công khai. |
| Cử tri | Có quyền xem công khai. Khi kết nối đúng mạng, xem các cuộc bầu cử và lịch sử của ví mình. Chỉ gửi được phiếu khi contract xác nhận đủ điều kiện. |
| Quản trị viên | Ví triển khai hợp đồng. Tạo cuộc bầu cử, chỉnh sửa, hủy, thêm/sửa/loại ứng cử viên, cấp/thu hồi quyền cử tri. Có thể bỏ phiếu nếu ví Admin đáp ứng cùng điều kiện cử tri. |
| Ứng cử viên | Bản ghi có ID, tên và mô tả gắn với một cuộc bầu cử. |

## Quy trình nghiệp vụ

1. Admin tạo cuộc bầu cử với giờ bắt đầu sau thời điểm block và giờ kết thúc sau giờ bắt đầu. Khi còn sắp diễn ra, Admin có thể đổi lịch hoặc nội dung, quản lý ứng cử viên và danh sách cử tri.
2. Hủy là thao tác vĩnh viễn cho cuộc chưa mở. Cờ hủy ưu tiên hơn thời gian và giữ lại dữ liệu đã ghi. Ứng cử viên bị loại vẫn có ID cũ trong quản trị. ID mới luôn được cấp theo thứ tự.
3. Khi cuộc bầu cử đang mở, mỗi ví được cấp quyền có một phiếu cho một ứng cử viên hợp lệ. Giao diện hiển thị thông tin xem lại, sau đó yêu cầu ký bằng MetaMask. Contract kiểm tra lại trạng thái cuộc bầu cử, quyền của ví và lựa chọn trước khi ghi phiếu.
4. Kết quả chính thức chỉ mở khi đã kết thúc. Bảng kết quả dùng danh sách ứng cử viên hợp lệ và có thể hiển thị đồng hạng. Cuộc đã hủy không có kết quả chính thức.
5. Trang cá nhân đọc quyền hiện tại và phiếu đã ghi của địa chỉ đang kết nối. Lịch sử cá nhân đối chiếu `VoteCast` với receipt, lấy thời gian từ block và không hiển thị lựa chọn ứng cử viên. Đổi ví làm bảng cũ ẩn ngay trong lúc đọc dữ liệu mới.
6. Lịch sử công khai hiển thị chín loại Event. Có thể kết hợp tìm kiếm mã giao dịch, địa chỉ ví, ID và lọc theo hoạt động hoặc ngày. Các bảng cuộc bầu cử, ứng cử viên và cử tri có bộ lọc theo trạng thái tương ứng.

| Hành động | Sắp diễn ra | Đang diễn ra | Đã kết thúc | Đã hủy |
| --- | --- | --- | --- | --- |
| Xem chi tiết | Có | Có | Có | Có |
| Sửa/hủy, quản lý ứng cử viên và quyền | Admin | — | — | — |
| Gửi phiếu | — | Ví đủ điều kiện | — | — |
| Xem kết quả chính thức | — | — | Có | — |

## Smart Contract

`Voting.sol` có một Admin bất biến, bộ đếm cuộc bầu cử và mapping từ ID đến `Election`. Mỗi cuộc lưu lịch, ứng cử viên, cờ loại bỏ, danh sách quyền hiện tại, lịch sử địa chỉ từng được cấp quyền, trạng thái đã bỏ phiếu và số phiếu. Enum giữ nguyên ba giá trị cũ và thêm `Cancelled = 3`.

| Nhóm | Hàm |
| --- | --- |
| Quản trị cuộc bầu cử | `createElection`, `updateElection`, `cancelElection` |
| Quản trị ứng cử viên | `addCandidate`, `updateCandidate`, `removeCandidate` |
| Quản trị cử tri | `authorizeVoter`, `revokeVoter` |
| Bỏ phiếu | `vote` |
| Đọc cuộc bầu cử và kết quả | `admin`, `getElectionCount`, `getElection`, `getElectionStatus`, `getResults`, `getWinners`, `getTotalVotes` |
| Đọc ứng cử viên | `getCandidate`, `getCandidates`, `getActiveCandidates`, `isCandidateRemoved` |
| Đọc cử tri | `getAuthorizedVoters`, `getKnownVoters`, `isAuthorized`, `hasVoted`, `getVoterCount` |

| Event | Dữ liệu ngoài ID cuộc bầu cử và ví thực hiện |
| --- | --- |
| `ElectionCreated`, `ElectionUpdated` | Tên cuộc bầu cử |
| `ElectionCancelled` | Chỉ hai trường được lập chỉ mục |
| `CandidateAdded`, `CandidateUpdated` | ID và tên ứng cử viên |
| `CandidateRemoved` | ID ứng cử viên |
| `VoterAuthorized`, `VoterRevoked` | Địa chỉ cử tri |
| `VoteCast` | ID ứng cử viên |

## Kiến trúc và cấu trúc mã nguồn

HTML, CSS và JavaScript thuần hiển thị dữ liệu. Ethers.js 6.16.0 đọc Ethereum JSON-RPC. MetaMask cung cấp ví và ký các thao tác ghi. Solidity 0.8.28 chạy trên Anvil cục bộ. Hardhat 3.24.0 biên dịch và kiểm thử. Node.js phục vụ tệp tĩnh và điều phối các tiến trình.

```text
contracts/        Voting.sol và quy tắc nghiệp vụ
frontend/         Tổng quan, Quản trị, Cuộc bầu cử, Bỏ phiếu, Kết quả,
                  Lịch sử công khai, Cuộc bầu cử của tôi, Lịch sử của tôi
scripts/          Khởi động, lưu/khôi phục Anvil, deploy, seed và phục vụ frontend
test/             Bộ kiểm thử Hardhat cũ và kiểm thử nghiệp vụ nâng cấp
docs/             Hướng dẫn kiến trúc, Smart Contract và báo cáo
data/             Trạng thái cục bộ, deployment, bản sao lưu và dữ liệu kiểm thử
```

## Kiểm thử và giới hạn

Bộ test trước nâng cấp có 27 ca đạt. Bộ hiện tại gồm 27 ca cũ và 7 ca mới, tổng 34 đạt và 0 lỗi. Một bài kiểm tra riêng trên Anvil 1.7.1 xác minh khởi động lại với 43 bản ghi thuộc 9 Event, cùng địa chỉ contract, dữ liệu, receipt, hash, block, timestamp và nonce. Chi tiết nằm trong [Ca kiểm thử](TEST_CASES.md).

Dữ liệu phiếu trên chain công khai với người truy cập được node. Người nắm nhiều ví có thể được cấp quyền nhiều lần nếu danh sách Admin kiểm tra thiếu chính xác. Một máy vận hành Anvil và phải giữ bản lưu. Dữ liệu của phiên Hardhat đã tắt chỉ có thể khôi phục khi có bản lưu/export phù hợp. Các cải tiến có thể nghiên cứu sau là bảo vệ lựa chọn của cử tri, phân quyền nhiều quản trị viên và lập chỉ mục cho các bộ dữ liệu lớn.

Xem [README](../README.md) để cài đặt và chạy, [Vận hành](OPERATIONS.md) để sao lưu, khôi phục và xử lý lỗi.

