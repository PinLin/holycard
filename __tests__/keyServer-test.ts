import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Keychain from 'react-native-keychain';
import { CardUnavailableError } from '../src/error/cardUnavailableError';
import { KeyServerNotSetError } from '../src/error/keyServerNotSetError';
import { KeyServerTimeoutError } from '../src/error/keyServerTimeoutError';
import { KeyServerUnauthorizedError } from '../src/error/keyServerUnauthorizedError';
import { getCard } from '../src/services/cardService';
import {
    buildAuthHeaders,
    isSameAuth,
    isValidHeaderName,
    isValidHeaderValue,
    buildKeyUrl,
    hasUidPlaceholder,
    loadKeyServerAuth,
    loadKeyServerUrl,
    normalizeKeyServerUrl,
    saveKeyServerAuth,
    saveKeyServerUrl,
} from '../src/services/settingsStorage';

jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(),
    setItem: jest.fn(),
    removeItem: jest.fn(),
}));

jest.mock('react-native-keychain', () => ({
    getGenericPassword: jest.fn(),
    setGenericPassword: jest.fn(),
    resetGenericPassword: jest.fn(),
    ACCESSIBLE: { AFTER_FIRST_UNLOCK: 'AFTER_FIRST_UNLOCK' },
}));

const mockedGetItem = AsyncStorage.getItem as jest.Mock;
const mockedGetPassword = Keychain.getGenericPassword as jest.Mock;
const mockedSetPassword = Keychain.setGenericPassword as jest.Mock;
const mockedResetPassword = Keychain.resetGenericPassword as jest.Mock;
const card = {
    uid: 'ABCD1234',
    type: 1,
    number: '1',
    nickname: '',
    sectors: [],
};

beforeEach(() => {
    jest.clearAllMocks();
    globalThis.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(card),
    }) as any;
});

describe('normalizeKeyServerUrl', () => {
    test('trims spaces and trailing slashes', () => {
        expect(
            normalizeKeyServerUrl('  https://keys.example.com/api/{uid}/ '),
        ).toBe('https://keys.example.com/api/{uid}');
    });

    test('沒有 {uid} 時在結尾補上 /{uid}（含舊設定）', () => {
        expect(normalizeKeyServerUrl('https://card.example.com/card/')).toBe(
            'https://card.example.com/card/{uid}',
        );
        expect(normalizeKeyServerUrl('http://192.168.1.10:8080')).toBe(
            'http://192.168.1.10:8080/{uid}',
        );
    });

    test('rejects non-http(s) input', () => {
        expect(normalizeKeyServerUrl('keys.example.com')).toBeNull();
        expect(normalizeKeyServerUrl('ftp://keys.example.com')).toBeNull();
        expect(normalizeKeyServerUrl('')).toBeNull();
    });

    test('rejects query strings and fragments', () => {
        expect(normalizeKeyServerUrl('https://a.example.com/?x=1')).toBeNull();
        expect(normalizeKeyServerUrl('https://a.example.com#x')).toBeNull();
    });

    test('lowercases scheme and host but keeps the path', () => {
        expect(normalizeKeyServerUrl('HTTPS://Keys.Example.com/{uid}')).toBe(
            'https://keys.example.com/{uid}',
        );
        expect(normalizeKeyServerUrl('https://A.example.com/Keys/{uid}')).toBe(
            'https://a.example.com/Keys/{uid}',
        );
    });
});

describe('{uid} 佔位符', () => {
    test('網址有 {uid} 時替換成 UID，可放在路徑中間或帶副檔名', () => {
        expect(
            buildKeyUrl('https://nas.local/keys/{uid}.json', 'A13FD62C'),
        ).toBe('https://nas.local/keys/A13FD62C.json');
        expect(buildKeyUrl('https://h/{uid}/card/{uid}', '55E99122')).toBe(
            'https://h/55E99122/card/55E99122',
        );
    });

    test('只認小寫的 {uid}', () => {
        expect(hasUidPlaceholder('https://h/{uid}.json')).toBe(true);
        expect(hasUidPlaceholder('https://h/{UID}.json')).toBe(false);
        expect(hasUidPlaceholder('https://h/uid.json')).toBe(false);
    });

    test('正規化保留 {uid}，照樣去結尾斜線、主機轉小寫', () => {
        expect(
            normalizeKeyServerUrl(' HTTPS://NAS.Local/Keys/{uid}.json/ '),
        ).toBe('https://nas.local/Keys/{uid}.json');
        expect(normalizeKeyServerUrl('https://{uid}.keys.example.com')).toBe(
            'https://{uid}.keys.example.com',
        );
    });
});

