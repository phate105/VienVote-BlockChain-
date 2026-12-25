import assert from "node:assert/strict";
import { afterEach, beforeEach } from "node:test";
import { readFile } from "node:fs/promises";
import { BrowserProvider, ContractFactory } from "ethers";
import { network } from "hardhat";

const artifact = JSON.parse(await readFile(new URL(
  "../artifacts/contracts/Voting.sol/Voting.json", import.meta.url
), "utf8"));

export function votingFixture({ setupElection = true } = {}) {
  const state = {};
  beforeEach(async () => {
    state.connection = await network.create("hardhat");
    state.rpc = state.connection.provider;
    state.provider = new BrowserProvider(state.rpc, 31337, { cacheTimeout: -1 });
    [state.admin, state.voter, state.other, state.third] = await state.provider.listAccounts();
    const factory = new ContractFactory(artifact.abi, artifact.bytecode, state.admin);
    state.contract = await factory.deploy();
    await state.contract.waitForDeployment();
    const { timestamp } = await state.provider.getBlock("latest");
    state.start = timestamp + 120;
    state.end = timestamp + 240;
    if (setupElection) {
      await mined(state.contract.createElection("Lớp trưởng", "Bầu một người", state.start, state.end));
    }
  });
  afterEach(async () => {
    state.provider?.destroy();
    await state.connection?.close();
  });
  return state;
}

export async function mined(transaction) {
  return (await transaction).wait();
}

export async function mineAt(rpc, timestamp) {
  await rpc.request({ method: "evm_setNextBlockTimestamp", params: [timestamp] });
  await rpc.request({ method: "evm_mine" });
}

export function rejectsWith(promise, reason) {
  return assert.rejects(promise, (error) => {
    const messages = [error.reason, error.message, error.info?.error?.message].join(" ");
    assert.ok(messages.includes(reason), messages);
    return true;
  });
}

export function eventFrom(contract, receipt, name) {
  const event = receipt.logs.map((log) => contract.interface.parseLog(log))
    .find((log) => log?.name === name);
  assert.ok(event, `Thiếu event ${name}`);
  return event.args;
}
