# Kiến trúc

```text
Đọc:  HTML / JavaScript → Ethers JsonRpcProvider → Anvil → Voting.sol
Ghi:  HTML / JavaScript → Ethers BrowserProvider → MetaMask → Anvil → Voting.sol
Lưu:  Anvil → JSON-RPC dump/load → data/anvil-state.hex
```

## Thành phần và dữ liệu

| Thành phần | Trách nhiệm |
| --- | --- |
| `frontend/index.html`, `frontend/pages/`, `frontend/css/` | Bảng, bộ lọc, form và điều hướng. |
| `frontend/js/config.js` | Mạng cục bộ và giá trị enum cho các trang. |
| `frontend/js/blockchain.js` | Mở kết nối RPC, kiểm tra receipt triển khai, đọc tại một block nhất quán và lọc Event theo địa chỉ contract, loại hoạt động, ví gửi. |
| `frontend/js/wallet.js` | Phát hiện MetaMask, kết nối khi người dùng bấm nút, kiểm tra Chain ID, theo dõi đổi mạng hoặc tài khoản và tạo Signer. |
| `frontend/js/utils.js` | Điều hướng chung, tạo DOM, định dạng dữ liệu, vòng cập nhật và thông báo giao dịch. Chuỗi đến từ Blockchain được đưa vào DOM như văn bản. |
| `Voting.sol` | Lưu cuộc bầu cử, ứng cử viên, quyền cử tri và bộ đếm phiếu. Đây là nơi quyết định quyền và trạng thái nghiệp vụ. |
| `scripts/frontend.js` | Máy chủ HTTP Node.js phục vụ tệp tĩnh trên loopback. |
| `scripts/deploy.js`, `scripts/seed.js` | Triển khai contract, xuất `deployment.json` và tạo dữ liệu demo bằng giao dịch Ethereum cục bộ. |
| `scripts/start.js`, `scripts/anvil.js` | Khởi động node, xác minh deployment, lưu định kỳ và khôi phục snapshot có lịch sử. |

## Luồng đọc

Khi mở trang, frontend kiểm tra JSON-RPC cục bộ và receipt của lần triển khai. Địa chỉ contract và ABI đến từ tệp mà script deploy tự tạo. Mỗi lượt cập nhật lấy block hiện tại, sau đó gọi các hàm `view` ở block đó để thống kê và trạng thái trong cùng trang khớp nhau. Các cuộc gọi `eth_call` nhận dữ liệu mà không ký giao dịch, ghi block hoặc thu phí người xem. Các bảng dùng kết quả đọc từ contract.

## Luồng ghi

1. Ví được kết nối và chọn Chain ID 31337. Giao diện kiểm tra vai trò, trạng thái và dữ liệu nhập để hướng dẫn người dùng.
2. Với bỏ phiếu, frontend cho xem lại lựa chọn và kiểm tra lại ví trước khi lấy Signer. Người dùng xác nhận trong MetaMask. Ví gửi giao dịch đến Anvil.
3. EVM chạy các điều kiện `require` trong contract và ghi dữ liệu nếu giao dịch thành công. Nếu `require` thất bại, cập nhật trạng thái bị hoàn tác.
4. Frontend phân biệt giai đoạn chờ ký, đã gửi và đã xác nhận. Khi receipt có `status = 1`, trang hiển thị mã giao dịch và đọc lại dữ liệu.

## Nhật ký và quyền

Contract phát Event kèm ID cuộc bầu cử và ví thực hiện. Trang lịch sử lọc log theo các trường indexed, lấy receipt để đọc hash, người gửi, phí và gas rồi lấy block để đọc timestamp. Các thao tác bị hoàn tác không sinh Event nên không có trong nhật ký theo Event. MetaMask vẫn có thể hiện lịch sử riêng của ví. Quyền đọc trực tiếp qua JSON-RPC tùy thuộc quyền truy cập mạng local.

Hợp đồng cấp quyền theo địa chỉ. Một người có thể nắm nhiều địa chỉ, vì vậy Admin xác minh danh sách trước khi cấp quyền. Hệ thống hiển thị kết quả chính thức sau giờ kết thúc. Các phiếu có thể đọc qua calldata và Event, kể cả khi cuộc bầu cử đang diễn ra. Lịch sử công khai đọc toàn bộ Event của deployment đang dùng. Lịch sử cá nhân lọc `VoteCast` theo địa chỉ ví đang kết nối và đối chiếu receipt thành công.

## Lưu trạng thái trên Windows

Anvil giữ block lịch sử và tạo block định kỳ. Script lưu snapshot bằng `anvil_dumpState` qua tệp tạm rồi đổi tên, và nạp lại bằng `anvil_loadState`. Hai tệp cần sao lưu cùng nhau là snapshot state và deployment. Khi khôi phục, trình khởi động kiểm tra Chain ID, receipt triển khai, hash bytecode, địa chỉ Admin và ABI. Hardhat vẫn dùng cho compile và test riêng.
