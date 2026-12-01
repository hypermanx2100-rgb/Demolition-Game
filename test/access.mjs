import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPair, SignJWT } from 'jose';
import { canPlay } from '../access.js';

test('The origin accepts only a current, signed player session for this app', async () => {
  const { privateKey, publicKey } = await generateKeyPair('RS256');
  const allowed = { issuer:'https://example.invalid', audience:'demo-game', email:'player@example.invalid' };
  const claims = {
    iss:allowed.issuer, aud:[allowed.audience], email:allowed.email,
    sub:'player-id', type:'app', exp:Math.floor(Date.now()/1000)+60,
  };
  const sign = values => new SignJWT(values).setProtectedHeader({alg:'RS256'}).sign(privateKey);
  const token = await sign(claims);
  assert.equal(await canPlay(token,publicKey,allowed),true);
  for (const change of [{iss:'other'}, {aud:'other'}, {exp:0}, {type:'org'}, {email:'guest@example.invalid'}]) {
    assert.equal(await canPlay(await sign({...claims,...change}),publicKey,allowed),false);
  }
  const other = await generateKeyPair('RS256');
  assert.equal(await canPlay(token,other.publicKey,allowed),false);
  assert.equal(await canPlay(null,publicKey,allowed),false);
  assert.equal(await canPlay(token,publicKey,{...allowed,email:''}),false);
});
