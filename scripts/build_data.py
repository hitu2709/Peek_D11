"""
Peek data pipeline (pure standard library, no numpy):
    python -I scripts/build_data.py data-raw

1. Learns how a T20 ball resolves (0/1/2/3/4/6/wicket/extra) from real Cricsheet
   ball-by-ball data (IPL + men's T20Is between established teams), conditioned on
   phase of the innings, wickets lost and, in a chase, the required rate.
2. Turns that into exact win probabilities with dynamic programming over every
   possible future ball, then calibrates the result with logistic (Platt-style)
   scaling. Accuracy is measured on 20% of matches held out from training.
3. Exports the model to src/data/model.json (re-implemented in src/lib/model.ts)
   and compact ball-by-ball files for the demo matches to src/data/matches/.
"""
import json
import math
import pathlib
import sys
import zlib

RAW = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "data-raw")
OUT = pathlib.Path(__file__).resolve().parent.parent / "src" / "data"

ESTABLISHED = {
    "India", "Pakistan", "Australia", "England", "New Zealand", "South Africa",
    "West Indies", "Sri Lanka", "Bangladesh", "Afghanistan", "Ireland", "Zimbabwe",
}

# --------------------------------------------------------------------------- outcome model
# Keep bucket definitions EXACTLY in sync with src/lib/model.ts
#
# Each legal ball resolves to one of: 0,1,2,3,4,6 runs or W (wicket).
# Illegal balls (wides / no-balls) are modelled as X: +1 run, ball re-bowled.
OUTCOMES = ["0", "1", "2", "3", "4", "6", "W", "X"]
RUNS = {"0": 0, "1": 1, "2": 2, "3": 3, "4": 4, "6": 6, "W": 0, "X": 1}


def phase_bucket(balls_left):
    return 0 if balls_left > 72 else 1 if balls_left > 36 else 2 if balls_left > 12 else 3


def wkt_bucket(w):
    return 0 if w <= 2 else 1 if w <= 5 else 2 if w <= 7 else 3


def rrr_bucket(runs_needed, balls_left):
    rpo = runs_needed * 6 / max(balls_left, 1)
    return 0 if rpo < 6 else 1 if rpo < 8 else 2 if rpo < 10 else 3 if rpo < 13 else 4


def outcome_of(d):
    if not is_legal(d):
        return "X"
    if d.get("wickets"):
        return "W"
    t = d["runs"]["total"]
    return "6" if t >= 6 else "4" if t >= 4 else str(t)


def is_legal(delivery):
    ex = delivery.get("extras", {})
    return "wides" not in ex and "noballs" not in ex


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def usable(match, source):
    info = match["info"]
    if info.get("gender") != "male" or info.get("match_type") != "T20":
        return False
    if info.get("overs", 20) != 20:
        return False
    out = info.get("outcome", {})
    if "winner" not in out or out.get("method") or "eliminator" in out:
        return False
    if len(match.get("innings", [])) < 2:
        return False
    if source == "t20i" and not set(info["teams"]) <= ESTABLISHED:
        return False
    tgt = match["innings"][1].get("target")
    return bool(tgt) and tgt.get("overs") == 20


def walk(match, idx):
    """Yield (runs, wickets, legal_balls, delivery) before every delivery of an innings."""
    inn = match["innings"][idx]
    target = inn.get("target", {}).get("runs") if idx == 1 else None
    runs = wkts = legal = 0
    for over in inn.get("overs", []):
        for d in over["deliveries"]:
            if legal >= 120 or wkts >= 10 or (target and runs >= target):
                return
            yield runs, wkts, legal, d
            runs += d["runs"]["total"]
            wkts += len(d.get("wickets", []))
            if is_legal(d):
                legal += 1


def normalise(counts, prior, strength):
    tot = sum(counts.values()) + strength
    return [round((counts.get(o, 0) + strength * prior[i]) / tot, 5) for i, o in enumerate(OUTCOMES)]


def logit(p):
    p = min(max(p, 1e-6), 1 - 1e-6)
    return math.log(p / (1 - p))


def sigmoid(z):
    z = max(min(z, 35), -35)
    return 1.0 / (1.0 + math.exp(-z))


def calib_features(p, balls_left, max_balls):
    z = logit(p)
    f = balls_left / max_balls
    return [1.0, z, z * f, f]


def solve(a, b):
    n = len(b)
    m = [row[:] + [b[i]] for i, row in enumerate(a)]
    for c in range(n):
        piv_row = max(range(c, n), key=lambda r: abs(m[r][c]))
        m[c], m[piv_row] = m[piv_row], m[c]
        for r in range(n):
            if r != c and m[r][c]:
                f = m[r][c] / m[c][c]
                for k in range(c, n + 1):
                    m[r][k] -= f * m[c][k]
    return [m[i][n] / m[i][i] for i in range(n)]


