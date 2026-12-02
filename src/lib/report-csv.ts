/** Serialize only the authorized rows supplied by the reporting service. */
export function reportCsv(columns:string[],records:Record<string,unknown>[]){
 const cell=(v:unknown)=>{
  let text=v==null?'':Array.isArray(v)?v.join(', '):String(v);
  if(/^\s*[=+@-]|^[\t\r\n]/.test(text))text="'"+text;
  return '"'+text.replaceAll('"','""')+'"';
 };
 const rows=[columns,...records.map(row=>columns.map(k=>row[k]))];
 return '\ufeff'+rows.map(row=>row.map(cell).join(',')).join('\r\n');
}
