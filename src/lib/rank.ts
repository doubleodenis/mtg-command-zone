/** 1 → "1st", 2 → "2nd", 11 → "11th" */
export function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

/** Text color for a leaderboard place: 1st gold, 2nd silver, 3rd bronze */
export function rankClass(rank: number): string {
  if (rank === 1) return "text-gold";
  if (rank === 2) return "text-[#b8c0cc]";
  if (rank === 3) return "text-[#cd7f32]";
  return "text-text-3";
}

/** Filled badge for a place, as on the pre-redesign home card: 1st gold, 2nd silver, 3rd bronze */
export function rankBadgeClass(rank: number): string {
  if (rank === 1) return "bg-gold/75 text-white";
  if (rank === 2) return "bg-text-2/75 text-white";
  if (rank === 3) return "bg-[#cd7f32]/75 text-white";
  return "bg-bg-overlay text-text-2";
}
