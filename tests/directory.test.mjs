import test from 'node:test';
import assert from 'node:assert/strict';
import {matches} from '../web/directory.mjs';
const rbc={cik:'0001000275',name:'ROYAL BANK OF CANADA',displayName:'Royal Bank',country:'Canada',tickers:['RY']};
const meta={cik:'0001326801',name:'Meta Platforms',displayName:'Meta',country:'United States',tickers:['META']};
const other={cik:'0000000001',name:'MÉTA-Data',displayName:'A Company',country:'Canada',tickers:['XYZ']};
const list=[other,meta,rbc];
test('aliases, spelling, exact ticker priority and country',()=>{
  assert.deepEqual(matches(list,' r.b.c. '),[rbc]);
  assert.deepEqual(matches(list,'1000275'),[rbc]);
  assert.deepEqual(matches(list,'facebook'),[meta]);
  assert.deepEqual(matches(list,'meta'),[meta,other]);
  assert.deepEqual(matches(list,'meta data','Canada'),[other]);
  assert.deepEqual(matches(list,'meta','United States'),[meta]);
  assert.deepEqual(matches(list,'***'),[]);
  assert.equal(matches(list,'').length,3);
});
