import json, os, getpass, datetime as dt
from garminconnect import Garmin

store = os.path.expanduser("~/.garminconnect")
try:
    g = Garmin(); g.login(store)
except Exception:
    g = Garmin(input("Email Garmin: "), getpass.getpass("Password: "),
               prompt_mfa=lambda: input("Kode MFA: "))
    g.login(store)

def safe(fn, *a):
    try: return fn(*a) or {}
    except Exception as e: print("Lewati:", fn.__name__, a, e); return {}

today = dt.date.today()
days = []
for i in range(29, -1, -1):
    d = (today - dt.timedelta(i)).isoformat()
    s = safe(g.get_sleep_data, d).get("dailySleepDTO") or {}
    h = safe(g.get_hrv_data, d).get("hrvSummary") or {}
    t = s.get("sleepTimeSeconds")
    days.append({"date": d, "rhr": safe(g.get_stats, d).get("restingHeartRate"),
                 "sleepH": round(t / 3600, 1) if t else None,
                 "sleepScore": ((s.get("sleepScores") or {}).get("overall") or {}).get("value"),
                 "hrv": h.get("lastNightAvg")})

acts = g.get_activities_by_date((today - dt.timedelta(90)).isoformat(), today.isoformat(), "running")
runs = [{"date": a["startTimeLocal"][:10], "km": round(a["distance"] / 1000, 2),
         "sec": a["duration"], "maxHr": a.get("maxHR")} for a in acts if a.get("distance")]
with open("garmin.json", "w") as f:
    json.dump({"days": days, "runs": runs}, f)
print(f"Selesai: {len(runs)} lari, garmin.json dibuat.")
