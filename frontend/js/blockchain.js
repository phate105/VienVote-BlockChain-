import { Contract, FetchRequest, JsonRpcProvider, zeroPadValue } from "/vendor/ethers.min.js";
import { DEPLOYMENT_URL, LOCAL_NETWORK } from "./config.js";
import { electionDisplayName } from "./election-names.js";

const request = new FetchRequest(LOCAL_NETWORK.rpcUrl);
request.timeout = 3000;
export const rpc = new JsonRpcProvider(request, LOCAL_NETWORK.chainId, { cacheTimeout: -1 });

export async function readBlockchain() {
  let block;
  try {
    const chainId = await rpc.send("eth_chainId", []);
    if (Number(chainId) !== LOCAL_NETWORK.chainId) {
      throw new Error("Kết nối hiện tại dùng sai mạng bầu cử.");
    }
    block = await rpc.getBlock("latest");
  } catch (error) {
    if (error.message === "Kết nối hiện tại dùng sai mạng bầu cử.") throw error;
    throw new Error("Không thể kết nối với dịch vụ bầu cử. Vui lòng thử lại.");
  }

  const response = await fetch(DEPLOYMENT_URL, { cache: "no-store" });
  if (!response.ok) throw new Error("Dịch vụ bầu cử chưa sẵn sàng.");
  const deployment = await response.json();
  if (deployment.chainId !== LOCAL_NETWORK.chainId || deployment.rpcUrl !== LOCAL_NETWORK.rpcUrl) {
    throw new Error("Cấu hình dịch vụ không khớp với mạng bầu cử.");
  }
  const receipt = await rpc.getTransactionReceipt(deployment.transactionHash);
  if (!receipt || receipt.status !== 1 || receipt.blockHash !== deployment.blockHash ||
      receipt.contractAddress !== deployment.address) {
    throw new Error("Không thể xác minh dịch vụ bầu cử trên mạng hiện tại.");
  }
  const contract = new Contract(deployment.address, deployment.abi, rpc);
  return { contract, deployment, block, at: { blockTag: block.number } };
}

export async function listElections({ contract, at }) {
  const count = Number(await contract.getElectionCount(at));
  const elections = await Promise.all(Array.from({ length: count }, (_, index) => contract.getElection(count - index, at)));
  return elections.map((item) => ({ ...item.toObject(), name: electionDisplayName(item.name) }));
}

export const ADMIN_EVENTS = ["ElectionCreated", "ElectionUpdated", "ElectionCancelled", "CandidateAdded",
  "CandidateUpdated", "CandidateRemoved", "VoterAuthorized", "VoterRevoked"];

export function activeCandidates({ contract, at }, id) {
  return contract.interface.hasFunction("getActiveCandidates")
    ? contract.getActiveCandidates(id, at) : contract.getCandidates(id, at);
}

export async function readHistory({ contract, deployment, block }, account, eventNames) {
  const events = eventNames.filter((name) => contract.interface.hasEvent(name))
    .map((name) => contract.interface.getEvent(name).topicHash);
  const logs = [];
  for (let fromBlock = deployment.blockNumber; fromBlock <= block.number; fromBlock += 5000) {
    const batch = await rpc.getLogs({
      address: deployment.address,
      topics: account ? [events, null, zeroPadValue(account, 32)] : [events],
      fromBlock,
      toBlock: Math.min(fromBlock + 4999, block.number),
    });
    logs.push(...batch);
  }
  return logs.sort((a, b) => b.blockNumber - a.blockNumber || b.index - a.index)
    .map((log) => ({ log, event: contract.interface.parseLog(log) }));
}
