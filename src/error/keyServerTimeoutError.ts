export class KeyServerTimeoutError extends Error {
    constructor() {
        super('金鑰來源回應逾時');
    }
}