def fit_logistic(xs, ys, iters=25):
    d = len(xs[0])
    beta = [0.0] * d
    beta[1] = 1.0
    for _ in range(iters):
        h = [[0.0] * d for _ in range(d)]
        g = [0.0] * d
        for x, y in zip(xs, ys):
            pr = sigmoid(sum(bb * v for bb, v in zip(beta, x)))
            wt = pr * (1 - pr)
            for i in range(d):
                g[i] += (y - pr) * x[i]
                for j in range(d):
                    h[i][j] += wt * x[i] * x[j]
        for i in range(d):
            h[i][i] += 1e-6 * len(xs)
        step = solve(h, g)
        beta = [bb + st for bb, st in zip(beta, step)]
        if max(abs(st) for st in step) < 1e-7:
            break
    return beta


MAXADD = 300


def first_table(first):
    """F[b][w][k] = P(batting side adds exactly k more runs | b balls left, w wickets lost)."""
    F = [[None] * 11 for _ in range(121)]
    for b in range(121):
        for w in range(11):
            if b == 0 or w >= 10:
                v = [0.0] * (MAXADD + 1)
                v[0] = 1.0
                F[b][w] = v
                continue
            dist = first[phase_bucket(b)][wkt_bucket(w)]
            g = [0.0] * (MAXADD + 1)
            for i in range(6):
                pr, sh, src = dist[i], RUNS[OUTCOMES[i]], F[b - 1][w]
                for k in range(sh, MAXADD + 1):
                    g[k] += pr * src[k - sh]
            src = F[b - 1][w + 1]
            for k in range(MAXADD + 1):
                g[k] += dist[6] * src[k]
            px = dist[7]
            v = [0.0] * (MAXADD + 1)
            for k in range(MAXADD + 1):
                v[k] = g[k] + (px * v[k - 1] if k else 0.0)
            F[b][w] = v
    return F


# --------------------------------------------------------------------------- DP (validation copy of src/lib/model.ts)

MAXR = 400


def chase_table(chase):
    """P[b][w][r] = P(chasing side wins | b legal balls left, w wickets lost, r runs needed)."""
    P = [[[0.0] * (MAXR + 1) for _ in range(11)] for _ in range(121)]
    for b in range(121):
        for w in range(11):
            row = P[b][w]
            for r in range(MAXR + 1):
                if r <= 0:
                    row[r] = 1.0
                    continue
                if b == 0 or w >= 10:
                    row[r] = 0.5 if (r == 1 and b == 0) else 0.0
                    continue
                dist = chase[phase_bucket(b)][wkt_bucket(w)][rrr_bucket(r, b)]
                px = dist[7]
                acc = 0.0
                for i in range(6):
                    nr = r - RUNS[OUTCOMES[i]]
                    acc += dist[i] * (P[b - 1][w][nr] if nr > 0 else 1.0)
                acc += dist[6] * P[b - 1][w + 1][r]
                # X: +1 run, same ball count -> solve p = acc + px * p(r-1)
                acc += px * (row[r - 1] if r - 1 > 0 else 1.0)
                row[r] = acc
    return P


def evaluate(pred, ys):
    ll = brier = correct = 0.0
    bins = [[0, 0.0, 0.0] for _ in range(10)]
    for p, y in zip(pred, ys):
        p = min(max(p, 1e-6), 1 - 1e-6)
        ll -= y * math.log(p) + (1 - y) * math.log(1 - p)
        brier += (p - y) ** 2
        correct += (p >= 0.5) == (y == 1)
        k = min(int(p * 10), 9)
        bins[k][0] += 1
        bins[k][1] += p
        bins[k][2] += y
    n = len(ys)
    calib = [
        {"bin": f"{i / 10:.1f}-{(i + 1) / 10:.1f}", "n": c, "predicted": round(sp / c, 3), "actual": round(sy / c, 3)}
        for i, (c, sp, sy) in enumerate(bins) if c
    ]
    return {"logLoss": round(ll / n, 4), "brier": round(brier / n, 4), "accuracy": round(correct / n, 4), "calibration": calib}


# --------------------------------------------------------------------------- training