describe('key server setting', () => {
    test('舊版存的網址（沒有 {uid}）讀出時補上 /{uid}', async () => {
        mockedGetItem.mockResolvedValueOnce('https://card.example.com/card');
        expect(await loadKeyServerUrl()).toBe(
            'https://card.example.com/card/{uid}',
        );
    });

    test('is null when nothing or garbage is stored', async () => {
        mockedGetItem.mockResolvedValueOnce(null);
        expect(await loadKeyServerUrl()).toBeNull();
        mockedGetItem.mockResolvedValueOnce('not a url');
        expect(await loadKeyServerUrl()).toBeNull();
    });

    test('is null when storage throws', async () => {
        mockedGetItem.mockRejectedValueOnce(new Error('boom'));
        expect(await loadKeyServerUrl()).toBeNull();
    });

    test('saving a server stores it', async () => {
        await saveKeyServerUrl('https://keys.example.com');
        expect(AsyncStorage.setItem).toHaveBeenCalledWith(
            'key-server-url',
            'https://keys.example.com',
        );
    });

    test('saving null clears the setting', async () => {
        await saveKeyServerUrl(null);
        expect(AsyncStorage.removeItem).toHaveBeenCalledWith('key-server-url');
        expect(AsyncStorage.setItem).not.toHaveBeenCalled();
    });
});

describe('getCard with key server', () => {
    test('throws KeyServerNotSetError without a server and never hits network or cache', async () => {
        mockedGetItem.mockResolvedValue(null);

        await expect(getCard('ABCD1234')).rejects.toBeInstanceOf(
            KeyServerNotSetError,
        );
        expect(globalThis.fetch).not.toHaveBeenCalled();
        expect(mockedGetPassword).not.toHaveBeenCalled();
    });

    test('configured server is queried and cached per server', async () => {
        mockedGetItem.mockResolvedValue('https://keys.example.com/{uid}');
        mockedGetPassword.mockResolvedValue(false);

        await getCard('ABCD1234');

        expect(globalThis.fetch).toHaveBeenCalledWith(
            'https://keys.example.com/ABCD1234',
            expect.anything(),
        );
        expect(mockedGetPassword).toHaveBeenCalledWith({
            service: 'card:https://keys.example.com/{uid}:ABCD1234',
        });
    });

    test('網址樣板的 {uid} 被替換後才送出請求', async () => {
        mockedGetItem.mockResolvedValue('https://nas.local/keys/{uid}.json');
        mockedGetPassword.mockResolvedValue(false);

        await getCard('ABCD1234');

        expect(globalThis.fetch).toHaveBeenCalledWith(
            'https://nas.local/keys/ABCD1234.json',
            expect.anything(),
        );
    });

    test('cached keys are returned and refreshed from the same server', async () => {
        mockedGetItem.mockResolvedValue('https://keys.example.com/{uid}');
        mockedGetPassword.mockResolvedValue({
            password: JSON.stringify({ ...card, nickname: 'cached' }),
        });

        const result = await getCard('ABCD1234');
        await new Promise<void>((resolve) => setImmediate(resolve));

        expect(result.nickname).toBe('cached');
        expect(globalThis.fetch).toHaveBeenCalledWith(
            'https://keys.example.com/ABCD1234',
            expect.anything(),
        );
        expect(mockedSetPassword.mock.calls[0][2].service).toBe(
            'card:https://keys.example.com/{uid}:ABCD1234',
        );
    });
});

describe('buildAuthHeaders', () => {
    test('none 回空物件', () => {
        expect(buildAuthHeaders({ type: 'none' })).toEqual({});
    });

    test('bearer 組出 Authorization', () => {
        expect(buildAuthHeaders({ type: 'bearer', token: 'abc.def' })).toEqual({
            Authorization: 'Bearer abc.def',
        });
    });

    test('basic：user:pass 的 base64', () => {
        expect(
            buildAuthHeaders({
                type: 'basic',
                username: 'user',
                password: 'pass',
            }),
        ).toEqual({ Authorization: 'Basic dXNlcjpwYXNz' });
    });

    test('header 以自訂名稱送出原值', () => {
        expect(
            buildAuthHeaders({
                type: 'header',
                name: 'X-API-Key',
                value: 'secret',
            }),
        ).toEqual({ 'X-API-Key': 'secret' });
    });

    test('basic 含中文帳密以 UTF-8 編碼', () => {
        const header = buildAuthHeaders({
            type: 'basic',
            username: '王小明',
            password: '密碼é',
        }).Authorization;
        const expected = '546L5bCP5piOOuWvhueivMOp';
        expect(header).toBe(`Basic ${expected}`);
    });

    test('basic 空密碼與各種長度的填充', () => {
        const cases: [string, string][] = [
            ['a', 'YTo='],
            ['ab', 'YWI6'],
            ['abc', 'YWJjOg=='],
            ['abcd', 'YWJjZDo='],
        ];
        for (const [username, encoded] of cases) {
            expect(
                buildAuthHeaders({ type: 'basic', username, password: '' })
                    .Authorization,
            ).toBe(`Basic ${encoded}`);
        }
    });
});

