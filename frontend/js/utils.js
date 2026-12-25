import { readBlockchain } from "./blockchain.js";
import { LOCAL_NETWORK, STATUS, STATUS_LABEL } from "./config.js";
import { icon } from "./icons.js";
import { connectWallet, disconnectWallet, onWalletChange, readWallet } from "./wallet.js";

export const byId = (id) => document.getElementById(id);
const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});
const numberFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });

export function date(timestamp) {
  const time = new Date(Number(timestamp) * 1000);
  return Number.isNaN(time.getTime()) ? "Ngoài phạm vi hiển thị" : dateFormat.format(time);
}
export const number = (value) => numberFormat.format(value);
export const short = (value) => value.slice(0, 10) + "…" + value.slice(-6);
export const percent = (part, total) => total === 0n ? 0 : Number((part * 10000n + total / 2n) / total) / 100;
export const pageUrl = (page, id) => `/pages/${page}.html${id ? `?id=${id}` : ""}`;

export function element(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  for (const child of children) node.append(child instanceof Node ? child : String(child ?? ""));
  return node;
}

export function notice(node, message = "", kind = "") {
  node.textContent = message;
  node.dataset.kind = kind;
  node.hidden = !message;
}

export function renderRows(body, rows, emptyMessage = "Chưa có dữ liệu.") {
  if (!rows.length) {
    const colspan = body.closest("table").tHead.rows[0].cells.length;
    body.replaceChildren(element("tr", {}, element("td", { class: "empty", colspan }, emptyMessage)));
    return;
  }
  body.replaceChildren(...rows.map((row) => element("tr", {}, ...row.map((cell) =>
    cell instanceof HTMLTableCellElement ? cell : element("td", {}, cell)))));
}

export const numericCell = (value) => element("td", { class: "num" }, number(value));
export const statusText = (status) => element("span", { class: "status", "data-state": status }, STATUS_LABEL[Number(status)]);
export const link = (text, href, attributes = {}) => element("a", { href, ...attributes }, text);
export const addressText = (address) => element("span", { class: "address" }, address);

export function electionRow(election) {
  const { id, name, startTime, endTime, status, candidateCount, totalVotes } = election;
  const action = Number(status) === STATUS.ended
    ? link("Chi tiết", pageUrl("voting", id))
    : link(Number(status) === STATUS.active ? "Bỏ phiếu" : "Chi tiết", pageUrl("voting", id));
  return [
    numericCell(id), name, date(startTime), date(endTime), statusText(status),
    numericCell(candidateCount), numericCell(totalVotes),
    Number(status) === STATUS.ended
      ? element("span", { class: "nowrap" }, action, link("Kết quả", pageUrl("results", id), { class: "table-action" }))
      : action,
  ];
}

export function selectElection(select, elections, preferred) {
  const selected = preferred === null ? elections[0] : elections.find((election) => String(election.id) === preferred);
  const options = elections.map(({ id, name }) =>
    element("option", { value: String(id) }, `#${id} · ${name}`));
  if (!selected) options.unshift(element("option", { value: "", disabled: "" },
    elections.length ? "Chọn cuộc bầu cử" : "Chưa có cuộc bầu cử"));
  if (select.options.length !== options.length || options.some((option, i) => !option.isEqualNode(select.options[i]))) {
    select.replaceChildren(...options);
  }
  const nextValue = selected ? String(selected.id) : "";
  if (select.value !== nextValue) select.value = nextValue;
  select.disabled = !elections.length;
  return selected;
}

export function replaceQuery(name, value) {
  const url = new URL(location.href);
  if (value) url.searchParams.set(name, value);
  else url.searchParams.delete(name);
  history.replaceState(null, "", url);
}

const errors = {
  "Only admin": "Thao tác này cần ví quản trị viên.",
  "Name required": "Vui lòng nhập tên.",
  "Start must be in future": "Chọn giờ bắt đầu trong tương lai.",
  "End must be after start": "Thời gian kết thúc phải sau thời gian bắt đầu.",
  "Election already started": "Đã đến giờ bắt đầu. Danh sách ứng cử viên và cử tri đã khóa.",
  "Invalid voter address": "Địa chỉ ví không hợp lệ.",
  "Voter already authorized": "Ví này đã được cấp quyền.",
  "Voter not authorized": "Ví này chưa được cấp quyền.",
  "Voter already voted": "Ví này đã bỏ phiếu trong cuộc bầu cử.",
  "Election is not active": "Cuộc bầu cử hiện không nhận phiếu.",
  "Election does not exist": "Không tìm thấy cuộc bầu cử.",
  "Candidate does not exist": "Không tìm thấy ứng cử viên.",
  "Results not available": "Kết quả sẽ có sau khi cuộc bầu cử kết thúc.",
};

