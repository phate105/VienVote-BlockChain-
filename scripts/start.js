import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { copyFile, mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { Contract, Interface, JsonRpcProvider, keccak256 } from "ethers";
import { assertPortFree, atomicWrite, portInUse, project, startAnvil } from "./anvil.js";

const rpcPort = 8545;
const webPort = 8080;
const rpcUrl = "http://127.0.0.1:" + rpcPort;
const webUrl = "http://127.0.0.1:" + webPort;
const data = join(project, "data");
const stateFile = join(data, "anvil-state.hex");
const deploymentFile = join(data, "anvil-deployment.json");
const initialFile = deploymentFile + ".initial";
const publicFile = join(project, "frontend", "deployment.json");
const artifactFile = join(project, "artifacts", "contracts", "Voting.sol", "Voting.json");
const env = {
  ...process.env,
  VOTING_RPC_URL: rpcUrl,
  VOTING_DEPLOYMENT_FILE: deploymentFile,
  VOTING_WEB_PORT: String(webPort),
};
let anvil;
let frontend;
let timer;
let ready = false;
let stopping;
let task = Promise.resolve();

function childScript(script, args = [], detached = false) {
  return spawn(process.execPath, [script, ...args], {
    cwd: project, env, stdio: "inherit", detached, windowsHide: true,
  });
}

function run(script, args) {
  const child = childScript(script, args);
  return new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code) => code === 0 ? resolve() : reject(new Error(script + " dừng với mã " + code)));
  });
}

async function verifyDeployment(file) {
  const [deployment, artifact] = await Promise.all(
    [file, artifactFile].map((path) => readFile(path, "utf8").then(JSON.parse)),
  );
  const provider = new JsonRpcProvider(rpcUrl, 31337);
  try {
    const [receipt, code] = await Promise.all([
      provider.getTransactionReceipt(deployment.transactionHash), provider.getCode(deployment.address),
    ]);
    if (!receipt || receipt.status !== 1 || receipt.blockHash !== deployment.blockHash ||
        receipt.contractAddress !== deployment.address || keccak256(code) !== deployment.bytecodeHash ||
        new Interface(artifact.abi).formatJson() !== new Interface(deployment.abi).formatJson() ||
        await new Contract(deployment.address, deployment.abi, provider).admin() !== deployment.admin) {
      throw new Error("Deployment hoặc ABI không khớp với blockchain. Cần giữ lại các tệp trong data để kiểm tra.");
    }
    return deployment;
  } finally {
    provider.destroy();
  }
}

async function shutdown() {
  if (stopping) return stopping;
  stopping = (async () => {
    clearInterval(timer);
    await task.catch(() => {});
    frontend?.kill();
    try {
      if (ready) {
        await saveVerifiedState();
        console.log("Đã lưu trạng thái Anvil.");
      }
    } finally {
      await anvil?.close();
    }
  })().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
  return stopping;
}

async function saveVerifiedState() {
  await verifyDeployment(deploymentFile);
  await anvil.save();
}

async function main() {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== "--init-new")) throw new Error("Chỉ hỗ trợ tham số --init-new.");
  await assertPortFree(rpcPort);
  const existingWeb = await portInUse(webPort);
  if (existingWeb) {
    const result = await fetch(webUrl, { signal: AbortSignal.timeout(3000) }).then((r) => r.text()).catch(() => "");
    if (!/<meta name="application-name" content="VienVote">|<title>[^<]*VienVote/i.test(result)) {
      throw new Error("Cổng " + webPort + " đang được dịch vụ khác sử dụng.");
    }
  }
  const restoring = existsSync(stateFile);
  const savedDeployment = existsSync(deploymentFile);
  if ((savedDeployment && !restoring) || (restoring && !savedDeployment && !existsSync(initialFile))) {
    throw new Error("Thiếu tệp trạng thái hoặc deployment Anvil. Khôi phục cả cặp từ cùng một bản sao.");
  }
  if (!restoring && existsSync(publicFile)) {
    if (!args.includes("--init-new")) {
      throw new Error("Có deployment cũ. Chạy npm.cmd start -- --init-new nếu muốn tạo blockchain demo mới.");
    }
    const backup = join(data, "legacy", "deployment-before-anvil-" + Date.now() + ".json");
    await mkdir(join(data, "legacy"), { recursive: true });
    await copyFile(publicFile, backup);
    console.log("Đã sao lưu deployment cũ vào " + backup);
  }
  await mkdir(data, { recursive: true });
  await run("node_modules/hardhat/dist/src/cli.js", ["compile"]);
  if (stopping) return;
  anvil = await startAnvil(rpcPort, stateFile);
  if (!restoring) {
    // Giữ deployment tạm riêng để có thể thử lại nếu nạp demo bị ngắt trước lần lưu đầu.
    env.VOTING_DEPLOYMENT_FILE = initialFile;
    await run("scripts/deploy.js");
    await run("scripts/seed.js");
    await anvil.startClock();
  }
  const deployment = await verifyDeployment(savedDeployment ? deploymentFile : initialFile);
  if (!savedDeployment) {
    await anvil.save();
    await atomicWrite(deploymentFile, JSON.stringify(deployment, null, 2) + "\n");
  }
  ready = true;
  await atomicWrite(publicFile, JSON.stringify(deployment, null, 2) + "\n");
  if (stopping) return;
  if (!existingWeb) {
    frontend = childScript("scripts/frontend.js", [], true);
    frontend.once("error", fail);
    frontend.once("exit", (code) => { if (!stopping) fail(new Error("Frontend dừng với mã " + code)); });
  }
  anvil.exited.then(() => {
    if (stopping) return;
    ready = false;
    fail(new Error("Anvil đã dừng ngoài dự kiến. Bản lưu gần nhất vẫn còn."));
  });
  timer = setInterval(() => saveVerifiedState()
    .catch((error) => console.error("Chưa lưu được Anvil: " + error.message)), 15_000);
  console.log("VienVote " + webUrl + " | RPC " + rpcUrl + " | Ctrl+C để lưu và dừng.");
}

function fail(error) {
  console.error(error.message);
  process.exitCode = 1;
  void shutdown();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
task = main();
task.catch(fail);

