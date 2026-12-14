"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hashPassword = hashPassword;
exports.verifyPassword = verifyPassword;
exports.hashRefreshSecret = hashRefreshSecret;
const node_crypto_1 = require("node:crypto");
const parameters = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
function derive(password, salt) {
    return new Promise((resolve, reject) => {
        (0, node_crypto_1.scrypt)(password, salt, 64, parameters, (error, key) => {
            if (error)
                reject(error);
            else
                resolve(key);
        });
    });
}
async function hashPassword(password) {
    const salt = (0, node_crypto_1.randomBytes)(16);
    const key = await derive(password, salt);
    return 'scrypt:' + salt.toString('hex') + ':' + key.toString('hex');
}
async function verifyPassword(password, stored) {
    const match = /^scrypt:([0-9a-f]{32}):([0-9a-f]{128})$/.exec(stored ?? '');
    const salt = match ? Buffer.from(match[1], 'hex') : Buffer.alloc(16);
    const expected = match ? Buffer.from(match[2], 'hex') : Buffer.alloc(64);
    const actual = await derive(password, salt);
    return (0, node_crypto_1.timingSafeEqual)(actual, expected) && match !== null;
}
function hashRefreshSecret(secret) {
    return (0, node_crypto_1.createHash)('sha256').update(secret).digest('hex');
}
//# sourceMappingURL=password.js.map