describe('key server auth setting', () => {
    test('缺少 auth type 時回 none（舊版相容）', async () => {
        mockedGetItem.mockResolvedValue(null);
        expect(await loadKeyServerAuth()).toEqual({ type: 'none' });
        expect(mockedGetPassword).not.toHaveBeenCalled();
    });

    test('bearer 與 basic 從 Keychain 還原', async () => {
        mockedGetItem.mockResolvedValue('bearer');
        mockedGetPassword.mockResolvedValue({
            username: 'bearer',
            password: 'tok',
        });
        expect(await loadKeyServerAuth()).toEqual({
            type: 'bearer',
            token: 'tok',
        });
        expect(mockedGetPassword).toHaveBeenCalledWith({
            service: 'key-server-auth',
        });

        mockedGetItem.mockResolvedValue('basic');
        mockedGetPassword.mockResolvedValue({ username: 'u', password: 'p' });
        expect(await loadKeyServerAuth()).toEqual({
            type: 'basic',
            username: 'u',
            password: 'p',
        });
    });

    test('有類型但 Keychain 沒有憑證時回 none', async () => {
        mockedGetItem.mockResolvedValue('bearer');
        mockedGetPassword.mockResolvedValue(false);
        expect(await loadKeyServerAuth()).toEqual({ type: 'none' });
    });

    test('save none 會清掉 Keychain 與類型', async () => {
        await saveKeyServerAuth({ type: 'none' });
        expect(mockedResetPassword).toHaveBeenCalledWith({
            service: 'key-server-auth',
        });
        expect(AsyncStorage.removeItem).toHaveBeenCalledWith(
            'key-server-auth-type',
        );
        expect(mockedSetPassword).not.toHaveBeenCalled();
    });

    test('save bearer／basic 寫入 Keychain 與類型', async () => {
        await saveKeyServerAuth({ type: 'bearer', token: 'tok' });
        expect(mockedSetPassword).toHaveBeenLastCalledWith(
            'bearer',
            'tok',
            expect.objectContaining({ service: 'key-server-auth' }),
        );
        expect(AsyncStorage.setItem).toHaveBeenLastCalledWith(
            'key-server-auth-type',
            'bearer',
        );

        await saveKeyServerAuth({
            type: 'basic',
            username: 'u',
            password: 'p',
        });
        expect(mockedSetPassword).toHaveBeenLastCalledWith(
            'u',
            'p',
            expect.objectContaining({ service: 'key-server-auth' }),
        );
        expect(AsyncStorage.setItem).toHaveBeenLastCalledWith(
            'key-server-auth-type',
            'basic',
        );
    });

    test('header 存入後讀回相同內容', async () => {
        await saveKeyServerAuth({
            type: 'header',
            name: 'X-API-Key',
            value: 'secret',
        });
        expect(mockedSetPassword).toHaveBeenLastCalledWith(
            'X-API-Key',
            'secret',
            expect.objectContaining({ service: 'key-server-auth' }),
        );
        expect(AsyncStorage.setItem).toHaveBeenLastCalledWith(
            'key-server-auth-type',
            'header',
        );

        mockedGetItem.mockResolvedValue('header');
        mockedGetPassword.mockResolvedValue({
            username: 'X-API-Key',
            password: 'secret',
        } as any);
        expect(await loadKeyServerAuth()).toEqual({
            type: 'header',
            name: 'X-API-Key',
            value: 'secret',
        });
    });
});

describe('isValidHeaderValue', () => {
    test('只接受可列印的 ASCII', () => {
        expect(isValidHeaderValue('abc.DEF-123_~ =')).toBe(true);
        expect(isValidHeaderValue('')).toBe(false);
        expect(isValidHeaderValue('金鑰')).toBe(false);
        expect(isValidHeaderValue('ａｂｃ')).toBe(false);
        expect(isValidHeaderValue('a\nb')).toBe(false);
    });
});

describe('isSameAuth', () => {
    test('header 的名稱或值不同即視為不同', () => {
        const base = { type: 'header', name: 'X-Key', value: 'v' } as const;
        expect(isSameAuth(base, { ...base })).toBe(true);
        expect(isSameAuth(base, { ...base, name: 'X-Other' })).toBe(false);
        expect(isSameAuth(base, { ...base, value: 'w' })).toBe(false);
        expect(isSameAuth(base, { type: 'none' })).toBe(false);
    });
});

describe('isValidHeaderName', () => {
    test('接受 token 字元、拒絕空白與冒號', () => {
        expect(isValidHeaderName('X-API-Key')).toBe(true);
        expect(isValidHeaderName('x_api.key')).toBe(true);
        expect(isValidHeaderName('')).toBe(false);
        expect(isValidHeaderName('X API Key')).toBe(false);
        expect(isValidHeaderName('X-Key:')).toBe(false);
        expect(isValidHeaderName('金鑰')).toBe(false);
    });
});

