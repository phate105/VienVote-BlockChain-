import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ZeroAddress } from "ethers";
import { eventFrom, mineAt, mined, rejectsWith, votingFixture } from "./helpers.js";

describe("Phân quyền", () => {
  const state = votingFixture();

  it("Triển khai thành công và đặt ví triển khai làm Admin", async () => {
    const { contract, provider, admin } = state;
    assert.notEqual(await provider.getCode(await contract.getAddress()), "0x");
    assert.equal(await contract.admin(), admin.address);
  });

  it("Từ chối người không phải Admin tạo cuộc bầu cử", async () => {
    const { contract, voter, start, end } = state;
    await rejectsWith(contract.connect(voter).createElection("Bí thư", "", start, end), "Only admin");
  });

  it("Từ chối người không phải Admin thêm ứng cử viên", async () => {
    const { contract, voter } = state;
    await rejectsWith(contract.connect(voter).addCandidate(1, "Ứng cử viên A", ""), "Only admin");
  });

  it("Từ chối người không phải Admin cấp hoặc thu hồi quyền", async () => {
    const { contract, voter, other } = state;
    await rejectsWith(contract.connect(voter).authorizeVoter(1, other.address), "Only admin");
    await rejectsWith(contract.connect(voter).revokeVoter(1, other.address), "Only admin");
  });

  it("Cấp quyền, ghi đúng danh sách và phát VoterAuthorized", async () => {
    const { contract, admin, voter } = state;
    const receipt = await mined(contract.authorizeVoter(1, voter.address));
    assert.deepEqual([...eventFrom(contract, receipt, "VoterAuthorized")], [1n, admin.address, voter.address]);
    assert.equal(await contract.isAuthorized(1, voter.address), true);
    assert.deepEqual([...(await contract.getAuthorizedVoters(1))], [voter.address]);
    assert.equal(await contract.getVoterCount(1), 1n);
  });

  it("Từ chối địa chỉ 0 và cấp quyền trùng, giữ thống kê chính xác", async () => {
    const { contract, voter } = state;
    await rejectsWith(contract.authorizeVoter(1, ZeroAddress), "Invalid voter address");
    await mined(contract.authorizeVoter(1, voter.address));
    await rejectsWith(contract.authorizeVoter(1, voter.address), "Voter already authorized");
    assert.equal(await contract.getVoterCount(1), 1n);
  });

  it("Thu hồi đúng địa chỉ, cập nhật chỉ mục và hỗ trợ cấp lại trước giờ bắt đầu", async () => {
    const { contract, admin, voter, other } = state;
    await mined(contract.authorizeVoter(1, voter.address));
    await mined(contract.authorizeVoter(1, other.address));
    const receipt = await mined(contract.revokeVoter(1, voter.address));
    assert.deepEqual([...eventFrom(contract, receipt, "VoterRevoked")], [1n, admin.address, voter.address]);
    assert.equal(await contract.isAuthorized(1, voter.address), false);
    assert.deepEqual([...(await contract.getAuthorizedVoters(1))], [other.address]);
    await rejectsWith(contract.revokeVoter(1, voter.address), "Voter not authorized");
    await mined(contract.revokeVoter(1, other.address));
    await mined(contract.authorizeVoter(1, voter.address));
    assert.equal(await contract.getVoterCount(1), 1n);
  });

  it("Khóa danh sách ứng cử viên khi bắt đầu", async () => {
    const { contract, rpc, start } = state;
    await mineAt(rpc, start);
    await rejectsWith(contract.addCandidate(1, "Ứng cử viên A", ""), "Election already started");
  });

  it("Khóa cấp và thu hồi quyền cử tri khi bắt đầu và sau khi kết thúc", async () => {
    const { contract, voter, other, rpc, start, end } = state;
    await mined(contract.authorizeVoter(1, voter.address));
    for (const timestamp of [start, end]) {
      await mineAt(rpc, timestamp);
      await rejectsWith(contract.authorizeVoter(1, other.address), "Election already started");
      await rejectsWith(contract.revokeVoter(1, voter.address), "Election already started");
    }
  });
});
