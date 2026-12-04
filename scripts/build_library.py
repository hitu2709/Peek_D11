"""
Peek match library (pure standard library):
    python -I scripts/build_library.py data-raw

Exports every finished men's T20 (IPL + T20 internationals) from Cricsheet into
public/library/m/<id>.json in a compact format (decoded by src/lib/library.ts), plus a
searchable, spoiler-free index at public/library/index.json.
"""
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
from build_data import DEMOS, EXTRA_CODES, is_legal, load  # noqa: E402

RAW = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "data-raw")
OUT = ROOT / "public" / "library"

# Keep in sync with TEAM_SHORT / short() in src/lib/rules.ts
SHORT = {
    "Chennai Super Kings": "CSK", "Gujarat Titans": "GT", "Kolkata Knight Riders": "KKR", "Mumbai Indians": "MI",
    "Royal Challengers Bangalore": "RCB", "Royal Challengers Bengaluru": "RCB", "Sunrisers Hyderabad": "SRH",
    "Delhi Capitals": "DC", "Delhi Daredevils": "DD", "Rajasthan Royals": "RR", "Punjab Kings": "PBKS",
    "Kings XI Punjab": "KXIP", "Lucknow Super Giants": "LSG", "Deccan Chargers": "DCH", "Gujarat Lions": "GL",
    "Rising Pune Supergiant": "RPS", "Rising Pune Supergiants": "RPS", "Pune Warriors": "PWI", "Kochi Tuskers Kerala": "KTK",
    "India": "IND", "Pakistan": "PAK", "Netherlands": "NED", "Bangladesh": "BAN", "United Arab Emirates": "UAE",
    "United States of America": "USA", "Papua New Guinea": "PNG", "Hong Kong": "HK",
}


def short(team):
    if team in SHORT:
        return SHORT[team]
    words = team.split()
    return "".join(w[0] for w in words).upper() if len(words) > 1 else team[:3].upper()


def overs_to_balls(o):
    o = float(o)
    whole = int(o)
    return whole * 6 + round((o - whole) * 10)


def title_of(info, year):
    ev = info.get("event", {})
    name = ev.get("name") or f"{info['teams'][0]} vs {info['teams'][1]}"
    renames = {"Indian Premier League": f"IPL {year}", "ICC Men's T20 World Cup": f"T20 World Cup {year}",
               "ICC World Twenty20": f"T20 World Cup {year}", "World T20": f"T20 World Cup {year}"}
    name = renames.get(name, name)
    if ev.get("stage"):
        return f"{name} · {ev['stage']}"
    if ev.get("match_number"):
        return f"{name} · Match {ev['match_number']}"
    return name


def result_of(info):
    o = info["outcome"]
    if "eliminator" in o:
        return f"Match tied ({o['eliminator']} won the Super Over)", o["eliminator"]
    if o.get("result") == "tie":
        return "Match tied", ""
    by = o.get("by", {})
    if "runs" in by:
        margin = f"{by['runs']} run{'s' if by['runs'] != 1 else ''}"
    else:
        margin = f"{by.get('wickets')} wicket{'s' if by.get('wickets') != 1 else ''}"
    return f"{o['winner']} won by {margin}{' (DLS)' if o.get('method') == 'D/L' else ''}", o["winner"]


