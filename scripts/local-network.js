import { readFile } from "node:fs/promises";
import { JsonRpcProvider } from "ethers";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { DEPLOYMENT_URL as frontendDeployment, LOCAL_NETWORK as defaultNetwork } from "../frontend/js/config.js";

const LOCAL_NETWORK = { ...defaultNetwork, rpcUrl: process.env.VOTING_RPC_URL ?? defaultNetwork.rpcUrl };
const DEPLOYMENT_URL = process.env.VOTING_DEPLOYMENT_FILE
  ? pathToFileURL(resolve(process.env.VOTING_DEPLOYMENT_FILE)) : frontendDeployment;

export { DEPLOYMENT_URL, LOCAL_NETWORK };

export async function localProvider() {
  const endpoint = new URL(LOCAL_NETWORK.rpcUrl);
  if (endpoint.protocol !== "http:" || endpoint.hostname !== "127.0.0.1" || endpoint.username || endpoint.password) {
    throw new Error("Chỉ dùng RPC loopback cho Voting System.");
  }
  const request = async (method) => fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: [] }),
    signal: AbortSignal.timeout(3000),
  }).then((response) => response.json()).then((body) => body.result).catch(() => null);
  const chainId = await request("eth_chainId");
  if (Number(chainId) !== LOCAL_NETWORK.chainId ||
      !(await request("hardhat_metadata") || await request("anvil_nodeInfo"))) {
    throw new Error("Chưa có Hardhat hoặc Anvil cục bộ đúng Chain ID 31337.");
  }
  return new JsonRpcProvider(LOCAL_NETWORK.rpcUrl, LOCAL_NETWORK.chainId, {
    cacheTimeout: -1,
    pollingInterval: 500,
  });
}

export async function readDeployment(provider) {
  const deployment = await readFile(DEPLOYMENT_URL, "utf8").then(JSON.parse).catch(() => null);
  const receipt = deployment && await provider.getTransactionReceipt(deployment.transactionHash);
  if (!receipt || receipt.status !== 1 || receipt.blockHash !== deployment.blockHash ||
      receipt.contractAddress !== deployment.address || await provider.getCode(deployment.address) === "0x") {
    throw new Error("Không tìm thấy bản triển khai trên node này. Chạy npm run deploy.");
  }
  return deployment;
}

export function reportScriptError(error) {
  console.error(error.shortMessage ?? error.message);
  process.exitCode = 1;
}
