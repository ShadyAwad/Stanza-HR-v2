/** Explicit deployment policy, separate from development fixtures and tenant seed flags. */
export function publicPortfolioEnabled(env:NodeJS.ProcessEnv=process.env){
 const value=env.STANZA_PUBLIC_PORTFOLIO;
 if(value!==undefined&&value!==''&&value!=='true'&&value!=='false')throw Error('STANZA_PUBLIC_PORTFOLIO must be true or false');
 return value==='true';
}
export function validatePortfolioDeployment(env:NodeJS.ProcessEnv=process.env){
 if(!publicPortfolioEnabled(env))return;
 const errors:string[]=[];
 if((env.STANZA_ROUTER_AI_MODE||'disabled')!=='disabled')errors.push('STANZA_ROUTER_AI_MODE must be disabled');
 if((env.STANZA_ROUTER_EMBEDDING_PROVIDER||'local')!=='local')errors.push('STANZA_ROUTER_EMBEDDING_PROVIDER must be local');
 for(const key of ['STANZA_ROUTER_LEARNING','STANZA_ROUTER_OPENAI_LOCAL_AUTH','DEV_AUTH_HEADERS'])
  if(env[key]!==undefined&&env[key]!==''&&env[key]!=='false')errors.push(key+' must be false');
 if(env.DATABASE_MIGRATION_URL?.trim())errors.push('maintenance credentials must not be supplied to the portfolio web/worker');
 if(errors.length)throw Error('Public portfolio configuration invalid: '+errors.join('; '));
}
