import { Contract, HDNodeWallet, parseEther } from "ethers";
import { setTimeout as wait } from "node:timers/promises";
import { localProvider, readDeployment, reportScriptError } from "./local-network.js";
import { electionDisplayName } from "../frontend/js/election-names.js";

const demoPhrase = "test test test test test test test test test test test junk";
const defaultAccountCount = 20;
const demoAccountCount = 32;
const day = 86_400;

const elections = [
  {
    name: "Bầu trưởng ban học tập",
    description: "Chọn người điều phối nhóm học tập và hỗ trợ ôn tập cuối kỳ.",
    candidates: ["Mai Anh", "Quang Huy", "Hoài An", "Đức Phúc"],
    voters: [1, 24], votes: [1, 1, 2, 3, 4, 1, 2, 2, 3, 1, 4, 1],
  },
  {
    name: "Bầu đại diện nhóm dự án",
    description: "Chọn người điều phối công việc và đại diện trao đổi tiến độ với các bên liên quan.",
    candidates: ["Nhật Minh", "Bảo Ngọc", "Tiến Thành", "Thu Phương"],
    voters: [12, 30], votes: [2, 3, 2, 1, 4, 2, 1, 3, 2, 4],
  },
  {
    name: "Bầu ban tổ chức ngày hội",
    description: "Chọn người phụ trách lịch hoạt động, truyền thông và hậu cần.",
    candidates: ["An Nhiên", "Minh Khang", "Ngọc Hân", "Thành Nam"],
    voters: [5, 22], votes: [3, 1, 4, 3, 1, 3, 2, 4],
  },
  {
    name: "Bầu đại diện câu lạc bộ",
    description: "Chọn người tổng hợp đề xuất của thành viên trong học kỳ.",
    candidates: ["Thanh Bình", "Gia Linh", "Nhật Vy", "Hoàng Phúc"],
    voters: [10, 29], votes: [4, 2, 3, 4, 1, 2, 4],
  },
  {
    name: "Bầu trưởng nhóm tình nguyện",
    description: "Chọn người điều phối lịch và phân công công việc cho tình nguyện viên.",
    candidates: ["Khánh An", "Vân Anh", "Tuấn Kiệt", "Hải Yến"],
    voters: [1, 27],
  },
  {
    name: "Bầu ban quản lý thư viện lớp",
    description: "Chọn đại diện theo dõi việc mượn sách và quản lý tài liệu chung.",
    candidates: ["Mỹ Duyên", "Đình Long", "Thiên Phúc", "Thu Trang"],
    voters: [14, 30],
  },
  {
    name: "Bầu đại diện nhóm thể thao",
    description: "Chọn người điều phối lịch tập và đăng ký các giải giao lưu.",
    candidates: ["Đức Anh", "Bảo Trân", "Anh Tú", "Gia Bảo"],
    voters: [1, 8], votes: [1, 2, 2, 3, 2, 1, 4, 2],
  },
  {
    name: "Bầu ban điều phối khu dân cư",
    description: "Chọn đại diện tiếp nhận ý kiến và điều phối các hoạt động chung.",
    candidates: ["Ngọc Diệp", "Quốc Khánh", "Diệu Linh", "Tuấn Anh"],
    voters: [7, 16], votes: [3, 1, 3, 2, 4, 3],
  },
  {
    name: "Bầu đại diện nhóm nhiếp ảnh",
    description: "Chọn người phụ trách lịch sinh hoạt và các buổi đi chụp.",
    candidates: ["Minh Quân", "Hải Yến", "Phương Linh", "Lâm Anh"],
    voters: [1, 10], votes: [4, 2, 1, 2, 3],
  },
  {
    name: "Bầu ban tổ chức hội sách",
    description: "Chọn đội phụ trách gian hàng, lịch giao lưu và trao đổi sách.",
    candidates: ["Lan Chi", "Hoàng Duy", "Hà My", "Phúc Nguyên"],
    voters: [1, 8],
  },
  {
    name: "Bầu đại diện nhóm chạy bộ",
    description: "Chọn người lên lịch chạy cuối tuần và theo dõi đăng ký.",
    candidates: ["Hữu Phước", "Thảo Nguyên", "Quốc Bảo", "Như Ý"],
    voters: [21, 30],
  },
  {
    name: "Bầu ban phụ trách sinh hoạt tháng",
    description: "Lịch sinh hoạt được thay đổi nên cuộc bầu cử này đã được hủy.",
    candidates: ["Hồng Anh", "Thanh Tùng", "Kim Ngân", "Đức Thành"],
    voters: [3, 8], cancelled: true,
  },
];

const candidateNotes = [
  "Ưu tiên lập kế hoạch và theo dõi tiến độ.",
  "Tập trung lắng nghe và tổng hợp phản hồi.",
  "Đề xuất phân công rõ ràng và công khai kết quả.",
  "Có kinh nghiệm điều phối hoạt động nhóm.",
];

function deriveWallet(index, provider) {
  return HDNodeWallet.fromPhrase(demoPhrase, "", `m/44'/60'/0'/0/${index}`).connect(provider ?? null);
}

