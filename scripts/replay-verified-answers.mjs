import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {verifiedAnswer,reportFailure} from '../src/lib/verified-report-answer.mjs';

const directory=process.argv[2];
const cases=new Map(JSON.parse(await readFile(join(directory,'cases.json'),'utf8')).map(c=>[c.id,c]));
const output=[];
for(const line of (await readFile(join(directory,'results.jsonl'),'utf8')).trim().split('\n')){
  const row=JSON.parse(line);
  if(row.arm!=='before')continue;
  const c=cases.get(row.id);
  // Simulates a confirmed preview. Case answers, fixture values and grading labels are excluded.
  const request={reportId:c.report,scope:c.scope,from:c.date,to:c.to,timezone:c.timezone,
    status:c.status,page:c.page,pageSize:c.pageSize};
  const retrieved=row.trace.find(t=>t.tool==='get_report_result')?.result;
  const error=row.trace.find(t=>t.result?.error)?.result.error;
  const answer=error?reportFailure(error,c.language):verifiedAnswer(retrieved,request,c.language);
  output.push({...row,answer});
}
await writeFile((process.argv[3]??join(directory,'verified-replay.jsonl')),output.map(row=>JSON.stringify(row)).join('\n')+'\n',{flag:'wx'});
