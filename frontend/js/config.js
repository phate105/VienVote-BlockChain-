export const LOCAL_NETWORK = {
  name: "Hardhat Local",
  chainId: 31337,
  rpcUrl: "http://127.0.0.1:8545",
};

export const DEPLOYMENT_URL = new URL("../deployment.json", import.meta.url);

export const STATUS = { upcoming: 0, active: 1, ended: 2, cancelled: 3 };
export const STATUS_LABEL = ["Sắp diễn ra", "Đang diễn ra", "Đã kết thúc", "Đã hủy"];
