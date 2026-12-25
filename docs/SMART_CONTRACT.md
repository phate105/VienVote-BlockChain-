# Contract Voting

Contract dùng Solidity 0.8.28. Địa chỉ triển khai trở thành Admin trong constructor và được cố định cho vòng đời của contract. Mỗi cuộc bầu cử có ID tăng từ 1. Mỗi cuộc bầu cử cũng có dãy ID ứng cử viên riêng, bắt đầu từ 1.

## Dữ liệu

| Kiểu hoặc biến | Ý nghĩa |
| --- | --- |
| `ElectionStatus` | `Upcoming` (0), `Active` (1), `Ended` (2), `Cancelled` (3). Cờ hủy ưu tiên trước các mốc `block.timestamp`. |
| `Candidate` | ID, tên và mô tả ứng cử viên. Số phiếu nằm trong `Election.voteCounts`. |
| `Voter` | `index` là vị trí trong mảng cử tri cộng 1, hoặc 0 nếu chưa được cấp quyền. `voted` đánh dấu địa chỉ đã bỏ phiếu trong cuộc bầu cử. |
| `Election` | Tên, mô tả, mốc bắt đầu và kết thúc theo Epoch giây, mảng ứng cử viên, mảng địa chỉ cử tri, hai mapping theo ví và ứng cử viên, cùng tổng số phiếu. |
| `ElectionInfo` | Cấu trúc dữ liệu trả ra ngoài, chứa ID, tên, mô tả, lịch, trạng thái và các tổng số phục vụ bảng hiển thị. |
| `admin` | Biến `immutable` lưu ví triển khai. Solidity sinh getter `admin()`. |
| `electionCount` | Tổng số cuộc bầu cử, dùng để sinh ID kế tiếp và kiểm tra ID hợp lệ. |
| `elections[id]` | Mapping từ ID đến `Election`. |
| `Election.voters[address]` | Mapping từ địa chỉ đến quyền và cờ đã bỏ phiếu, độc lập theo cuộc bầu cử. |
| `Election.voteCounts[candidateId]` | Mapping số phiếu của mỗi ứng cử viên trong cuộc bầu cử. |
| `Election.removed`, `removedCount` | Cờ loại bỏ theo ID và số ứng cử viên đã loại. |
| `Election.knownVoters`, `known` | Danh sách và mapping của các ví từng được cấp quyền, gồm ví đã thu hồi quyền. |

Modifier `onlyAdmin` kiểm tra `msg.sender == admin` trước khi chạy các hàm ghi quản trị. Các hàm thay đổi ứng cử viên hoặc quyền cử tri còn kiểm tra trạng thái `Upcoming`.

## Hàm