async function prepareAccounts(provider) {
  const accounts = await provider.listAccounts();
  if (accounts.length < defaultAccountCount ||
      accounts.slice(0, defaultAccountCount).some((wallet, index) => wallet.address !== deriveWallet(index).address)) {
    throw new Error("Bộ dữ liệu mở rộng cần cấu hình tài khoản mặc định của Hardhat Local.");
  }

  const wallets = accounts.slice(0, defaultAccountCount);
  for (let index = defaultAccountCount; index < demoAccountCount; index++) {
    const wallet = deriveWallet(index, provider);
    if ((await provider.getBalance(wallet.address)) === 0n) {
      await provider.send("hardhat_setBalance", [wallet.address, `0x${parseEther("10").toString(16)}`]);
    }
    wallets.push(wallet);
  }
  return wallets;
}

async function prepareElection(voting, demo, existing, voters, provider) {
  const previous = existing.find((item) => electionDisplayName(item.name) === demo.name);
  let id = previous?.id;
  let startTime = previous ? Number(previous.startTime) : 0;
  if (!previous) {
    const { timestamp } = await provider.getBlock("latest");
    // Cho đủ thời gian ghi các giao dịch danh sách trên node tạo block theo chu kỳ.
    const setupSeconds = Math.max(40, 15 + (demo.candidates.length + voters.length) * 3);
    startTime = timestamp + (demo.votes ? setupSeconds : day);
    const receipt = await (await voting.createElection(demo.name, demo.description, startTime, startTime + 2 * day)).wait();
    const event = receipt.logs.map((log) => voting.interface.parseLog(log)).find((log) => log?.name === "ElectionCreated");
    id = event.args.electionId;
  }

  const current = await voting.getElection(id);
  const listed = await voting.getCandidates(id);
  if (current.status !== 0n && (listed.length < demo.candidates.length || current.voterCount < BigInt(voters.length))) {
    throw new Error(`Cuộc bầu cử #${id} đã bắt đầu khi dữ liệu demo chưa nạp đủ.`);
  }

  if (current.status === 0n) {
    for (const [index, name] of demo.candidates.entries()) {
      if (!listed.some((candidate) => candidate.name === name)) {
        await (await voting.addCandidate(id, name, candidateNotes[index])).wait();
      }
    }
    for (const voter of voters) {
      if (!(await voting.isAuthorized(id, voter.address))) {
        await (await voting.authorizeVoter(id, voter.address)).wait();
      }
    }
    if (demo.cancelled) await (await voting.cancelElection(id)).wait();
  }
  return { id, startTime, voters, votes: demo.votes };
}

async function voteInElection(voting, demo, provider) {
  const { id, startTime, voters, votes } = demo;
  const deadline = Date.now() + 100_000;
  while ((await provider.getBlock("latest")).timestamp < startTime) {
    if (Date.now() >= deadline) throw new Error(`Node chưa tạo block đến giờ bắt đầu cuộc bầu cử #${id}.`);
    await wait(1000);
  }
  if (await voting.getElectionStatus(id) !== 1n) return;

  // Dùng cả phần cuối danh sách để các ví được mở rộng cũng có giao dịch demo.
  const participants = voters.slice(-votes.length);
  await Promise.all(participants.map(async (voter, index) => {
    if (!(await voting.hasVoted(id, voter.address))) {
      await (await voting.connect(voter).vote(id, votes[index])).wait();
    }
  }));
}

async function main() {
  if (process.argv[2] === "--account") {
    const index = Number(process.argv[3]);
    if (!Number.isInteger(index) || index < 0 || index >= demoAccountCount) {
      throw new Error("Chọn số tài khoản thử nghiệm từ 0 đến 31.");
    }
    const wallet = deriveWallet(index);
    console.log(`Tài khoản thử nghiệm #${index}: ${wallet.address}`);
    console.log(`Private key (chỉ dùng trên Hardhat Local): ${wallet.privateKey}`);
    return;
  }

  const provider = await localProvider();
  try {
    const deployment = await readDeployment(provider);
    const admin = await provider.getSigner(deployment.admin);
    const wallets = await prepareAccounts(provider);
    const voting = new Contract(deployment.address, deployment.abi, admin);
    const count = Number(await voting.getElectionCount());
    const existing = await Promise.all(Array.from({ length: count }, (_, index) => voting.getElection(index + 1)));
    const prepared = [];
    for (const demo of elections) {
      const [first, last] = demo.voters;
      const election = await prepareElection(voting, demo, existing, wallets.slice(first, last + 1), provider);
      prepared.push(election);
      console.log(`Đã chuẩn bị #${election.id} ${demo.name}`);
    }

    if (prepared.some(({ votes }) => votes)) console.log("Đã chuẩn bị danh sách. Chờ block mở cuộc bầu cử để ghi phiếu thử.");
    for (const demo of prepared) {
      if (demo.votes) await voteInElection(voting, demo, provider);
      const info = await voting.getElection(demo.id);
      console.log(`#${demo.id} ${electionDisplayName(info.name)} | ${info.candidateCount} ứng viên | ${info.voterCount} cử tri | ${info.totalVotes} phiếu`);
    }
    console.log("Ví phát triển #20–#31 đã được cấp ETH thử nghiệm. Ví #31 chưa được cấp quyền bỏ phiếu.");
  } finally {
    provider.destroy();
  }
}

main().catch(reportScriptError);
