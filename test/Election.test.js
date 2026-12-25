import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { eventFrom, mineAt, mined, rejectsWith, votingFixture } from "./helpers.js";

describe("Cuộc bầu cử", () => {
  const state = votingFixture();

  it("Admin tạo cuộc bầu cử, đọc dữ liệu và nhận ElectionCreated", async () => {
    const { contract, admin, start, end } = state;
    const info = await contract.getElection(1);
    assert.deepEqual([...info], [1n, "Lớp trưởng", "Bầu một người", BigInt(start), BigInt(end), 0n, 0n, 0n, 0n]);
    const receipt = await mined(contract.createElection("Bí thư", "", start, end));
    assert.equal(await contract.getElectionCount(), 2n);
    assert.deepEqual([...eventFrom(contract, receipt, "ElectionCreated")], [2n, admin.address, "Bí thư"]);
  });

  it("Từ chối thời gian bắt đầu đã qua hoặc bằng thời gian block", async () => {
    const { contract, provider, end } = state;
    const { timestamp } = await provider.getBlock("latest");
    await rejectsWith(contract.createElection.staticCall("Tên", "", timestamp - 1, end), "Start must be in future");
    await rejectsWith(contract.createElection.staticCall("Tên", "", timestamp, end), "Start must be in future");
  });

  it("Từ chối thời gian kết thúc trước hoặc bằng thời gian bắt đầu", async () => {
    const { contract, start } = state;
    await rejectsWith(contract.createElection("Tên", "", start, start), "End must be after start");
    await rejectsWith(contract.createElection("Tên", "", start, start - 1), "End must be after start");
  });

  it("Từ chối tên cuộc bầu cử và tên ứng cử viên rỗng", async () => {
    const { contract, start, end } = state;
    await rejectsWith(contract.createElection("", "", start, end), "Name required");
    await rejectsWith(contract.addCandidate(1, "", ""), "Name required");
  });

  it("Thêm ứng cử viên và phát CandidateAdded đúng dữ liệu", async () => {
    const { contract, admin } = state;
    const receipt = await mined(contract.addCandidate(1, "Ứng cử viên A", "Mô tả"));
    assert.deepEqual([...eventFrom(contract, receipt, "CandidateAdded")], [1n, admin.address, 1n, "Ứng cử viên A"]);
    assert.deepEqual([...(await contract.getCandidate(1, 1))], [1n, "Ứng cử viên A", "Mô tả"]);
    assert.equal((await contract.getCandidates(1)).length, 1);
  });

  it("Từ chối truy cập hoặc sửa một cuộc bầu cử không tồn tại", async () => {
    const { contract } = state;
    await rejectsWith(contract.getElection(0), "Election does not exist");
    await rejectsWith(contract.getElectionStatus(2), "Election does not exist");
    await rejectsWith(contract.addCandidate(2, "Ứng cử viên A", ""), "Election does not exist");
    await rejectsWith(contract.getCandidate(1, 1), "Candidate does not exist");
  });

  it("Đổi trạng thái đúng tại mốc bắt đầu và kết thúc", async () => {
    const { contract, rpc, start, end } = state;
    await mineAt(rpc, start - 1);
    assert.equal(await contract.getElectionStatus(1), 0n);
    await mineAt(rpc, start);
    assert.equal(await contract.getElectionStatus(1), 1n);
    await mineAt(rpc, end - 1);
    assert.equal(await contract.getElectionStatus(1), 1n);
    await mineAt(rpc, end);
    assert.equal(await contract.getElectionStatus(1), 2n);
  });
});
