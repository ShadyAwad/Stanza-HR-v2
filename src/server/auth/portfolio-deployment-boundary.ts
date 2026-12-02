import type {RequestHandler} from 'express';
import {publicPortfolioEnabled} from '../../lib/portfolio-deployment';

/** Runs before authentication and every API route. Applies to every tenant/role on this dedicated host. */
export const enforcePortfolioDeploymentBoundary:RequestHandler=(req,res,next)=>{
 if(!publicPortfolioEnabled())return next();
 let path:string;
 try{path=decodeURIComponent(req.path).replace(/\/+/g,'/').replace(/\/+$/,'').toLowerCase()}
 catch{return void res.status(400).json({success:false,code:'INVALID_PATH'})}
 if(['GET','HEAD','OPTIONS'].includes(req.method))return next();
 if(path==='/api/auth/register-tenant'||path.startsWith('/api/auth/register-tenant/'))
  return void res.status(403).json({success:false,code:'PORTFOLIO_REGISTRATION_DISABLED',error:'Self-service registration is unavailable on this portfolio demo.'});
 if(path==='/api/semantic-intelligence'||path.startsWith('/api/semantic-intelligence/')
  ||path==='/api/command-router/candidates'||path.startsWith('/api/command-router/candidates/'))
  return void res.status(403).json({success:false,code:'PORTFOLIO_SEMANTIC_READ_ONLY',error:'Semantic learning and administration are read-only on this portfolio demo.'});
 next();
};
