import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {assertHttpMutationSafety} from './mutation-safety';

const base = assertHttpMutationSafety(process.env.BROWSER_BASE_URL || '', 'Navigation browser fixture');
const {chromium} = createRequire(import.meta.url)(process.env.BROWSER_PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({channel:'chrome', headless:true});
try {
  for (const mobile of [false,true]) {
    const context = await browser.newContext({viewport: mobile ? {width:393,height:852} : {width:1440,height:900},
      isMobile:mobile, hasTouch:mobile, serviceWorkers:'block'});
    const login = await context.request.post(base+'/api/auth/login', {headers:{Origin:base},
      data:{email:process.env.BROWSER_ADMIN_EMAIL || 'admin@stanza-demo.com',password:process.env.BROWSER_ADMIN_PASSWORD}});
    assert.equal(login.status(),200);
    await context.addInitScript((rtl:boolean) => {
      localStorage.setItem('horizon-language',rtl?'ar':'en');
      localStorage.setItem('stanza.preferences.v1',JSON.stringify({tutorialsAutoStart:false,lanyardEnabled:false}));
      localStorage.setItem('stanza-demo-notice-seen','true');
    },mobile);
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    const header = page.locator('[data-dashboard-context-content] span[title]').first();
    const search = async (query:string) => {
      await page.keyboard.press('Control+k');
      const input = page.locator('[role=dialog] input[aria-controls]');
      await input.fill(query);
      await input.press('Enter');
      await input.waitFor({state:'hidden'});
    };
    const route = async (id:string) => {
      await page.waitForFunction((expected:string) => history.state?.stanza?.destination?.split(':')[0] === expected,id);
    };
    await page.goto(base+'/?module=feed');
    await route('feed');
    const initialLabel = await header.getAttribute('title');
    const initialLength = await page.evaluate(()=>history.length);
    await search('work space');
    await route('composer');
    await page.locator('.composer').waitFor();
    await search('where do I clock in');
    await route('geofence');
    assert.equal(await page.evaluate(()=>history.length),initialLength+2);
    for (const internal of [false,true]) {
      for (const [direction,id] of [['back','composer'],['back','feed'],['forward','composer'],['forward','geofence']]) {
        if (internal) await page.locator('[data-direction='+direction+']').click();
        else if (direction==='back') await page.goBack();
        else await page.goForward();
        await route(id);
        if (id==='composer') await page.locator('.composer').waitFor();
        if (id==='feed') assert.equal(await header.getAttribute('title'),initialLabel);
      }
    }
    await page.reload();
    await route('geofence');
    await page.locator('[data-direction=back]').click();
    await page.locator('.composer').waitFor();
    assert.equal(await page.evaluate(()=>history.length),initialLength+2);
    assert(!page.url().includes('clock') && !page.url().includes('work%20space'));
    console.log('PASS authenticated keyboard search, native/internal navigation, direct entry and refresh',mobile?'mobile Chrome RTL':'desktop Chrome');
    await context.close();
  }
} finally {await browser.close();}
