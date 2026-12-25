import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile, rename, writeFile } from "node:fs/promises";
import { createConnection } from "node:net";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";

export const project = fileURLToPath(new URL("../", import.meta.url));

export async function rpc(port, method, params = []) {
  const response = await fetch("http://127.0.0.1:" + port, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(5000),
  });
  const result = await response.json();
  if (!response.ok || result.error) throw new Error(method + ": " + (result.error?.message ?? response.status));
  return result.result;
}

export function portInUse(port) {
  return new Promise((resolve) => {
    const socket = createConnection({ host: "127.0.0.1", port });
    socket.once("connect", () => { socket.destroy(); resolve(true); });
    socket.once("error", () => resolve(false));
  });
}

export async function assertPortFree(port) {
  if (!(await portInUse(port))) return;
  const client = await rpc(port, "web3_clientVersion").catch(() => "dịch vụ đang chạy");
  throw new Error("Cổng " + port + " đã được sử dụng (" + client + "). Hãy giữ nguyên node đó hoặc dừng từ terminal đã mở nó.");
}

export async function atomicWrite(file, contents) {
  const temp = file + ".tmp";
  await writeFile(temp, contents, { flush: true });
  await rename(temp, file);
}

export async function startAnvil(port, stateFile) {
  await assertPortFree(port);
  const restoring = existsSync(stateFile);
  const bundled = fileURLToPath(new URL("../data/tools/anvil.exe", import.meta.url));
  const binary = process.env.ANVIL_BIN ?? (existsSync(bundled) ? bundled : "anvil");
  const child = spawn(binary, [
    "--host", "127.0.0.1", "--port", String(port), "--chain-id", "31337",
    "--accounts", "32",
    ...(restoring ? ["--no-mining"] : []),
    "--preserve-historical-states", "--quiet",
  ], { cwd: project, stdio: ["ignore", "ignore", "inherit"], detached: true, windowsHide: true });
  let launchError;
  const exited = new Promise((resolve) => {
    child.once("error", (error) => { launchError = error; resolve(); });
    child.once("exit", resolve);
  });
  async function close() {
    child.kill();
    await exited;
  }
  async function startClock() {
    await rpc(port, "evm_setIntervalMining", [1]);
  }
  let pending = Promise.resolve();
  function save() {
    const work = pending.catch(() => {}).then(async () => {
      const state = await rpc(port, "anvil_dumpState");
      if (typeof state !== "string" || !/^0x[0-9a-f]+$/i.test(state)) {
        throw new Error("Anvil trả về bản lưu không hợp lệ.");
      }
      await atomicWrite(stateFile, state + "\n");
    });
    pending = work;
    return work;
  }
  try {
    let ready = false;
    for (let attempt = 0; attempt < 60 && !launchError && child.exitCode === null; attempt++) {
      ready = await rpc(port, "anvil_nodeInfo").then(Boolean).catch(() => false);
      if (ready) break;
      await wait(100);
    }
    if (launchError) throw new Error("Không mở được Anvil. Cài theo README hoặc đặt ANVIL_BIN.", { cause: launchError });
    if (!ready) throw new Error("Anvil không mở được cổng " + port + ".");
    if (Number(await rpc(port, "eth_chainId")) !== 31337) throw new Error("Chain ID Anvil phải là 31337.");
    if (restoring) {
      const stored = (await readFile(stateFile, "utf8")).trim();
      if (!/^0x[0-9a-f]+$/i.test(stored) || await rpc(port, "anvil_loadState", [stored]) !== true) {
        throw new Error("Không thể khôi phục " + stateFile + ".");
      }
      const block = await rpc(port, "eth_getBlockByNumber", ["latest", false]);
      const millis = Number(block?.timestamp) * 1000;
      if (!Number.isSafeInteger(millis)) throw new Error("Snapshot thiếu timestamp hợp lệ.");
      // Snapshot có thể chứa giờ demo đi trước giờ máy. Căn lại trước khi mở mining.
      await rpc(port, "evm_setTime", [Math.max(Date.now(), millis)]);
      await startClock();
    }
    return { close, exited, save, startClock };
  } catch (error) {
    await close();
    throw error;
  }
}

