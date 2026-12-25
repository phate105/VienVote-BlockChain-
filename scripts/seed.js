import { Contract } from "ethers";
import { localProvider, readDeployment, reportScriptError } from "./local-network.js";

const demos = [
  {
    name: "Bầu cử lớp trưởng",
    description: "Chọn lớp trưởng đại diện lớp trong học kỳ này.",
    candidates: [
      ["Nguyễn Minh Anh", "Điều phối công việc chung của lớp."],
      ["Trần Gia Huy", "Phụ trách trao đổi với giảng viên."],
      ["Lê Khánh Linh", "Tổ chức các nhóm hỗ trợ học tập."],
    ],
  },
  {
    name: "Bầu cử bí thư",
    description: "Bầu bí thư chi đoàn phụ trách hoạt động đoàn và tình nguyện.",
    candidates: [
      ["Phạm Thu Hà", "Lập kế hoạch hoạt động chi đoàn."],
      ["Võ Đức Minh", "Điều phối các chương trình tình nguyện."],
      ["Đặng Tú Uyên", "Phụ trách thông báo và sinh hoạt định kỳ."],
    ],
  },
  {
    name: "Bầu cử ban cán sự",
    description: "Chọn đại diện ban cán sự phụ trách các hoạt động học tập.",
    candidates: [
      ["Bùi Nhật Nam", "Tổng hợp lịch học và lịch kiểm tra."],
      ["Hoàng Ngọc Mai", "Thu thập phản hồi từ các thành viên."],
      ["Đỗ Quang Vinh", "Phối hợp tổ chức các buổi học nhóm."],
    ],
  },
];

async function mineAt(provider, timestamp) {
  const latest = await provider.getBlock("latest");
  if (latest.timestamp < timestamp) {
    await provider.send("evm_setNextBlockTimestamp", [timestamp]);
    await provider.send("evm_mine", []);
  }
}

async function main() {
  const provider = await localProvider();
  try {
    const deployment = await readDeployment(provider);
    const accounts = await provider.listAccounts();
    const [admin, ...voters] = accounts.slice(0, 6);
    const voting = new Contract(deployment.address, deployment.abi, admin);
    if ((await voting.getElectionCount()) !== 0n) {
      throw new Error("Seed cần contract trống. Chạy npm run deploy để tạo bản Voting mới nếu muốn nạp lại demo.");
    }

    const { timestamp } = await provider.getBlock("latest");
    const day = 86_400;
    const times = [
      [timestamp + 120, timestamp + 180],
      [timestamp + 240, timestamp + day],
      [timestamp + day, timestamp + 2 * day],
    ];

    for (const [index, demo] of demos.entries()) {
      const id = index + 1;
      await (await voting.createElection(demo.name, demo.description, ...times[index])).wait();
      for (const candidate of demo.candidates) {
        await (await voting.addCandidate(id, ...candidate)).wait();
      }
      for (const voter of voters) {
        await (await voting.authorizeVoter(id, voter.address)).wait();
      }
    }

    // Nhảy thời gian chỉ trên Hardhat Local. Phiếu demo vẫn là giao dịch thật.
    await mineAt(provider, times[0][0]);
    for (const [index, candidateId] of [1, 2, 1, 2].entries()) {
      await (await voting.connect(voters[index]).vote(1, candidateId)).wait();
    }
    await mineAt(provider, times[1][0]);

    for (const [index, demo] of demos.entries()) {
      const status = await voting.getElectionStatus(index + 1);
      console.log(`#${index + 1} ${demo.name} | ${["Upcoming", "Active", "Ended"][Number(status)]}`);
    }
    console.log(`Admin (#0): ${admin.address}`);
    console.log("Ví #1–#5 được cấp quyền cho cả 3 cuộc bầu cử.");
    console.log(`Ví chưa được cấp quyền (#6): ${accounts[6].address}`);
  } finally {
    provider.destroy();
  }
}

main().catch(reportScriptError);
