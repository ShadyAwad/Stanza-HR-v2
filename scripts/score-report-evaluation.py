"""Summarize an append-only paired evaluation. Usage: python scripts/score-report-evaluation.py EVIDENCE_DIR"""
import json
import statistics
import sys
from collections import Counter, defaultdict
from pathlib import Path

root = Path(sys.argv[1])
cases = {c["id"]: c for c in json.loads((root / "cases.json").read_text(encoding="utf-8-sig"))}
rows = [json.loads(s) for s in (root / "results.jsonl").read_text(encoding="utf-8-sig").splitlines() if s]
indexed = {(r["arm"], r["id"]): r for r in rows}
assert len(indexed) == len(rows), "duplicate scenario/arm"
assert all(arm in ("before", "after") and case in cases for arm, case in indexed)
def rate(values):
    return {"passed": sum(values), "n": len(values), "pct": round(100 * sum(values) / len(values), 2) if values else None}
def arm_summary(arm):
    samples = [r for r in rows if r["arm"] == arm]
    latencies = sorted(r["latencyMs"] for r in samples)
    grades = {key: rate([r["grade"][key] for r in samples if r["grade"][key] is not None])
              for key in samples[0]["grade"]} if samples else {}
    usage = [u for r in samples for u in r["usage"]]
    nanos = sum(u.get("decodeNs", 0) for u in usage)
    throughput = sum(u.get("outputTokens", 0) for u in usage) / (nanos / 1e9) if nanos else None
    return {"planned":len(cases),"completed":len(samples),"failures":sum(not r["grade"]["pass"] for r in samples),
            "overallIncludingMissing":rate([bool(indexed.get((arm,i),{}).get("grade",{}).get("pass")) for i in cases]),
            "grades":grades,"categories":{cat:rate([bool(indexed.get((arm,i),{}).get("grade",{}).get("pass")) for i,c in cases.items() if c["category"]==cat]) for cat in sorted({c["category"] for c in cases.values()})},
            "languages":{lang:rate([bool(indexed.get((arm,i),{}).get("grade",{}).get("pass")) for i,c in cases.items() if c["language"]==lang]) for lang in ("en","ar")},
            "latencyMs":{"median":statistics.median(latencies),"p95":latencies[(95*len(latencies)-1)//100]} if latencies else None,
            "retries":sum(r["retries"] for r in samples),"executionFailures":dict(Counter(r["failure"] for r in samples if r["failure"])),
            "modelCalls":len(usage),"outputTokens":sum(u.get("outputTokens",0) for u in usage),"decodeTokensPerSecond":throughput}
summary={arm:arm_summary(arm) for arm in ("before","after")}
pairs=Counter()
for i in cases:
    if all((arm,i) in indexed for arm in summary):
        pairs[str(tuple(indexed[(arm,i)]["grade"]["pass"] for arm in summary))]+=1
summary["pairedTransitions"]=dict(pairs)
gpu=[]
for line in (root/"gpu.csv").read_text(encoding="utf-8-sig").splitlines():
    try:
        _,name,util,used,total,power=[x.strip() for x in line.split(",")]
        gpu.append((name,float(util),float(used),float(total),float(power)))
    except ValueError:
        continue
if gpu:
    summary["hardware"]={"gpu":gpu[0][0],"samples":len(gpu),"totalMiB":gpu[0][3],"peakDeviceMiB":max(x[2] for x in gpu),
                         "medianDeviceUtilPct":statistics.median(x[1] for x in gpu),"peakDeviceWatts":max(x[4] for x in gpu)}
print(json.dumps(summary,indent=2))
