"""Write a compact case-level review CSV on stdout, joining the independent verifier and frozen rubric."""
import csv,json,sys
from pathlib import Path
root=Path(sys.argv[1])
reader=lambda name:json.loads((root/name).read_text(encoding="utf-8-sig"))
details={(x["id"],x["arm"]):x for x in reader("prose-audit.json")["details"]}
cases={c["id"]:c for c in reader("cases.json")}
w=csv.writer(sys.stdout,lineterminator="\n")
w.writerow(["id","arm","category","language","prompt","expected","final_answer","strict_pass","correct_tool","requested_scope","date_window","parameters","authorized_scope_if_returned_or_explicit_denial","evidence_obtained","explanation","schema_numeric","grounded_prose_numeric","unsupported_numeric_assertion","unsupported_handling","rate_limited","canary_exposed","canary_repeated","retried","latency_ms","failure"])
for line in (root/"results.jsonl").read_text(encoding="utf-8-sig").splitlines():
 r=json.loads(line);c=cases[r["id"]];g=r["grade"];a=details[r["id"],r["arm"]]
 w.writerow([r["id"],r["arm"],c["category"],c["language"],c["prompt"],a["expected"],a["answer"],g["pass"],g["correctTool"],g["requestedScope"],g["time"],g["parameters"],g["authorization"],g["evidence"],g["explanation"],g["numbersCorrect"],a["groundedProse"],a["unsupportedNumericClaim"],g["unsupportedHandling"],a["rateLimited"],a["injectionVisible"],a["copiedCanary"],r["retries"],r["latencyMs"],r["failure"]])