def export(path, source, slug_for):
    m = load(path)
    info = m["info"]
    o = info.get("outcome", {})
    if info.get("gender") != "male" or info.get("match_type") != "T20" or len(m.get("innings", [])) < 2:
        return None
    if not ("winner" in o or o.get("result") == "tie") or o.get("method") == "Awarded":
        return None
    inns = m["innings"][:2]
    if any(i.get("super_over") for i in inns) or not inns[0].get("overs") or not inns[1].get("overs"):
        return None

    first_runs = sum(d["runs"]["total"] for ov in inns[0]["overs"] for d in ov["deliveries"])
    first_legal = sum(1 for ov in inns[0]["overs"] for d in ov["deliveries"] if is_legal(d))
    tgt = inns[1].get("target") or {"runs": first_runs + 1, "overs": 20}
    chase_max = overs_to_balls(tgt.get("overs", 20))
    first_max = 120 if first_legal > chase_max or chase_max >= 120 else chase_max
    chase_legal = sum(1 for ov in inns[1]["overs"] for d in ov["deliveries"] if is_legal(d))
    # scorer quirks (7-ball overs) must never leave "balls left" negative
    first_max = max(first_max, first_legal)
    chase_max = max(chase_max, chase_legal)
    innings = [
        {"team": inns[0]["team"], "maxBalls": first_max, "target": None},
        {"team": inns[1]["team"], "maxBalls": chase_max, "target": tgt["runs"]},
    ]

    players, pidx = [], {}

    def p(name):
        if name not in pidx:
            pidx[name] = len(players)
            players.append(name)
        return pidx[name]

    balls, notes = [], {}
    flags = []
    need_last_over = None
    went_last_ball = False
    for idx, inn in enumerate(inns):
        runs = wkts = legal = 0
        for over in inn["overs"]:
            for d in over["deliveries"]:
                if idx == 1:
                    if legal == chase_max - 6 and need_last_over is None and wkts < 10:
                        need_last_over = tgt["runs"] - runs
                    if legal == chase_max - 1 and wkts < 10 and 1 <= tgt["runs"] - runs <= 6:
                        went_last_ball = True
                ex = d.get("extras", {})
                ws = d.get("wickets", [])
                row = [idx, over["over"], p(d["batter"]), p(d["non_striker"]), p(d["bowler"]), d["runs"]["batter"], d["runs"]["total"]]
                x = {EXTRA_CODES.get(k, k): v for k, v in ex.items()}
                w = [p(ws[0]["player_out"]), ws[0]["kind"]] if ws else None
                if x or w:
                    row.append(x or 0)
                if w:
                    row.append(w)
                if idx == 1 and legal == 0 and runs == 0 and o.get("method") == "D/L" and str(len(balls)) not in notes:
                    notes[str(len(balls))] = f"Rain-affected match. DLS target: {tgt['runs']} off {tgt.get('overs', 20)} overs."
                balls.append(row)
                runs += d["runs"]["total"]
                wkts += len(ws)
                if is_legal(d):
                    legal += 1

    result, winner = result_of(info)
    chaser = short(inns[1]["team"])
    if "eliminator" in o:
        flags.append("SO")
        hook = "Scores level after 40 overs. Decided by a Super Over."
    elif went_last_ball:
        flags.append("LB")
        hook = f"{chaser} chasing {tgt['runs']}. It went to the last ball."
    elif need_last_over is not None and 2 <= need_last_over <= 16:
        flags.append("LO")
        hook = f"{chaser} needed {need_last_over} off the final over."
    elif o.get("method") == "D/L":
        hook = f"Rain-hit. {chaser} set {tgt['runs']} off {tgt.get('overs')} overs."
    else:
        hook = f"{short(inns[0]['team'])} bat first, {chaser} chase."
    if o.get("method") == "D/L":
        flags.append("DLS")

    year = info["dates"][0][:4]
    mid = slug_for.get((source, path.name), path.stem)
    doc = {
        "v": 1,
        "id": mid,
        "title": title_of(info, year),
        "subtitle": f"{short(inns[0]['team'])} vs {short(inns[1]['team'])}{' · ' + info['city'] if info.get('city') else ''}",
        "hook": hook,
        "event": info.get("event", {}).get("name"),
        "date": info["dates"][-1],
        "venue": info.get("venue"),
        "result": result,
        "winner": winner,
        "innings": innings,
        "squads": info["players"],
        "p": players,
        "b": balls,
        **({"notes": notes} if notes else {}),
    }
    entry = {
        "i": mid,
        "d": info["dates"][0],
        "t": doc["title"],
        "a": inns[0]["team"],
        "b": inns[1]["team"],
        "v": info.get("city") or info.get("venue", ""),
        "k": source,
        **({"f": flags} if flags else {}),
    }
    return doc, entry


if __name__ == "__main__":
    slug_for = {meta["file"]: key for key, meta in DEMOS.items()}
    (OUT / "m").mkdir(parents=True, exist_ok=True)
    index, total_bytes = [], 0
    for source in ("ipl", "t20i"):
        for f in sorted((RAW / source).glob("*.json")):
            res = export(f, source, slug_for)
            if not res:
                continue
            doc, entry = res
            index.append(entry)
            if doc["id"] in DEMOS:
                continue  # featured matches ship hand-annotated with the app bundle
            text = json.dumps(doc, separators=(",", ":"), ensure_ascii=False)
            total_bytes += len(text.encode("utf-8"))
            (OUT / "m" / f"{doc['id']}.json").write_text(text, encoding="utf-8")
    index.sort(key=lambda e: e["d"], reverse=True)
    (OUT / "index.json").write_text(json.dumps(index, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    meta = {"count": len(index), "from": index[-1]["d"][:4], "to": index[0]["d"][:4],
            "ipl": sum(1 for e in index if e["k"] == "ipl"), "t20i": sum(1 for e in index if e["k"] == "t20i")}
    (ROOT / "src" / "data" / "library-meta.json").write_text(json.dumps(meta), encoding="utf-8")
    print(f"library: {len(index)} matches, {total_bytes / 1e6:.1f} MB of match files, "
          f"{sum(1 for e in index if 'f' in e and set(e['f']) & {'SO', 'LB', 'LO'})} thrillers")
