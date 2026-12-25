import { listElections, readHistory, rpc } from "./blockchain.js";
import { STATUS } from "./config.js";
import { tablePagination } from "./pagination.js";
import { onWalletChange } from "./wallet.js";
import { byId, date, element, link, mountPage, notice, numericCell, pageUrl, renderRows, short, statusText } from "./utils.js";

const history = byId("main-content").hasAttribute("data-personal-history");
const area = byId("personal-data");
const filter = byId("personal-filter");
const note = byId("personal-note");
let entries = [];
const pagination = tablePagination("personal-rows", history ? "Phân trang phiếu của tôi" : "Phân trang bầu cử của tôi", render);

function render() {
  const selection = filter?.value;
  const rows = entries.filter(({ election, voted }) =>
    !selection || String(election.status) === selection || (selection === "voted" && voted) ||
    (selection === "unvoted" && !voted));
  byId("personal-count").textContent = rows.length + " kết quả";
  renderRows(byId("personal-rows"), pagination.slice(rows).map(({ election, authorized, voted, receipt, timestamp }) => {
    const { id, name, startTime, endTime, status, candidateCount } = election;
    const action = Number(status) === STATUS.ended ? link("Kết quả", pageUrl("results", id)) : null;
    if (history) {
      return [numericCell(id), name, date(timestamp), link(short(receipt.hash), `${pageUrl("transactions")}?hash=${receipt.hash}`, {
        class: "hash", title: receipt.hash,
      }), numericCell(receipt.blockNumber), "Thành công", statusText(status), action ?? "—"];
    }
    const eligible = authorized && !voted && candidateCount > 0n && Number(status) === STATUS.active;
    return [numericCell(id), name, date(startTime), date(endTime), statusText(status),
      authorized ? "Được cấp quyền" : "Không có quyền", voted ? "Đã bỏ phiếu" : "Chưa bỏ phiếu",
      element("span", {}, link(eligible ? "Bỏ phiếu" : "Chi tiết", pageUrl("voting", id)), action ? " · " : "", action)];
  }), "Không có dữ liệu phù hợp cho ví này.");
}

filter?.addEventListener("change", () => {
  pagination.reset();
  render();
});
onWalletChange(() => {
  entries = [];
  area.hidden = true;
  pagination.reset();
});
mountPage(async (state, current) => {
  if (!state.wallet.ready) {
    entries = [];
    area.hidden = true;
    notice(note, "Kết nối ví MetaMask đúng mạng để xem dữ liệu của bạn.");
    return;
  }

  const account = state.wallet.account;
  const { contract, at } = state;
  const elections = await listElections(state);
  let next;
  if (history) {
    const byElection = new Map(elections.map((election) => [election.id, election]));
    const logs = await readHistory(state, account, ["VoteCast"]);
    const records = await Promise.all(logs.map(async ({ log, event }) => {
      const [receipt, block] = await Promise.all([
        rpc.getTransactionReceipt(log.transactionHash), rpc.getBlock(log.blockHash),
      ]);
      const election = byElection.get(event.args.electionId);
      return receipt?.status === 1 && election && block ? { election, receipt, timestamp: block.timestamp } : null;
    }));
    next = records.filter(Boolean);
  } else {
    const rights = await Promise.all(elections.map(async (election) => {
      const [authorized, voted] = await Promise.all([
        contract.isAuthorized(election.id, account, at), contract.hasVoted(election.id, account, at),
      ]);
      return { election, authorized, voted };
    }));
    next = rights.filter(({ authorized, voted }) => authorized || voted);
  }
  if (!current()) return;
  entries = next;
  notice(note);
  area.hidden = false;
  render();
});