| Hàm | Cách hoạt động |
| --- | --- |
| `constructor()` | Gán `admin` bằng ví triển khai. |
| `admin()` | Getter tự sinh, trả về địa chỉ quản trị viên. |
| `createElection(name, description, startTime, endTime)` | Kiểm tra quyền, tên có nội dung, mốc bắt đầu sau block và mốc kết thúc sau mốc bắt đầu. Tăng ID và lưu cuộc bầu cử. |
| `updateElection(id, name, description, startTime, endTime)` | Admin sửa lịch và nội dung trước giờ bắt đầu. |
| `cancelElection(id)` | Admin đánh dấu hủy trước giờ bắt đầu. Cờ hủy là vĩnh viễn. |
| `getElectionCount()` | Trả về tổng số cuộc bầu cử. |
| `getElection(id)` | Trả về `ElectionInfo` của ID hợp lệ. |
| `getElectionStatus(id)` | Trả về trạng thái tại block đang đọc. |
| `addCandidate(id, name, description)` | Thêm ứng cử viên khi còn `Upcoming`. ID bằng độ dài mảng trước khi thêm cộng 1. |
| `updateCandidate(id, candidateId, name, description)` | Sửa thông tin ứng cử viên hợp lệ khi còn `Upcoming`. |
| `removeCandidate(id, candidateId)` | Đánh dấu loại bỏ khi còn `Upcoming`, giữ nguyên ID và nội dung. |
| `getCandidate(id, candidateId)` | Trả về một ứng cử viên từ vị trí `candidateId - 1` sau khi kiểm tra ID. |
| `getCandidates(id)` | Trả về toàn bộ danh sách, gồm cả ứng cử viên đã loại. |
| `getActiveCandidates(id)`, `isCandidateRemoved(id, candidateId)` | Trả danh sách hợp lệ hoặc cờ loại bỏ theo ID. |
| `authorizeVoter(id, voter)` | Loại địa chỉ 0 và ví đã được cấp quyền, rồi thêm địa chỉ và ghi chỉ mục. |
| `revokeVoter(id, voter)` | Đưa phần tử cuối về chỗ được xóa, cập nhật chỉ mục, rút ngắn mảng và xóa trạng thái ví. Thứ tự danh sách có thể thay đổi. |
| `getAuthorizedVoters(id)` | Trả về danh sách địa chỉ được cấp quyền trong cuộc bầu cử. |
| `getKnownVoters(id)` | Trả các địa chỉ từng được cấp quyền, gồm ví đã bị thu hồi. |
| `isAuthorized(id, voter)` | Kiểm tra chỉ mục quyền khác 0. |
| `hasVoted(id, voter)` | Trả về cờ đã bỏ phiếu của ví trong cuộc bầu cử. |
| `vote(id, candidateId)` | Kiểm tra điều kiện bầu cử, ghi cờ đã bỏ phiếu và cộng hai bộ đếm. |
| `getResults(id)` | Sau khi kết thúc, trả mảng số phiếu theo cùng thứ tự với `getActiveCandidates(id)`. |
| `getWinners(id)` | Sau khi kết thúc, tìm mức phiếu cao nhất và trả về mọi ID có cùng mức phiếu đó. Trả mảng rỗng nếu tổng số phiếu bằng 0. |
| `getTotalVotes(id)` | Trả về tổng số phiếu đã ghi nhận. |
| `getVoterCount(id)` | Trả về số địa chỉ được cấp quyền hiện tại trong cuộc bầu cử. |
| `getExistingElection(id)` | Hàm private kiểm tra ID từ 1 đến `electionCount` và trả tham chiếu storage. |
| `requireCandidate(election, candidateId)` | Hàm private kiểm tra ID ứng cử viên dựa trên độ dài mảng. |
| `statusOf(election)` | Hàm private dùng cùng một quy tắc thời gian cho các thao tác đọc và ghi. |

## Event

Cả năm Event đánh chỉ mục cho `electionId` và `actor`. Hai trường này cho phép lọc log theo cuộc bầu cử hoặc địa chỉ đã gửi giao dịch.

| Event | Dữ liệu bổ sung |
| --- | --- |
| `ElectionCreated` | Tên cuộc bầu cử. |
| `ElectionUpdated` | Tên cuộc bầu cử sau chỉnh sửa. |
| `ElectionCancelled` | Hai trường chung đủ để nhận diện cuộc bầu cử và ví Admin. |
| `CandidateAdded` | ID và tên ứng cử viên. |
| `CandidateUpdated` | ID và tên ứng cử viên sau chỉnh sửa. |
| `CandidateRemoved` | ID ứng cử viên bị loại. |
| `VoterAuthorized` | Địa chỉ vừa được cấp quyền. |
| `VoterRevoked` | Địa chỉ vừa bị thu hồi quyền. |
| `VoteCast` | ID ứng cử viên được lựa chọn. |

## Luồng bỏ phiếu

Contract lấy cuộc bầu cử từ ID, đòi hỏi `startTime <= block.timestamp < endTime` và tra quyền của `msg.sender`. Nếu ví được cấp quyền, chưa bỏ phiếu và ID ứng cử viên hợp lệ, giao dịch bật cờ `voted`, tăng bộ đếm ứng cử viên và tổng số phiếu rồi phát `VoteCast`. Các bước ghi thực hiện nguyên tử. Một lần gọi lại từ ví đó gặp cờ `voted = true` và bị từ chối.

Quyền và cờ của ví thuộc mapping riêng trong từng `Election`. Nhờ vậy một ví có thể bỏ phiếu ở các cuộc bầu cử độc lập. Contract chỉ ghi số phiếu qua `vote()` và chỉ trả kết quả chính thức khi đã kết thúc. Dữ liệu lưu trữ, sự kiện và tham số giao dịch vẫn có thể đọc trên chain.
