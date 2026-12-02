import {reportFailure,verifiedAnswer} from './verified-report-answer.mjs';

// The metric comes from the confirmed report preview, never from a number in model prose.
export function focusedReportAnswer(metric,request,report,error,locale='en'){
  if(error)return reportFailure(error,locale);
  const result=verifiedAnswer(report,request,locale);
  if(!result.context)return result;
  const claim=result.claims.find(item=>item.metric===metric);
  if(!claim)return reportFailure('UNVERIFIED',locale);
  return {...result,state:claim.state==='unavailable'?'unavailable':result.state,claims:[claim]};
}
