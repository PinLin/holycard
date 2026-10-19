import { useEffect, useRef, useState } from 'react';
import { Vibration } from 'react-native';
import { CardLostError } from '../error/cardLostError';
import { CardUnavailableError } from '../error/cardUnavailableError';
import { KeyServerNotSetError } from '../error/keyServerNotSetError';
import { KeyServerTimeoutError } from '../error/keyServerTimeoutError';
import { KeyServerUnauthorizedError } from '../error/keyServerUnauthorizedError';
import { readCard } from '../services/cardReader';
import { saveHistoryEntry } from '../services/historyStorage';
import {
    CardScanHandle,
    initializeNfc,
    startCardScanning,
} from '../services/nfcService';
import { CardReadResult, CardReaderStatus } from '../types';

function describeError(err: unknown): string {
    if (err instanceof KeyServerNotSetError) {
        return '這張卡需要金鑰，請先從右上角選單設定金鑰來源';
    }
    if (err instanceof CardLostError) {
        return '卡片已離開，請重新感應';
    }
    if (err instanceof KeyServerUnauthorizedError) {
        return '金鑰來源認證失敗，請檢查 token 或帳密';
    }
    if (err instanceof KeyServerTimeoutError) {
        return '金鑰來源回應逾時';
    }
    if (err instanceof CardUnavailableError) {
        return '找不到這張卡片的資訊，無法讀取';
    }
    return '讀取卡片失敗，請再試一次';
}

export function useCardReader() {
    const [status, setStatus] = useState<CardReaderStatus>('ready');
    const [result, setResult] = useState<CardReadResult | null>(null);
    const [error, setError] = useState<string | null>(null);
    const scanRef = useRef<CardScanHandle | null>(null);

    async function startScanning() {
        await initializeNfc();
        if (scanRef.current) {
            // Reader mode stays registered across taps; don't start a second one.
            return;
        }

        scanRef.current = startCardScanning<CardReadResult>(
            (session) =>
                readCard(session, (err) => setError(describeError(err))),
            {
                onReady: () => setStatus('ready'),
                onReading: () => {
                    // Reader mode suppresses the system's tag-detected haptic, so
                    // give our own on-tap feedback. Vibration only controls duration
                    // (no amplitude), so this can't match the system's heavier NFC
                    // haptic — a haptic-feedback lib would be needed for that.
                    Vibration.vibrate(200);
                    setStatus('reading');
                    setResult(null);
                    setError(null);
                },
                onResult: (raw) => {
                    const nextHistoryEntry: CardReadResult = {
                        ...raw,
                        readAt: new Date(),
                    };
                    setResult(nextHistoryEntry);
                    setStatus('ready');
                    saveHistoryEntry(nextHistoryEntry).catch(() => {});
                },
                onError: (err) => {
                    setStatus('ready');
                    setResult(null);
                    setError(describeError(err));
                },
            },
        );
    }

    useEffect(() => {
        return () => {
            scanRef.current?.stop();
            scanRef.current = null;
        };
    }, []);

    function dismissResult() {
        setStatus('ready');
        setResult(null);
        setError(null);
    }

    function acknowledgeError() {
        setError(null);
    }

    return {
        status,
        result,
        error,
        startScanning,
        acknowledgeError,
        dismissResult,
    };
}
