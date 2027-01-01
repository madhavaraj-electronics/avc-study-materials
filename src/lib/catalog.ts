export const initial = [
  ["ECE", "Electronics & Communication Engineering"],
  ["CSE", "Computer Science & Engineering"],
  ["EEE", "Electrical & Electronics Engineering"],
  ["MECH", "Mechanical Engineering"],
  ["CIVIL", "Civil Engineering"],
  ["AI & DS", "Artificial Intelligence & Data Science"],
].map(([code, name], i) => ({ code, name, id: String(i + 1) }));

export type Department = (typeof initial)[number];
export const semesters = Array.from({ length: 8 }, (_, i) => i + 1);
