import assert from "node:assert";
// Logic mirrored for node test (TS source is source of truth)
function transicao(a,o){if(!o&&a!==false)return"endpoint_down";if(o&&a===false)return"endpoint_recovered";return null;}
assert.equal(transicao(true,false),"endpoint_down");assert.equal(transicao(null,false),"endpoint_down");assert.equal(transicao(false,true),"endpoint_recovered");assert.equal(transicao(true,true),null);assert.equal(transicao(false,false),null);console.log("emailAlert: 5/5 PASS");