function errorText(error, fallback) {
  const code = error.code;
  if (Number(code) === 4001 || code === "ACTION_REJECTED") return "Bạn đã từ chối yêu cầu trong MetaMask.";
  if (Number(code) === -32002) return "Có yêu cầu đang chờ. Hãy mở MetaMask để xử lý.";
  if (code === "INSUFFICIENT_FUNDS") return "Ví không đủ ETH thử nghiệm để trả phí gas.";
  if (code === "NETWORK_ERROR") return "Mạng đã thay đổi hoặc mất kết nối. Hãy kiểm tra mạng trong ví.";
  const messages = [error.reason, error.shortMessage, error.info?.error?.message, error.message].join(" ");
  const reason = Object.keys(errors).find((key) => messages.includes(key));
  if (reason) return errors[reason];
  return code ? fallback : error.message || fallback;
}

export async function transact(target, send) {
  notice(target, "Đang chờ xác nhận trong MetaMask…");
  try {
    const transaction = await send();
    notice(target, `Đã gửi ${transaction.hash}. Đang chờ xác nhận…`);
    let receipt;
    try {
      receipt = await transaction.wait(1);
    } catch (error) {
      if (error.code !== "TRANSACTION_REPLACED") throw error;
      if (error.cancelled) throw new Error("Giao dịch đã bị hủy hoặc thay bằng một giao dịch khác.");
      receipt = error.receipt;
    }
    if (receipt?.status !== 1) throw new Error("Giao dịch đã được ghi vào block nhưng thực thi thất bại.");
    notice(target, "Giao dịch đã xác nhận. Mã giao dịch: ", "success");
    target.append(link(receipt.hash, `${pageUrl("transactions")}?hash=${receipt.hash}`, { class: "hash" }));
    return receipt;
  } catch (error) {
    notice(target, errorText(error, "Không thể xác nhận giao dịch. Kiểm tra yêu cầu trong MetaMask và thử lại."), "error");
    return null;
  }
}

function mountHeader(onWalletAction) {
  const locationPath = location.pathname === "/index.html" ? "/" : location.pathname;
  const pages = [
    ["Tổng quan", "/"], ["Cuộc bầu cử", pageUrl("elections")],
    ["Bỏ phiếu", pageUrl("voting")], ["Kết quả", pageUrl("results")],
    ["Bầu cử của tôi", pageUrl("my-elections"), "Cuộc bầu cử của tôi"],
    ["Phiếu của tôi", pageUrl("my-votes"), "Lịch sử bỏ phiếu của tôi"],
    ["Quản trị", pageUrl("admin"), "Quản trị bầu cử"],
    ["Giao dịch", pageUrl("transactions"), "Lịch sử giao dịch"],
  ];
  const page = pages.find(([, href]) => href === locationPath);
  const pageName = page?.[2] ?? page?.[0] ?? "Tổng quan";
  const status = element("dd", { role: "status" }, "Đang kiểm tra ví…");
  const address = element("dd", {}, "Chưa kết nối");
  const role = element("dd", {}, "Khách");
  const accountSummary = element("summary", { title: "Tài khoản và mạng", "aria-label": "Tài khoản và mạng" }, icon("user"));
  const accountDetails = element("details", { class: "account-details" },
    accountSummary,
    element("div", { class: "account-panel" },
      element("strong", {}, "Tài khoản và mạng"),
      element("dl", {},
        element("dt", {}, "MetaMask"), status,
        element("dt", {}, "Địa chỉ ví"), address,
        element("dt", {}, "Vai trò"), role,
        element("dt", {}, "Mạng bầu cử"), element("dd", {}, `ID ${LOCAL_NETWORK.chainId}`))));
  accountDetails.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && accountDetails.open) {
      accountDetails.open = false;
      accountSummary.focus();
    }
  });
  const button = element("button", { type: "button", class: "wallet-connect" }, "Kết nối ví");
  const disconnect = element("button", { type: "button", hidden: "" }, "Ngắt kết nối");
  button.addEventListener("click", () => onWalletAction(false));
  disconnect.addEventListener("click", () => onWalletAction(true));
  const themeToggle = element("button", {
    class: "voting-theme-toggle", type: "button", title: "Đổi giao diện sáng/tối",
  },
  element("span", { class: "switch-to-light" }, icon("sun"),
    element("span", { class: "sr-only" }, "Chuyển sang giao diện sáng")),
  element("span", { class: "switch-to-dark" }, icon("moon"),
    element("span", { class: "sr-only" }, "Chuyển sang giao diện tối")));

  const primaryNav = element("nav", { id: "primary-nav", "aria-label": "Điều hướng chính" },
    ...pages.map(([name, href]) => element("a", {
      href, ...(href === locationPath ? { "aria-current": "page" } : {}),
    }, name)));
  const content = byId("main-content");
  content.tabIndex = -1;

  const crumbs = element("ol", { class: "breadcrumbs" });
  const historyUrl = new URL(location.href);
  const detailsPage = locationPath === pageUrl("transactions") && historyUrl.searchParams.has("hash");
  if (locationPath !== "/") crumbs.append(element("li", {}, link("Tổng quan", "/")));
  if (detailsPage) {
    historyUrl.searchParams.delete("hash");
    crumbs.append(element("li", {}, link(pageName, historyUrl.pathname + historyUrl.search)));
  }
  crumbs.append(element("li", { "aria-current": "page" }, detailsPage ? "Chi tiết giao dịch" : pageName));

  byId("site-header").append(
    element("a", { class: "skip-link", href: "#main-content" }, "Đến nội dung"),
    element("div", { class: "masthead" },
      element("a", { class: "wordmark", href: "/" }, "VienVote"),
      primaryNav,
      element("div", { id: "user-tools", "aria-label": "Tùy chọn trang và thông tin ví" },
        button, disconnect, accountDetails, themeToggle)),
  );
  if (locationPath !== "/") content.prepend(element("nav", { "aria-label": "Đường dẫn trang" }, crumbs));
  content.after(element("footer", { class: "site-footer" }, link("VienVote", "/")));
  return { status, address, role, button, disconnect };
}

