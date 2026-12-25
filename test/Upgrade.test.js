import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { eventFrom, mineAt, mined, rejectsWith, votingFixture } from "./helpers.js";

describe("Nâng cấp quản trị cuộc bầu cử", () => {
  const state = votingFixture();

  it("chặn toàn bộ thao tác quản trị mới với tài khoản thường", async () => {
    const { contract, voter, start, end } = state;
    const guest = contract.connect(voter);
    await rejectsWith(guest.updateElection(1, "Tên", "", start, end), "Only admin");
    await rejectsWith(guest.cancelElection(1), "Only admin");
    await rejectsWith(guest.updateCandidate(1, 1, "Tên", ""), "Only admin");
    await rejectsWith(guest.removeCandidate(1, 1), "Only admin");
  });

  it("sửa lịch và nội dung, giữ nguyên ID, ứng viên và quyền", async () => {
    const { contract, admin, voter, start, end } = state;
    await mined(contract.addCandidate(1, "Ứng viên A", ""));
    await mined(contract.authorizeVoter(1, voter.address));
    const receipt = await mined(contract.updateElection(1, "Tên mới", "Mô tả mới", start + 5, end + 5));
    assert.deepEqual([...eventFrom(contract, receipt, "ElectionUpdated")], [1n, admin.address, "Tên mới"]);
    const result = await contract.getElection(1);
    assert.deepEqual([...result], [1n, "Tên mới", "Mô tả mới", BigInt(start + 5), BigInt(end + 5), 0n, 1n, 1n, 0n]);
    assert.equal(await contract.isAuthorized(1, voter.address), true);
  });

  it("kiểm tra ID, tên, thời gian và khóa sửa/hủy sau giờ bắt đầu", async () => {
    const { contract, rpc, start, end } = state;
    await rejectsWith(contract.updateElection(99, "Bầu cử", "", start, end), "Election does not exist");
    await rejectsWith(contract.updateElection(1, "", "", start, end), "Name required");
    await rejectsWith(contract.updateElection(1, "Bầu cử", "", start - 120, end), "Start must be in future");
    await rejectsWith(contract.updateElection(1, "Bầu cử", "", start, start), "End must be after start");
    for (const timestamp of [start, end]) {
      await mineAt(rpc, timestamp);
      await rejectsWith(contract.updateElection(1, "Bầu cử", "", end + 100, end + 200), "Election already started");
      await rejectsWith(contract.cancelElection(1), "Election already started");
      await rejectsWith(contract.updateCandidate(1, 1, "Tên", ""), "Election already started");
      await rejectsWith(contract.removeCandidate(1, 1), "Election already started");
    }
  });

  it("hủy vĩnh viễn, giữ lịch sử và khóa mọi thao tác", async () => {
    const { contract, admin, voter, other, rpc, start, end } = state;
    await mined(contract.addCandidate(1, "Ứng viên A", ""));
    await mined(contract.authorizeVoter(1, voter.address));
    const receipt = await mined(contract.cancelElection(1));
    assert.deepEqual([...eventFrom(contract, receipt, "ElectionCancelled")], [1n, admin.address]);
    const locked = [
      () => contract.cancelElection(1), () => contract.updateElection(1, "Tên", "", start, end),
      () => contract.addCandidate(1, "Tên", ""), () => contract.updateCandidate(1, 1, "Tên", ""),
      () => contract.removeCandidate(1, 1), () => contract.authorizeVoter(1, other.address),
      () => contract.revokeVoter(1, voter.address),
    ];
    for (const call of locked) await rejectsWith(call(), "Election cancelled");
    await mineAt(rpc, end + 1);
    const result = await contract.getElection(1);
    assert.equal(result.status, 3n);
    assert.equal(result.candidateCount, 1n);
    assert.equal(result.voterCount, 1n);
    await rejectsWith(contract.connect(voter).vote(1, 1), "Election is not active");
    await rejectsWith(contract.getResults(1), "Results not available");
    await rejectsWith(contract.getWinners(1), "Results not available");
  });

  it("sửa và loại ứng viên, giữ ID cũ và kết quả theo ID hợp lệ", async () => {
    const { contract, admin, voter, rpc, start, end } = state;
    for (const name of ["A", "B", "C"]) await mined(contract.addCandidate(1, name, ""));
    await mined(contract.authorizeVoter(1, voter.address));
    const edit = await mined(contract.updateCandidate(1, 2, "B mới", "Mô tả"));
    assert.deepEqual([...eventFrom(contract, edit, "CandidateUpdated")], [1n, admin.address, 2n, "B mới"]);
    const remove = await mined(contract.removeCandidate(1, 2));
    assert.deepEqual([...eventFrom(contract, remove, "CandidateRemoved")], [1n, admin.address, 2n]);
    await rejectsWith(contract.updateCandidate(1, 2, "B", ""), "Candidate removed");
    await rejectsWith(contract.removeCandidate(1, 2), "Candidate removed");
    await mined(contract.addCandidate(1, "D", ""));
    assert.deepEqual([...(await contract.getCandidate(1, 2))], [2n, "B mới", "Mô tả"]);
    assert.deepEqual((await contract.getActiveCandidates(1)).map(({ id }) => id), [1n, 3n, 4n]);
    assert.equal((await contract.getElection(1)).candidateCount, 3n);
    await mineAt(rpc, start);
    await rejectsWith(contract.connect(voter).vote(1, 2), "Candidate removed");
    await mined(contract.connect(voter).vote(1, 3));
    await mineAt(rpc, end);
    assert.deepEqual([...(await contract.getResults(1))], [0n, 1n, 0n]);
    assert.deepEqual([...(await contract.getWinners(1))], [3n]);
  });

  it("không chấp nhận phiếu khi toàn bộ ứng viên đã bị loại", async () => {
    const { contract, voter, rpc, start, end } = state;
    await mined(contract.addCandidate(1, "A", ""));
    await mined(contract.removeCandidate(1, 1));
    await mined(contract.authorizeVoter(1, voter.address));
    await mineAt(rpc, start);
    await rejectsWith(contract.connect(voter).vote(1, 1), "Candidate removed");
    await mineAt(rpc, end);
    assert.equal(await contract.getTotalVotes(1), 0n);
    assert.deepEqual([...(await contract.getResults(1))], []);
    assert.deepEqual([...(await contract.getWinners(1))], []);
  });

  it("giữ danh sách cử tri từng được cấp quyền và không trùng khi cấp lại", async () => {
    const { contract, voter } = state;
    await mined(contract.authorizeVoter(1, voter.address));
    await mined(contract.revokeVoter(1, voter.address));
    assert.deepEqual([...(await contract.getKnownVoters(1))], [voter.address]);
    assert.deepEqual([...(await contract.getAuthorizedVoters(1))], []);
    await mined(contract.authorizeVoter(1, voter.address));
    assert.deepEqual([...(await contract.getKnownVoters(1))], [voter.address]);
    assert.equal(await contract.getVoterCount(1), 1n);
  });
});

