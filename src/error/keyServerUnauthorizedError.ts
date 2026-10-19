export class KeyServerUnauthorizedError extends Error {
    constructor() {
        super('金鑰來源認證失敗');
    }
}
