import assert from 'node:assert/strict';
import {readThemeLibrary,appearanceStorageKey,activeSavedTheme,libraryAppearance} from '../src/lib/custom-theme-presets';
import {normaliseCustomTheme,deriveCustomTheme,contrastRatio,DEFAULT_CUSTOM_THEME} from '../src/lib/custom-theme';
const custom=normaliseCustomTheme({accent:'#2244aa',textColor:'#222222',cursorAppearance:'ring',lanyardStyle:{cardColor:'#112233',strapColor:'#334455'}});
for(const selected of ['emerald','custom'] as const){
 const migrated=readThemeLibrary(null,{backgroundPreset:selected,customTheme:custom});
 assert.equal(migrated.presets.length,1);assert.deepEqual(migrated.presets[0].config,custom);
 assert.equal(migrated.selected,selected==='custom'?'custom:legacy-custom':selected);
 assert.deepEqual(readThemeLibrary(JSON.stringify(migrated)),migrated);
 assert.deepEqual(readThemeLibrary(JSON.stringify(readThemeLibrary(JSON.stringify(migrated)))),migrated);
}
assert.notEqual(appearanceStorageKey('a','b'),appearanceStorageKey('b','a'));
assert.notEqual(appearanceStorageKey('a:b','c'),appearanceStorageKey('a','b:c'));
for(const value of [null,'broken','null','[]','{}','{"version":99,"presets":[]}'])assert.equal(readThemeLibrary(value).selected,'emerald');
const library=readThemeLibrary(JSON.stringify({version:1,revision:3,selected:'custom:a',presets:[
 {id:'a',name:'  Saved name  ',revision:4,config:custom,password:'must not copy'},
 {id:'b',name:'Saved name',config:{accent:'#556677'}},{id:'a',name:'duplicate id'},null,{id:'bad id'},
]}));
assert.equal(library.presets.length,2);assert.equal(activeSavedTheme(library)?.id,'a');assert.equal(libraryAppearance(library).backgroundPreset,'custom');
assert.equal(library.presets[0].name,'Saved name');assert(!JSON.stringify(library).includes('password'));
library.presets[0].name='Renamed';assert.equal(activeSavedTheme(library)?.id,'a');
assert.equal(readThemeLibrary(JSON.stringify({...library,selected:'custom:gone'})).selected,'emerald');
for(const source of ['emerald','slate','midnight','graphite','warm_sand','amethyst','ember']){
 const inherited={...deriveCustomTheme({...DEFAULT_CUSTOM_THEME,accent:'#447788'},'light').tokens};
 const dark={...deriveCustomTheme({...DEFAULT_CUSTOM_THEME,accent:'#447788'},'dark').tokens};
 const config=normaliseCustomTheme({...DEFAULT_CUSTOM_THEME,accent:'#447788',foundation:{source,accent:'#447788',tokens:{light:inherited,dark}}});
 assert.deepEqual(deriveCustomTheme(config,'light').tokens,inherited);
 const shortHex=normaliseCustomTheme({...config,foundation:{...config.foundation!,tokens:{light:{...inherited,surface:'#fff'},dark}}});
 assert.equal(deriveCustomTheme(shortHex,'light').tokens.surface,'#fff');
 assert.deepEqual(deriveCustomTheme(config,'dark').tokens,dark);
 for(const mode of ['light','dark'] as const)for(const color of ['#FFFFFF','#000000','#FF0000']){
  const tokens=deriveCustomTheme({...config,textColor:color,primaryAction:color,secondaryAction:color},mode).tokens;
  for(const surface of ['page-bg','surface','surface-elevated','hover-surface','selected-surface']){
   assert(contrastRatio(tokens['text-primary'],tokens[surface])>=4.5);
   assert(contrastRatio(tokens['primary-action'],tokens[surface])>=4.5);
  }
 }
 const hostile=normaliseCustomTheme({...config,foundation:{...config.foundation!,tokens:{light:{...inherited,'light-atmosphere':'url(https://attacker.invalid/x)'},dark}}});
 assert(!JSON.stringify(hostile).includes('attacker'));
 assert.equal(normaliseCustomTheme({...config,foundation:{...config.foundation!,tokens:{light:{...inherited,surface:'red'},dark}}}).foundation,undefined);
}
console.log('PASS versioned/idempotent migration, stable IDs, malformed records, scopes, allowlisted data, inherited palettes, override contrast, and URL rejection');