def train():
    chase_counts = [[[{} for _ in range(5)] for _ in range(4)] for _ in range(4)]
    first_counts = [[{} for _ in range(4)] for _ in range(4)]
    states = {"train": {"chase": [], "first": []}, "test": {"chase": [], "first": []}}
    matches = balls_seen = 0
    for source in ("ipl", "t20i"):
        for f in sorted((RAW / source).glob("*.json")):
            m = load(f)
            if not usable(m, source):
                continue
            matches += 1
            split = "test" if zlib.crc32(f.stem.encode()) % 5 == 0 else "train"  # 20% of matches held out
            target = m["innings"][1]["target"]["runs"]
            chased = 1 if m["info"]["outcome"]["winner"] != m["innings"][0]["team"] else 0
            for runs, wkts, legal, d in walk(m, 1):
                bl = 120 - legal
                states[split]["chase"].append((bl, wkts, target - runs, chased))
                if split == "train":
                    c = chase_counts[phase_bucket(bl)][wkt_bucket(wkts)][rrr_bucket(target - runs, bl)]
                    o = outcome_of(d)
                    c[o] = c.get(o, 0) + 1
                    balls_seen += 1
            for runs, wkts, legal, d in walk(m, 0):
                states[split]["first"].append((120 - legal, wkts, runs, 1 - chased))
                if split == "train":
                    c = first_counts[phase_bucket(120 - legal)][wkt_bucket(wkts)]
                    o = outcome_of(d)
                    c[o] = c.get(o, 0) + 1
                    balls_seen += 1

    # Hierarchical smoothing: each (phase, wickets, rate) cell shrinks toward its (phase, wickets) parent.
    chase = []
    for ph in range(4):
        rows = []
        for wb in range(4):
            parent = {}
            for cell in chase_counts[ph][wb]:
                for k, v in cell.items():
                    parent[k] = parent.get(k, 0) + v
            ptot = sum(parent.values()) or 1
            prior = [parent.get(o, 0) / ptot for o in OUTCOMES]
            rows.append([normalise(cell, prior, 150) for cell in chase_counts[ph][wb]])
        chase.append(rows)
    first = []
    for ph in range(4):
        tot = {}
        for cell in first_counts[ph]:
            for k, v in cell.items():
                tot[k] = tot.get(k, 0) + v
        t = sum(tot.values())
        prior = [tot.get(o, 0) / t for o in OUTCOMES]
        first.append([normalise(cell, prior, 150) for cell in first_counts[ph]])

    # --- chase: raw DP, then calibration fitted on training matches only
    P = chase_table(chase)
    raw_c = lambda st: P[st[0]][st[1]][min(st[2], MAXR)]
    tr = states["train"]["chase"][::4]
    chase_cal = fit_logistic([calib_features(raw_c(st), st[0], 120) for st in tr], [st[3] for st in tr])
    cal_c = lambda st: sigmoid(sum(c * v for c, v in zip(chase_cal, calib_features(raw_c(st), st[0], 120))))
    te = states["test"]["chase"]
    ys = [st[3] for st in te]
    chase_raw_metrics = evaluate([raw_c(st) for st in te], ys)
    chase_metrics = evaluate([cal_c(st) for st in te], ys)
    print("chase holdout raw", chase_raw_metrics["logLoss"], "calibrated", chase_metrics["logLoss"], chase_metrics["accuracy"])

    # --- first innings: distribution of final score x calibrated chase odds
    F = first_table(first)
    start = [cal_c((120, 0, r, 0)) for r in range(MAXR + 1)]

    def raw_f(st):
        bl, w, runs, _ = st
        dist = F[bl][min(w, 10)]
        return sum(pk * (1 - start[min(runs + k + 1, MAXR)]) for k, pk in enumerate(dist) if pk > 1e-9)

    tr = states["train"]["first"][::6]
    first_cal = fit_logistic([calib_features(raw_f(st), st[0], 120) for st in tr], [st[3] for st in tr])
    te = states["test"]["first"][::2]
    ys = [st[3] for st in te]
    raw_te = [raw_f(st) for st in te]
    first_raw_metrics = evaluate(raw_te, ys)
    first_metrics = evaluate(
        [sigmoid(sum(c * v for c, v in zip(first_cal, calib_features(p_, st[0], 120)))) for p_, st in zip(raw_te, te)], ys)
    print("first holdout raw", first_raw_metrics["logLoss"], "calibrated", first_metrics["logLoss"], first_metrics["accuracy"])

    for rn, bl, w in [(160, 120, 0), (129, 90, 4), (48, 18, 4), (29, 6, 7), (10, 2, 5), (1, 1, 9), (2, 6, 3), (16, 6, 4)]:
        print(f"  need {rn} off {bl}, {w} down -> raw {P[bl][w][rn]:.3f} cal {cal_c((bl, w, rn, 0)):.3f}")
    return {
        "method": "Markov ball-outcome model + exact dynamic programming + logistic calibration",
        "source": "Cricsheet (cricsheet.org): IPL + men's T20Is between established teams",
        "trainedOnMatches": matches,
        "trainedOnBalls": balls_seen,
        "outcomes": OUTCOMES,
        "chase": chase,
        "first": first,
        "chaseCalibration": [round(c, 6) for c in chase_cal],
        "firstCalibration": [round(c, 6) for c in first_cal],
        "holdout": {
            "matchesFraction": 0.2,
            "chase": {"states": len(states["test"]["chase"]), "uncalibratedLogLoss": chase_raw_metrics["logLoss"], **chase_metrics},
            "first": {"states": len(te), "uncalibratedLogLoss": first_raw_metrics["logLoss"], **first_metrics},
        },
    }


