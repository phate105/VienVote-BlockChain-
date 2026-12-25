export function electionDisplayName(name) {
  if (name === "[Demo] Bầu đại diện nhóm đồ án") return "Bầu đại diện nhóm dự án";
  return name.replace(/^\[Demo\]\s+/, "");
}
