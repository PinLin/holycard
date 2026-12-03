import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Keychain from 'react-native-keychain';

declare function btoa(data: string): string;

const KEY_SERVER_STORAGE_KEY = 'key-server-url';
const KEY_SERVER_AUTH_TYPE_KEY = 'key-server-auth-type';
const KEY_SERVER_AUTH_SERVICE = 'key-server-auth';

export type KeyServerAuth =
    | { type: 'none' }
    | { type: 'bearer'; token: string }
    | { type: 'basic'; username: string; password: string }
    | { type: 'header'; name: string; value: string };

export const NO_AUTH: KeyServerAuth = { type: 'none' };

export function isSameAuth(a: KeyServerAuth, b: KeyServerAuth): boolean {
    if (a.type === 'bearer' && b.type === 'bearer') {
        return a.token === b.token;
    }
    if (a.type === 'basic' && b.type === 'basic') {
        return a.username === b.username && a.password === b.password;
    }
    if (a.type === 'header' && b.type === 'header') {
        return a.name === b.name && a.value === b.value;
    }
    return a.type === b.type;
}

/** HTTP 標頭名稱只能用 RFC 9110 的 token 字元，否則 fetch 會直接丟例外。 */
export function isValidHeaderName(name: string): boolean {
    return /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name);
}

export function utf8Base64(text: string): string {
    const binary = encodeURIComponent(text).replace(
        /%([0-9A-F]{2})/g,
        (_m, hex) => String.fromCharCode(parseInt(hex, 16)),
    );
    return btoa(binary);
}

/** okhttp 只接受可列印的 ASCII 當標頭值，其他字元會讓 fetch 丟例外。 */
export function isValidHeaderValue(value: string): boolean {
    return /^[\x20-\x7E]+$/.test(value);
}

export function buildAuthHeaders(auth: KeyServerAuth): Record<string, string> {
    switch (auth.type) {
        case 'bearer':
            return { Authorization: `Bearer ${auth.token}` };
        case 'basic':
            return {
                Authorization: `Basic ${utf8Base64(
                    `${auth.username}:${auth.password}`,
                )}`,
            };
        case 'header':
            return { [auth.name]: auth.value };
        default:
            return {};
    }
}

export const KEY_SERVER_UID_PLACEHOLDER = '{uid}';

export function hasUidPlaceholder(url: string): boolean {
    return url.includes(KEY_SERVER_UID_PLACEHOLDER);
}

export function buildKeyUrl(serverUrl: string, uid: string): string {
    return serverUrl.split(KEY_SERVER_UID_PLACEHOLDER).join(uid);
}

/**
 * 回傳去掉結尾斜線、scheme 與主機轉小寫的網址，沒有 {uid} 時在結尾補上 /{uid}；
 * 不是 http(s) 網址或帶查詢字串時回傳 null。
 */
export function normalizeKeyServerUrl(input: string): string | null {
    const match = input
        .trim()
        .replace(/\/+$/, '')
        .match(/^(https?:\/\/[^\s/?#]+)(\/[^\s?#]*)?$/i);
    if (!match) {
        return null;
    }
    const url = match[1].toLowerCase() + (match[2] ?? '');
    return hasUidPlaceholder(url)
        ? url
        : `${url}/${KEY_SERVER_UID_PLACEHOLDER}`;
}

/** 未設定或讀取失敗時回傳 null。 */
export async function loadKeyServerUrl(): Promise<string | null> {
    try {
        const stored = await AsyncStorage.getItem(KEY_SERVER_STORAGE_KEY);
        return stored ? normalizeKeyServerUrl(stored) : null;
    } catch {
        return null;
    }
}

/** 傳入 null 會清除設定。 */
export async function saveKeyServerUrl(url: string | null): Promise<void> {
    if (url === null) {
        await AsyncStorage.removeItem(KEY_SERVER_STORAGE_KEY);
        return;
    }
    await AsyncStorage.setItem(KEY_SERVER_STORAGE_KEY, url);
}

/** 缺少類型、憑證或讀取失敗時視為 none。 */
export async function loadKeyServerAuth(): Promise<KeyServerAuth> {
    try {
        const type = await AsyncStorage.getItem(KEY_SERVER_AUTH_TYPE_KEY);
        if (type !== 'bearer' && type !== 'basic' && type !== 'header') {
            return NO_AUTH;
        }
        const credential = await Keychain.getGenericPassword({
            service: KEY_SERVER_AUTH_SERVICE,
        });
        if (!credential) {
            return NO_AUTH;
        }
        if (type === 'bearer') {
            return { type, token: credential.password };
        }
        if (type === 'header') {
            return {
                type,
                name: credential.username,
                value: credential.password,
            };
        }
        return {
            type,
            username: credential.username,
            password: credential.password,
        };
    } catch {
        return NO_AUTH;
    }
}

export async function saveKeyServerAuth(auth: KeyServerAuth): Promise<void> {
    if (auth.type === 'none') {
        await AsyncStorage.removeItem(KEY_SERVER_AUTH_TYPE_KEY);
        await Keychain.resetGenericPassword({
            service: KEY_SERVER_AUTH_SERVICE,
        });
        return;
    }
    const [account, secret] =
        auth.type === 'bearer'
            ? ['bearer', auth.token]
            : auth.type === 'header'
            ? [auth.name, auth.value]
            : [auth.username, auth.password];
    await Keychain.setGenericPassword(account, secret, {
        service: KEY_SERVER_AUTH_SERVICE,
        accessible: Keychain.ACCESSIBLE.AFTER_FIRST_UNLOCK,
    });
    await AsyncStorage.setItem(KEY_SERVER_AUTH_TYPE_KEY, auth.type);
}