export function mountPage(render) {
  const pageStatus = byId("page-status");
  const pageContent = byId("page-content");
  const walletNotice = element("p", { class: "notice", role: "status", hidden: "" });
  pageStatus.before(walletNotice);
  let revision = 0;
  let loading = false;
  let connecting = false;

  const header = mountHeader(async (disconnecting) => {
    if (connecting) return;
    connecting = true;
    header.button.disabled = true;
    header.disconnect.disabled = true;
    notice(walletNotice);
    try {
      if (disconnecting) await disconnectWallet();
      else await connectWallet();
    } catch (error) {
      const fallback = disconnecting
        ? "Không thể ngắt kết nối. Kiểm tra quyền của trang trong MetaMask."
        : "Không thể kết nối MetaMask. Kiểm tra mạng trong ví (ID 31337).";
      notice(walletNotice, errorText(error, fallback), "error");
    } finally {
      connecting = false;
      header.button.disabled = false;
      header.disconnect.disabled = false;
      await refresh();
    }
  });

  async function refresh() {
    const token = ++revision;
    const current = () => token === revision;
    loading = true;
    try {
      const wallet = await readWallet();
      if (!current()) return;
      header.status.textContent = wallet.label;
      header.address.textContent = wallet.account ?? "Chưa kết nối";
      if (!wallet.ready) header.role.textContent = "Khách";
      header.button.textContent = wallet.account && !wallet.correctChain ? "Đổi mạng" : "Kết nối ví";
      header.button.hidden = wallet.ready;
      header.disconnect.hidden = !wallet.account;

      const chain = await readBlockchain();
      if (!current()) return;
      const admin = await chain.contract.admin(chain.at);
      if (!current()) return;
      const isAdmin = wallet.ready && wallet.account === admin;
      header.role.textContent = wallet.ready ? (isAdmin ? "Quản trị viên" : "Cử tri") : "Khách";
      await render({ ...chain, admin, wallet, isAdmin }, current);
      if (!current()) return;
      notice(pageStatus);
      pageContent.hidden = false;
    } catch (error) {
      if (!current()) return;
      header.role.textContent = "Chưa xác định";
      notice(pageStatus, errorText(error, "Không thể tải dữ liệu. Vui lòng thử lại."), "error");
      pageContent.hidden = true;
    } finally {
      if (current()) loading = false;
    }
  }

  onWalletChange(refresh);
  void refresh();
  window.setInterval(() => {
    if (!loading && !document.hidden) void refresh();
  }, 5000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && !loading) void refresh();
  });
  return refresh;
}
