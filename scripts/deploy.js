import { readFile, rename, writeFile } from "node:fs/promises";
import { ContractFactory, keccak256 } from "ethers";
import { DEPLOYMENT_URL, LOCAL_NETWORK, localProvider, reportScriptError } from "./local-network.js";

async function main() {
  const provider = await localProvider();
  try {
    const artifactUrl = new URL("../artifacts/contracts/Voting.sol/Voting.json", import.meta.url);
    const { abi, bytecode } = JSON.parse(await readFile(artifactUrl, "utf8"));
    const admin = await provider.getSigner(0);
    const contract = await new ContractFactory(abi, bytecode, admin).deploy();
    const receipt = await contract.deploymentTransaction().wait();
    const deployment = {
      ...LOCAL_NETWORK,
      address: await contract.getAddress(),
      admin: await admin.getAddress(),
      transactionHash: receipt.hash,
      blockHash: receipt.blockHash,
      blockNumber: receipt.blockNumber,
      bytecodeHash: keccak256(await provider.getCode(await contract.getAddress())),
      abi,
    };
    const temporaryUrl = new URL(DEPLOYMENT_URL.href + ".tmp");
    await writeFile(temporaryUrl, JSON.stringify(deployment, null, 2) + "\n");
    await rename(temporaryUrl, DEPLOYMENT_URL);
    console.log(`Voting: ${deployment.address}`);
    console.log(`Admin: ${deployment.admin}`);
    console.log(`Block: ${receipt.blockNumber} | Tx: ${receipt.hash}`);
    console.log("Đã xuất địa chỉ, ABI và cấu hình mạng vào " + DEPLOYMENT_URL.pathname);
  } finally {
    provider.destroy();
  }
}

main().catch(reportScriptError);
