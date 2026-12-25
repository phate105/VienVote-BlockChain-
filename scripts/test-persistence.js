import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { Contract, JsonRpcProvider, keccak256 } from "ethers";
import { project, rpc, startAnvil } from "./anvil.js";

const port = 18545;
const url = "http://127.0.0.1:" + port;
const data = join(project, "data");
await mkdir(data, { recursive: true });
const directory = await mkdtemp(join(data, "persistence-test-"));
const state = join(directory, "state.hex");
const metadata = join(directory, "deployment.json");
const env = { ...process.env, VOTING_RPC_URL: url, VOTING_DEPLOYMENT_FILE: metadata };
const openProvider = () => new JsonRpcProvider(url, 31337, { cacheTimeout: -1, pollingInterval: 250 });
const mined = async (tx) => (await tx).wait();
function run(script) {
  const child = spawn(process.execPath, [script], { cwd: project, env, stdio: "inherit" });
  return new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code) => code === 0 ? resolve() : reject(new Error(script + " dừng với mã " + code)));
  });
}

let node;
let provider;
try {
  node = await startAnvil(port, state);
  provider = openProvider();
  await run("scripts/deploy.js");
  await run("scripts/seed.js");
  const deployment = JSON.parse(await readFile(metadata, "utf8"));
  const [admin, voter, revoked] = await provider.listAccounts();
  const voting = new Contract(deployment.address, deployment.abi, admin);
  const count = await voting.getElectionCount();
  const id = count + 1n;
  const cancelled = count + 2n;
  const { timestamp } = await provider.getBlock("latest");
  const start = timestamp + 3600;
  await mined(voting.createElection("Kiểm thử lưu dữ liệu", "Ban đầu", start, start + 120));
  await mined(voting.updateElection(id, "Kiểm thử lưu dữ liệu", "Đã cập nhật", start, start + 180));
  await mined(voting.addCandidate(id, "Ứng viên 1", ""));
  await mined(voting.updateCandidate(id, 1, "Ứng viên 1 đã sửa", ""));
  await mined(voting.addCandidate(id, "Ứng viên 2", ""));
  await mined(voting.removeCandidate(id, 2));
  await mined(voting.authorizeVoter(id, voter.address));
  await mined(voting.authorizeVoter(id, revoked.address));
  await mined(voting.revokeVoter(id, revoked.address));
  await mined(voting.createElection("Cuộc bầu đã hủy", "", start, start + 300));
  await mined(voting.cancelElection(cancelled));
  await rpc(port, "evm_setNextBlockTimestamp", [start]);
  await rpc(port, "evm_mine");
  const vote = await mined(voting.connect(voter).vote(id, 1));
  const oldBlock = await provider.getBlock(vote.blockNumber);
  const oldNonce = await provider.getTransactionCount(voter.address);
  const adminNonce = await provider.getTransactionCount(admin.address);
  const oldLogs = await provider.getLogs({ address: deployment.address, fromBlock: deployment.blockNumber });
  assert.deepEqual(new Set(oldLogs.map((log) => voting.interface.parseLog(log).name)), new Set([
    "ElectionCreated", "ElectionUpdated", "ElectionCancelled", "CandidateAdded", "CandidateUpdated",
    "CandidateRemoved", "VoterAuthorized", "VoterRevoked", "VoteCast",
  ]));
  await node.save();
  provider.destroy();
  await node.close();
  await assert.rejects(rpc(port, "eth_chainId"));

  node = await startAnvil(port, state);
  provider = openProvider();
  const restoredAdmin = await provider.getSigner(admin.address);
  const restored = voting.connect(restoredAdmin);
  assert.equal(keccak256(await provider.getCode(deployment.address)), deployment.bytecodeHash);
  assert.equal((await provider.getTransactionReceipt(deployment.transactionHash)).blockHash, deployment.blockHash);
  assert.equal(await restored.admin(), admin.address);
  assert.equal(await restored.getElectionCount(), count + 2n);
  assert.equal((await restored.getElection(id)).description, "Đã cập nhật");
  assert.equal(await restored.getElectionStatus(cancelled), 3n);
  assert.equal((await restored.getActiveCandidates(id))[0].name, "Ứng viên 1 đã sửa");
  assert.equal(await restored.isCandidateRemoved(id, 2), true);
  assert.equal(await restored.isAuthorized(id, voter.address), true);
  assert.equal(await restored.isAuthorized(id, revoked.address), false);
  assert.ok((await restored.getKnownVoters(id)).includes(revoked.address));
  assert.equal(await restored.hasVoted(id, voter.address), true);
  assert.equal(await restored.getTotalVotes(id), 1n);
  assert.deepEqual([...(await restored.getResults(1))], [2n, 2n, 0n]);
  assert.deepEqual([...(await restored.getWinners(1))], [1n, 2n]);
  const actualVote = await provider.getTransactionReceipt(vote.hash);
  assert.equal(actualVote?.status, 1);
  assert.equal(actualVote?.blockHash, oldBlock.hash);
  assert.equal((await provider.getTransaction(vote.hash))?.from, voter.address);
  assert.equal((await provider.getBlock(vote.blockNumber))?.timestamp, oldBlock.timestamp);
  assert.ok((await provider.getBlock("latest")).timestamp >= oldBlock.timestamp);
  assert.equal(await provider.getTransactionCount(voter.address), oldNonce);
  assert.equal(await provider.getTransactionCount(admin.address), adminNonce);

  const restoredLogs = await provider.getLogs({ address: deployment.address, fromBlock: deployment.blockNumber });
  assert.deepEqual(restoredLogs.map((log) => [log.transactionHash, log.index, log.topics, log.data]),
    oldLogs.map((log) => [log.transactionHash, log.index, log.topics, log.data]));
  await wait(2200);
  const latest = (await provider.getBlock("latest")).timestamp;
  assert.ok(latest > oldBlock.timestamp);
  const added = await mined(restored.createElection("Sau khởi động lại", "", latest + 3600, latest + 7200));
  assert.equal((await provider.getTransaction(added.hash)).nonce, adminNonce);
  assert.equal(await restored.getElectionCount(), count + 3n);
  console.log("ĐẠT: khôi phục deployment, cuộc bầu cử, ứng viên, cử tri, phiếu và " + restoredLogs.length +
    " log của 9 event. Hash, receipt, thời gian block, nonce và ghi giao dịch mới đều khớp.");
} finally {
  provider?.destroy();
  await node?.close();
}
console.log("Bản lưu kiểm thử: " + directory);

