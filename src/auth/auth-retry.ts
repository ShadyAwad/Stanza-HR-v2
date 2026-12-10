/** Server-provided cooldown only; never guesses or changes enforcement. */
export function loginRetrySeconds(headers:Headers, data:{retryAfterSeconds?:unknown}, now=Date.now()):number|null {
  const valid=(value:unknown) => typeof value==='number' && Number.isFinite(value) && value>=0 && value<=86400 ? Math.ceil(value) : null;
  const body=valid(data?.retryAfterSeconds);
  const header=headers.get('Retry-After');
  const seconds=header===null?null:/^\d+$/.test(header.trim())?valid(Number(header)):valid((Date.parse(header)-now)/1000);
  const values=[body,seconds].filter((n):n is number=>n!==null);
  return values.length?Math.max(...values):null;
}
export function retryClock(seconds:number) {
  return `${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;
}
