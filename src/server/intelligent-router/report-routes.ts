import type {Express,RequestHandler} from 'express';
import {discoverReports,executeReport,isReportId,ReportError} from './report-service';

import {definitions} from './report-definitions';

export function registerReportRoutes(app:Express,d:{standardAuth:RequestHandler;rateLimiter:RequestHandler;mutationGuard:RequestHandler}){
 const handler=(discover:boolean, fullExport=false):RequestHandler=>async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  const actor={tenantId:req.authUser!.tenantId,employeeId:req.authUser!.employeeId,sessionId:req.authSessionId};
  try{
   if(discover){res.json({success:true,reports:(await discoverReports(actor)).map(r=>({...r,metrics:definitions[r.id].metrics,warnings:definitions[r.id].warnings}))});return}
   const id=req.params.reportId;if(!isReportId(id))throw new ReportError(404,'UNKNOWN_REPORT');
   const controller=new AbortController();
   const cancel=()=>controller.abort();
   res.once('close',cancel);
   try{const report=await executeReport(actor,id,req.body,fullExport,controller.signal);
    if(!res.destroyed)res.json({success:true,report});
   }finally{res.off('close',cancel)}
  }catch(err){
   if(res.destroyed)return;
   const known=err instanceof ReportError;
   res.status(known?err.status:500).json({success:false,error:{code:known?err.code:'REPORT_FAILED'}});
  }
 };
 app.post('/api/command-router/reports/:reportId/export',d.standardAuth,d.rateLimiter,d.mutationGuard,handler(false,true));
 app.get('/api/command-router/reports',d.standardAuth,d.rateLimiter,handler(true));
 app.post('/api/command-router/reports/:reportId',d.standardAuth,d.rateLimiter,d.mutationGuard,handler(false));
}
