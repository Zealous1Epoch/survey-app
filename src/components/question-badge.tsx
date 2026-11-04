const badgeMap: Record<string, string> = {
  choice: "单选",
  multi: "多选",
  text: "填空",
  rating: "评分",
  limited_choice: "限量单选",
};

export default function QuestionBadge({ type }: { type: string }) {
  return <span className="badge">{badgeMap[type] ?? type}</span>;
}
