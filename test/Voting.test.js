import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { eventFrom, mineAt, mined, rejectsWith, votingFixture } from "./helpers.js";

describe("Bỏ phiếu và kiểm đếm", () => {
  const state = votingFixture();

  beforeEach(async () => {
    const { contract, voter, other } = state;
    for (const name of ["Ứng cử viên A", "Ứng cử viên B", "Ứng cử viên C"]) {
      await mined(contract.addCandidate(1, name, ""));
    }
    for (const account of [voter, other]) {
      await mined(contract.authorizeVoter(1, account.address));
    }
  });

  it("Từ chối bỏ phiếu trước thời gian bắt đầu", async () => {
    const { contract, voter } = state;
    await rejectsWith(contract.connect(voter).vote(1, 1), "Election is not active");
  });

  it("Cử tri bỏ phiếu thành công ngay tại giờ bắt đầu và phát VoteCast", async () => {
    const { contract, rpc, provider, voter, start } = state;
    await rpc.request({ method: "evm_setNextBlockTimestamp", params: [start] });
    const receipt = await mined(contract.connect(voter).vote(1, 2, { gasLimit: 300_000 }));
    assert.equal((await provider.getBlock(receipt.blockNumber)).timestamp, start);
    assert.deepEqual([...eventFrom(contract, receipt, "VoteCast")], [1n, voter.address, 2n]);
    assert.equal(await contract.hasVoted(1, voter.address), true);
  });

  it("Từ chối bỏ phiếu hai lần trong cùng một cuộc bầu cử", async () => {
    const { contract, voter, rpc, start } = state;
    await mineAt(rpc, start);
    await mined(contract.connect(voter).vote(1, 1));
    await rejectsWith(contract.connect(voter).vote(1, 2), "Voter already voted");
    assert.equal(await contract.getTotalVotes(1), 1n);
  });

  it("Từ chối tài khoản chưa được cấp quyền", async () => {
    const { contract, third, rpc, start } = state;
    await mineAt(rpc, start);
    await rejectsWith(contract.connect(third).vote(1, 1), "Voter not authorized");
  });

  it("Từ chối ID ứng cử viên không tồn tại", async () => {
    const { contract, voter, rpc, start } = state;
    await mineAt(rpc, start);
    await rejectsWith(contract.connect(voter).vote(1, 0), "Candidate does not exist");
    await rejectsWith(contract.connect(voter).vote(1, 4), "Candidate does not exist");
    assert.equal(await contract.hasVoted(1, voter.address), false);
  });

  it("Từ chối phiếu tại đúng mốc kết thúc và sau đó", async () => {
    const { contract, voter, rpc, end } = state;
    await mineAt(rpc, end);
    await rejectsWith(contract.connect(voter).vote.staticCall(1, 1), "Election is not active");
    await rejectsWith(contract.connect(voter).vote(1, 1, { gasLimit: 300_000 }), "Election is not active");
  });

  it("Chỉ trả về kết quả chính thức sau giờ kết thúc", async () => {
    const { contract, rpc, start } = state;
    await rejectsWith(contract.getResults(1), "Results not available");
    await mineAt(rpc, start);
    await rejectsWith(contract.getWinners(1), "Results not available");
  });

  it("Kiểm đếm chính xác và tìm được người thắng", async () => {
    const { contract, voter, other, rpc, start, end } = state;
    await mineAt(rpc, start);
    await mined(contract.connect(voter).vote(1, 2));
    await mined(contract.connect(other).vote(1, 2));
    await mineAt(rpc, end);
    assert.deepEqual([...(await contract.getResults(1))], [0n, 2n, 0n]);
    assert.equal(await contract.getTotalVotes(1), 2n);
    assert.deepEqual([...(await contract.getWinners(1))], [2n]);
  });

  it("Một cử tri có thể bỏ phiếu trong các cuộc bầu cử độc lập", async () => {
    const { contract, voter, rpc, start, end } = state;
    await mined(contract.createElection("Bí thư", "", start, end));
    await mined(contract.addCandidate(2, "Ứng cử viên D", ""));
    await mined(contract.authorizeVoter(2, voter.address));
    await mineAt(rpc, start);
    await mined(contract.connect(voter).vote(1, 2));
    assert.equal(await contract.hasVoted(2, voter.address), false);
    await mined(contract.connect(voter).vote(2, 1));
    assert.equal(await contract.getTotalVotes(1), 1n);
    assert.equal(await contract.getTotalVotes(2), 1n);
  });

  it("Trả về tất cả ứng cử viên đồng hạng cao nhất", async () => {
    const { contract, voter, other, rpc, start, end } = state;
    await mineAt(rpc, start);
    await mined(contract.connect(voter).vote(1, 1));
    await mined(contract.connect(other).vote(1, 3));
    await mineAt(rpc, end);
    assert.deepEqual([...(await contract.getResults(1))], [1n, 0n, 1n]);
    assert.deepEqual([...(await contract.getWinners(1))], [1n, 3n]);
  });

  it("Không có người thắng khi chưa có phiếu, kể cả danh sách ứng cử viên rỗng", async () => {
    const { contract, rpc, start, end } = state;
    await mined(contract.createElection("Bí thư", "", start, end));
    await mineAt(rpc, end);
    assert.deepEqual([...(await contract.getResults(1))], [0n, 0n, 0n]);
    assert.deepEqual([...(await contract.getWinners(1))], []);
    assert.deepEqual([...(await contract.getResults(2))], []);
    assert.deepEqual([...(await contract.getWinners(2))], []);
  });
});
