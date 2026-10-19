import * as Keychain from 'react-native-keychain';
import { Card } from '../types';
import { CardUnavailableError } from '../error/cardUnavailableError';
import { KeyServerNotSetError } from '../error/keyServerNotSetError';
import { KeyServerTimeoutError } from '../error/keyServerTimeoutError';
import { KeyServerUnauthorizedError } from '../error/keyServerUnauthorizedError';
import {
    buildAuthHeaders,
    buildKeyUrl,
    loadKeyServerAuth,
    loadKeyServerUrl,
} from './settingsStorage';

const FETCH_TIMEOUT_MS = 10000;

// 快取依伺服器分開，換伺服器時不會讀到別台的舊金鑰。
function getCacheService(serverUrl: string, uid: string) {
    return `card:${serverUrl}:${uid}`;
}

async function fetchCard(serverUrl: string, uid: string): Promise<Card> {
    const headers = buildAuthHeaders(await loadKeyServerAuth());
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
        const response = await fetch(buildKeyUrl(serverUrl, uid), {
            headers,
            signal: controller.signal,
        });
        if (response.status === 401 || response.status === 403) {
            throw new KeyServerUnauthorizedError();
        }
        if (!response.ok) {
            throw new CardUnavailableError();
        }

        return await response.json();
    } catch (err) {
        if (controller.signal.aborted) {
            throw new KeyServerTimeoutError();
        }
        throw err;
    } finally {
        clearTimeout(timer);
    }
}

async function storeCard(serverUrl: string, card: Card) {
    const service = getCacheService(serverUrl, card.uid);
    return Keychain.setGenericPassword(service, JSON.stringify(card), {
        service,
        accessible: Keychain.ACCESSIBLE.AFTER_FIRST_UNLOCK,
    });
}

export async function getCard(
    uid: string,
    onBackgroundError?: (err: unknown) => void,
): Promise<Card> {
    const serverUrl = await loadKeyServerUrl();
    if (!serverUrl) {
        throw new KeyServerNotSetError();
    }
    const credential = await Keychain.getGenericPassword({
        service: getCacheService(serverUrl, uid),
    });

    if (credential) {
        fetchCard(serverUrl, uid)
            .then((card) => storeCard(serverUrl, card))
            .catch((err) => {
                if (err instanceof KeyServerUnauthorizedError) {
                    onBackgroundError?.(err);
                }
            });

        return JSON.parse(credential.password) as Card;
    }

    const card = await fetchCard(serverUrl, uid);
    await storeCard(serverUrl, card);

    return card;
}
