const fs = require('fs');
const crypto = require('crypto');

const license = JSON.parse(fs.readFileSync('c:/Users/limar/Documents/Trae_Workspaces/AeroMachiningOS/release/AeroMachiningOS-Trial/app/backend/license.dat', 'utf-8'));

const EMBEDDED_PUBLIC_KEY = `
-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAroTXIvP6o6DvP5Rn+iD6
EqgP5WHNffumQG5QyACJgCpewKqEZl13pwNVyxInOj/1VHnTYK3t1vK/CYBGSL0C
RKVkX/X8RG6xQqv16G5sFqeX+0euempKVRqm0NnvmaeFR/7/c36+yBnLEBbLn92o
8WvZ5KBuDIws5pQz7fmDULHvo7qSoMnR1GKQmX8tG7d+LQC6ATvvkIwKXuRLUz+T
3sAMM9P89PvSZwRRLu0rBbkJjAIz8tB5PP9cQUx8SYnul9LKN3C96kMBrCUsKyNb
SKmDV0fHN2xxUjZdFiR/7on4CKJnc8vdidDazSSpDzmBg8L4MUjy4PS7jhzFIf8b
LwIDAQAB
-----END PUBLIC KEY-----`.trim();

const verify = crypto.createVerify('RSA-SHA256');
verify.update(JSON.stringify(license.data));
verify.end();
const ok = verify.verify(EMBEDDED_PUBLIC_KEY, Buffer.from(license.sig, 'base64'));
console.log('license.dat 验签结果:', ok ? '✅ 通过' : '❌ 失败');

const p1 = fs.readFileSync('c:/Users/limar/Documents/Trae_Workspaces/license-keys/private.pem', 'utf-8');
const p2 = fs.readFileSync('c:/Users/limar/Documents/Trae_Workspaces/AeroMachiningOS/license-keys/private.pem', 'utf-8');

const pub1 = crypto.createPublicKey(p1).export({type: 'spki', format: 'pem'});
const pub2 = crypto.createPublicKey(p2).export({type: 'spki', format: 'pem'});

console.log('\n外层私钥公钥前两行:');
console.log(pub1.split('\n').slice(1,3).join('\n'));
console.log('\n项目内私钥公钥前两行:');
console.log(pub2.split('\n').slice(1,3).join('\n'));
console.log('\n代码嵌入公钥前两行:');
console.log(EMBEDDED_PUBLIC_KEY.split('\n').slice(1,3).join('\n'));