describe('fetchCard 認證與錯誤', () => {
    const serverUrl = 'https://keys.example.com/{uid}';

    function mockStorage(authType: string | null) {
        mockedGetItem.mockImplementation(async (key: string) =>
            key === 'key-server-url' ? serverUrl : authType,
        );
    }

    test('只有 key-server-url 時 headers 為空物件', async () => {
        mockStorage(null);
        mockedGetPassword.mockResolvedValue(false);

        await getCard('ABCD1234');

        expect(globalThis.fetch).toHaveBeenCalledWith(
            'https://keys.example.com/ABCD1234',
            expect.objectContaining({ headers: {} }),
        );
    });

    test('fetch 帶上 Authorization header', async () => {
        mockStorage('bearer');
        mockedGetPassword.mockImplementation(async ({ service }: any) =>
            service === 'key-server-auth'
                ? { username: 'bearer', password: 'tok' }
                : false,
        );

        await getCard('ABCD1234');

        expect(globalThis.fetch).toHaveBeenCalledWith(
            'https://keys.example.com/ABCD1234',
            expect.objectContaining({
                headers: { Authorization: 'Bearer tok' },
            }),
        );
    });

    test.each([
        ['basic', 'user', 'pass', { Authorization: 'Basic dXNlcjpwYXNz' }],
        ['header', 'X-API-Key', 'secret', { 'X-API-Key': 'secret' }],
    ])(
        '%s 的憑證會帶進 fetch',
        async (authType, username, password, headers) => {
            mockStorage(authType);
            mockedGetPassword.mockImplementation(async ({ service }: any) =>
                service === 'key-server-auth' ? { username, password } : false,
            );

            await getCard('ABCD1234');

            expect(globalThis.fetch).toHaveBeenCalledWith(
                'https://keys.example.com/ABCD1234',
                expect.objectContaining({ headers }),
            );
        },
    );

    test.each([401, 403])(
        '%i 拋 KeyServerUnauthorizedError',
        async (status) => {
            mockStorage(null);
            mockedGetPassword.mockResolvedValue(false);
            globalThis.fetch = jest
                .fn()
                .mockResolvedValue({ ok: false, status }) as any;

            await expect(getCard('ABCD1234')).rejects.toBeInstanceOf(
                KeyServerUnauthorizedError,
            );
        },
    );

    test('404 仍拋 CardUnavailableError', async () => {
        mockStorage(null);
        mockedGetPassword.mockResolvedValue(false);
        globalThis.fetch = jest
            .fn()
            .mockResolvedValue({ ok: false, status: 404 }) as any;

        await expect(getCard('ABCD1234')).rejects.toBeInstanceOf(
            CardUnavailableError,
        );
    });

    test('逾時拋 KeyServerTimeoutError', async () => {
        jest.useFakeTimers();
        try {
            mockStorage(null);
            mockedGetPassword.mockResolvedValue(false);
            globalThis.fetch = jest.fn(
                (_url: string, init: any) =>
                    new Promise((_resolve, reject) => {
                        init.signal.addEventListener('abort', () =>
                            reject(new Error('aborted')),
                        );
                    }),
            ) as any;

            const pending = getCard('ABCD1234');
            const assertion = expect(pending).rejects.toBeInstanceOf(
                KeyServerTimeoutError,
            );
            await jest.advanceTimersByTimeAsync(10000);
            await assertion;
        } finally {
            jest.useRealTimers();
        }
    });

    test('有快取且背景刷新 401 時呼叫 onBackgroundError', async () => {
        mockStorage(null);
        mockedGetPassword.mockResolvedValue({
            password: JSON.stringify(card),
        });
        globalThis.fetch = jest
            .fn()
            .mockResolvedValue({ ok: false, status: 401 }) as any;
        const onBackgroundError = jest.fn();

        await getCard('ABCD1234', onBackgroundError);
        await new Promise<void>((resolve) => setImmediate(resolve));

        expect(onBackgroundError).toHaveBeenCalledTimes(1);
        expect(onBackgroundError.mock.calls[0][0]).toBeInstanceOf(
            KeyServerUnauthorizedError,
        );
    });

    test('其他背景錯誤維持靜默', async () => {
        mockStorage(null);
        mockedGetPassword.mockResolvedValue({
            password: JSON.stringify(card),
        });
        globalThis.fetch = jest
            .fn()
            .mockResolvedValue({ ok: false, status: 500 }) as any;
        const onBackgroundError = jest.fn();

        await getCard('ABCD1234', onBackgroundError);
        await new Promise<void>((resolve) => setImmediate(resolve));

        expect(onBackgroundError).not.toHaveBeenCalled();
    });
});
