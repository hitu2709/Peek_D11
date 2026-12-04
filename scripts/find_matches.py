"""Locate candidate demo matches in the Cricsheet dumps."""
import json, sys, pathlib
root = pathlib.Path(sys.argv[1])
for f in root.glob("*.json"):
    d = json.loads(f.read_text(encoding="utf-8"))
    i = d["info"]
    date = i["dates"][0]
    teams = i["teams"]
    if (date.startswith("2023-05-2") and "Gujarat Titans" in teams and "Chennai Super Kings" in teams) \
       or (date == "2022-10-23" and "India" in teams and "Pakistan" in teams) \
       or (date.startswith("2023-04-09") and "Kolkata Knight Riders" in teams):
        print(f.name, date, teams, i.get("event", {}).get("name"), i.get("outcome"),
              [x.get("target") for x in d["innings"]])
