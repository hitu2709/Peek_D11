/**
 * Cricsheet names players "RK Singh", fans say "Rinku". This maps the names fans actually type
 * (first names, nicknames, Hinglish slang) to the exact squad names used by the engine.
 */
const ALIASES: Record<string, string[]> = {
  "MS Dhoni": ["dhoni", "mahi", "thala", "msd", "captain cool"],
  "V Kohli": ["virat", "kohli", "king kohli", "chiku"],
  "RG Sharma": ["rohit", "hitman"],
  "RK Singh": ["rinku"],
  "RA Jadeja": ["jadeja", "jaddu", "sir jadeja"],
  "HH Pandya": ["hardik", "pandya"],
  "RD Gaikwad": ["ruturaj", "gaikwad", "rutu"],
  "DP Conway": ["devon", "conway"],
  "S Dube": ["shivam", "dube"],
  "AM Rahane": ["ajinkya", "rahane", "jinks"],
  "AT Rayudu": ["ambati", "rayudu"],
  "MM Ali": ["moeen"],
  "DL Chahar": ["deepak chahar", "chahar"],
  "M Pathirana": ["pathirana", "matheesha", "baby malinga"],
  "TU Deshpande": ["tushar", "deshpande"],
  "M Theekshana": ["theekshana", "maheesh"],
  "WP Saha": ["saha", "wriddhiman"],
  "Shubman Gill": ["shubman", "gill"],
  "B Sai Sudharsan": ["sai sudharsan", "sudharsan"],
  "Rashid Khan": ["rashid"],
  "V Shankar": ["vijay shankar", "shankar"],
  "DA Miller": ["miller", "killer miller"],
  "R Tewatia": ["tewatia"],
  "MM Sharma": ["mohit"],
  "Noor Ahmad": ["noor"],
  "Mohammed Shami": ["shami"],
  "J Little": ["josh little"],
  "KL Rahul": ["kl rahul", "kl"],
  "SA Yadav": ["surya", "suryakumar", "sky"],
  "AR Patel": ["axar", "bapu"],
  "KD Karthik": ["dk", "karthik", "dinesh karthik"],
  "R Ashwin": ["ashwin", "ash anna"],
  "B Kumar": ["bhuvi", "bhuvneshwar"],
  "Arshdeep Singh": ["arshdeep"],
  "Mohammad Rizwan": ["rizwan"],
  "Babar Azam": ["babar"],
  "Shan Masood": ["shan masood", "masood"],
  "Iftikhar Ahmed": ["iftikhar"],
  "Shadab Khan": ["shadab"],
  "Haider Ali": ["haider"],
  "Mohammad Nawaz": ["nawaz"],
  "Asif Ali": ["asif"],
  "Shaheen Shah Afridi": ["shaheen", "afridi"],
  "Haris Rauf": ["haris", "rauf"],
  "Naseem Shah": ["naseem"],
  "A Manohar": ["abhinav manohar", "manohar"],
  "AS Joseph": ["alzarri", "joseph"],
  "Yash Dayal": ["yash dayal", "dayal"],
  "Suyash Sharma": ["suyash"],
  "Rahmanullah Gurbaz": ["gurbaz"],
  "N Jagadeesan": ["jagadeesan"],
  "VR Iyer": ["venkatesh", "iyer"],
  "N Rana": ["nitish", "rana"],
  "AD Russell": ["russell", "dre russ", "andre russell"],
  "SP Narine": ["narine"],
  "SN Thakur": ["shardul", "thakur", "lord shardul"],
  "UT Yadav": ["umesh"],
  "LH Ferguson": ["lockie", "ferguson"],
  "CV Varun": ["varun", "chakravarthy"],
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();

/** Squad players the fan's text refers to, as {word they typed: exact squad name}. */
export function playerHints(text: string, squads: Record<string, string[]>): Record<string, string> {
  const t = ` ${norm(text)} `;
  const out: Record<string, string> = {};
  for (const name of Object.values(squads).flat()) {
    const surname = norm(name).split(" ").pop()!;
    const words = [...(ALIASES[name] ?? []), ...(surname.length > 2 ? [surname] : [])];
    const hit = words.find((w) => t.includes(` ${w} `));
    if (hit && !(hit in out)) out[hit] = name;
  }
  return out;
}