# --------------------------------------------------------------------------- demo match export

DEMOS = {
    "ipl-2023-final": {
        "file": ("ipl", "1370353.json"),
        "title": "IPL 2023 Final",
        "subtitle": "CSK vs GT · Ahmedabad",
        "hook": "Rain, a DLS target and 10 needed off the last 2 balls.",
        "breaks": [{"inn": 1, "afterDelivery": 3, "text": "Rain stops play. Revised DLS target: 171 off 15 overs."}],
        "original": {"inn": 1, "target": 215, "maxBalls": 120, "untilDelivery": 3},
    },
    "ind-pak-2022": {
        "file": ("t20i", "1298150.json"),
        "title": "T20 World Cup 2022",
        "subtitle": "India vs Pakistan · MCG",
        "hook": "31/4 chasing 160. Then Kohli happened.",
        "breaks": [],
    },
    "kkr-gt-2023": {
        "file": ("ipl", "1359487.json"),
        "title": "IPL 2023 · Match 13",
        "subtitle": "KKR vs GT · Ahmedabad",
        "hook": "29 needed off the final over.",
        "breaks": [],
    },
}

EXTRA_CODES = {"wides": "wd", "noballs": "nb", "legbyes": "lb", "byes": "b", "penalty": "pen"}


def short_result(info):
    o = info["outcome"]
    by = o.get("by", {})
    margin = f"{by['runs']} runs" if "runs" in by else f"{by.get('wickets')} wickets"
    method = " (DLS)" if o.get("method") == "D/L" else ""
    return f"{o['winner']} won by {margin}{method}"


def export_demo(key, meta):
    m = load(RAW / meta["file"][0] / meta["file"][1])
    info = m["info"]
    innings, balls = [], []
    for idx, inn in enumerate(m["innings"][:2]):
        tgt = inn.get("target")
        max_balls = int(round(float(tgt["overs"]) * 6)) if tgt else 120
        entry = {"team": inn["team"], "maxBalls": max_balls, "target": tgt["runs"] if tgt else None}
        orig = meta.get("original")
        if orig and orig["inn"] == idx:
            # deliveries bowled before a rain revision were played against the original target
            entry["original"] = {k: orig[k] for k in ("target", "maxBalls", "untilDelivery")}
        innings.append(entry)
        runs = wkts = legal = 0
        n = 0
        for over in inn["overs"]:
            in_over = 0
            for d in over["deliveries"]:
                legal_ball = is_legal(d)
                if legal_ball:
                    in_over += 1
                    legal += 1
                runs += d["runs"]["total"]
                ws = d.get("wickets", [])
                wkts += len(ws)
                n += 1
                ex = d.get("extras", {})
                ball = {
                    "inn": idx,
                    "ov": over["over"],
                    "bn": in_over,
                    "bat": d["batter"],
                    "non": d["non_striker"],
                    "bowl": d["bowler"],
                    "r": d["runs"]["batter"],
                    "t": d["runs"]["total"],
                    "s": runs,
                    "k": wkts,
                    "lb": legal,
                }
                if not legal_ball:
                    ball["il"] = 1
                if ex:
                    ball["x"] = {EXTRA_CODES.get(k, k): v for k, v in ex.items()}
                if ws:
                    ball["w"] = {"out": ws[0]["player_out"], "kind": ws[0]["kind"]}
                for b in meta["breaks"]:
                    if b["inn"] == idx and b["afterDelivery"] == n:
                        ball["note"] = b["text"]
                balls.append(ball)
    doc = {
        "id": key,
        "title": meta["title"],
        "subtitle": meta["subtitle"],
        "hook": meta["hook"],
        "event": info.get("event", {}).get("name"),
        "date": info["dates"][-1],
        "venue": info.get("venue"),
        "result": short_result(info),
        "winner": info["outcome"]["winner"],
        "innings": innings,
        "squads": info["players"],
        "balls": balls,
    }
    (OUT / "matches").mkdir(parents=True, exist_ok=True)
    (OUT / "matches" / f"{key}.json").write_text(json.dumps(doc, separators=(",", ":")), encoding="utf-8")
    print("exported", key, len(balls), "deliveries", doc["result"])


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for k, meta in DEMOS.items():
        export_demo(k, meta)
    model = train()
    (OUT / "model.json").write_text(json.dumps(model, indent=2), encoding="utf-8")
    print("model trained on", model["trainedOnMatches"], "matches")
