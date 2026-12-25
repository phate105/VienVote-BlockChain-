import { createRequire } from "node:module";
import { defineConfig } from "hardhat/config";

const require = createRequire(import.meta.url);

export default defineConfig({
  solidity: {
    version: "0.8.28",
    // Dùng đúng phiên bản solc từ package-lock, kể cả khi compile ngoại tuyến.
    path: require.resolve("solc/soljson.js"),
    preferWasm: true,
    settings: { evmVersion: "paris" },
  },
  networks: {
    hardhat: { type: "edr-simulated", chainType: "l1", chainId: 31337 },
    localNode: {
      type: "edr-simulated",
      chainType: "l1",
      chainId: 31337,
      mining: { auto: true, interval: 4000 },
    },
  },
});
