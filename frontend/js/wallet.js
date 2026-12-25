import { BrowserProvider, getAddress } from "/vendor/ethers.min.js";
import { LOCAL_NETWORK } from "./config.js";

function injectedWallet() {
  const provider = window.ethereum;
  return provider?.providers?.find((item) => item.isMetaMask) ?? (provider?.isMetaMask ? provider : null);
}

export async function readWallet() {
  const provider = injectedWallet();
  if (!provider) return { account: null, ready: false, label: "Chưa cài MetaMask" };

  try {
    const [accounts, chainId] = await Promise.all([
      provider.request({ method: "eth_accounts" }),
      provider.request({ method: "eth_chainId" }),
    ]);
    const account = accounts[0] ? getAddress(accounts[0]) : null;
    const correctChain = Number(chainId) === LOCAL_NETWORK.chainId;
    const ready = Boolean(account && correctChain);
    const label = account ? (correctChain ? "Đã kết nối" : `Sai mạng (Chain ID ${Number(chainId)})`) : "Chưa kết nối";
    return { provider, account, ready, label, correctChain };
  } catch {
    return { provider, account: null, ready: false, label: "MetaMask chưa sẵn sàng" };
  }
}

export async function connectWallet() {
  const provider = injectedWallet();
  if (!provider) throw new Error("Cài tiện ích MetaMask cho trình duyệt rồi tải lại trang.");

  await provider.request({ method: "eth_requestAccounts" });
  const chainId = "0x" + LOCAL_NETWORK.chainId.toString(16);
  if (await provider.request({ method: "eth_chainId" }) === chainId) return;

  try {
    await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId }] });
  } catch (error) {
    const code = Number(error.data?.originalError?.code ?? error.code);
    if (code !== 4902) throw error;
    await provider.request({
      method: "wallet_addEthereumChain",
      params: [{
        chainId,
        chainName: LOCAL_NETWORK.name,
        rpcUrls: [LOCAL_NETWORK.rpcUrl],
        nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
      }],
    });
    if (await provider.request({ method: "eth_chainId" }) !== chainId) {
      await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId }] });
    }
  }
}

export async function disconnectWallet() {
  const provider = injectedWallet();
  if (!provider) return;
  try {
    await provider.request({ method: "wallet_revokePermissions", params: [{ eth_accounts: {} }] });
  } catch (error) {
    const code = Number(error.code);
    if (code === 4200 || code === -32601) {
      throw new Error("Hãy mở danh sách trang đã kết nối trong MetaMask và ngắt kết nối trang này.");
    }
    throw error;
  }
}

export function onWalletChange(callback) {
  function subscribe() {
    const provider = injectedWallet();
    for (const event of ["accountsChanged", "chainChanged", "connect", "disconnect"]) {
      provider?.on(event, callback);
    }
  }
  if (injectedWallet()) {
    subscribe();
  } else {
    window.addEventListener("ethereum#initialized", () => {
      subscribe();
      callback();
    }, { once: true });
  }
}

export async function writableContract(contract, expectedAccount) {
  const wallet = await readWallet();
  if (!wallet.ready) throw new Error("Kết nối MetaMask với mạng bầu cử (ID 31337) để gửi giao dịch.");
  if (wallet.account !== expectedAccount) throw new Error("Tài khoản đã thay đổi. Kiểm tra ví rồi thực hiện lại.");
  const provider = new BrowserProvider(wallet.provider, LOCAL_NETWORK.chainId);
  return contract.connect(await provider.getSigner(expectedAccount));
}
