import React, { useEffect, useState } from 'react';
import {
    Modal,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import {
    hasUidPlaceholder,
    isSameAuth,
    KeyServerAuth,
    normalizeKeyServerUrl,
} from '../services/settingsStorage';

const NOT_TOUCHED = { url: false, token: false, username: false };

const AUTH_OPTIONS: { type: KeyServerAuth['type']; label: string }[] = [
    { type: 'none', label: '無' },
    { type: 'bearer', label: 'Bearer Token' },
    { type: 'basic', label: 'Basic Auth' },
];

interface KeyServerModalProps {
    visible: boolean;
    darkMode: boolean;
    currentUrl: string | null;
    currentAuth: KeyServerAuth;
    onClose: () => void;
    onSave: (url: string | null, auth: KeyServerAuth) => void;
}

export function KeyServerModal({
    visible,
    darkMode,
    currentUrl,
    currentAuth,
    onClose,
    onSave,
}: KeyServerModalProps) {
    const styles = darkMode ? darkThemeStyles : lightThemeStyles;
    const [input, setInput] = useState(currentUrl ?? '');
    const [touched, setTouched] = useState(NOT_TOUCHED);
    const [submitAttempted, setSubmitAttempted] = useState(false);
    const [authType, setAuthType] = useState<KeyServerAuth['type']>(
        currentAuth.type,
    );
    const [token, setToken] = useState('');
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [showToken, setShowToken] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    useEffect(() => {
        if (visible) {
            setInput(currentUrl ?? '');
            setTouched(NOT_TOUCHED);
            setSubmitAttempted(false);
            setShowToken(false);
            setShowPassword(false);
            setAuthType(currentAuth.type);
            setToken(currentAuth.type === 'bearer' ? currentAuth.token : '');
            setUsername(
                currentAuth.type === 'basic' ? currentAuth.username : '',
            );
            setPassword(
                currentAuth.type === 'basic' ? currentAuth.password : '',
            );
        }
    }, [visible, currentUrl, currentAuth]);

    const urlEmpty = input.trim() === '';
    const auth: KeyServerAuth = urlEmpty
        ? { type: 'none' }
        : authType === 'bearer'
        ? { type: 'bearer', token: token.trim() }
        : authType === 'basic'
        ? { type: 'basic', username: username.trim(), password }
        : { type: 'none' };
    const authIncomplete =
        !urlEmpty &&
        ((auth.type === 'bearer' && auth.token === '') ||
            (auth.type === 'basic' && auth.username === ''));
    const usernameHasColon =
        !urlEmpty && auth.type === 'basic' && auth.username.includes(':');
    const unchanged =
        input.trim() === (currentUrl ?? '') && isSameAuth(auth, currentAuth);
    const saveDisabled = unchanged;
    const missingPlaceholder = !urlEmpty && !hasUidPlaceholder(input);
    const urlInvalid = !urlEmpty && normalizeKeyServerUrl(input) === null;
    const markTouched = (field: keyof typeof NOT_TOUCHED) =>
        setTouched((prev) => ({ ...prev, [field]: true }));
    const showUrlError = urlInvalid && (touched.url || submitAttempted);
    const showTokenError = authIncomplete && (touched.token || submitAttempted);
    const showUsernameError =
        authIncomplete && (touched.username || submitAttempted);
    const showColonError =
        usernameHasColon && (touched.username || submitAttempted);

    const handleSave = () => {
        if (urlEmpty) {
            onSave(null, { type: 'none' });
            return;
        }
        const url = normalizeKeyServerUrl(input);
        if (!url || authIncomplete || usernameHasColon) {
            setSubmitAttempted(true);
            setTouched({ url: true, token: true, username: true });
            return;
        }
        onSave(url, auth);
    };

    const placeholderColor = darkMode ? '#999' : '#666';

    const renderSecretToggle = (shown: boolean, onToggle: () => void) => (
        <Pressable
            onPress={onToggle}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={shown ? '隱藏' : '顯示'}
            style={styles.toggleButton}
        >
            <Text style={styles.toggleText}>{shown ? '隱藏' : '顯示'}</Text>
        </Pressable>
    );

    return (
        <Modal
            animationType="slide"
            transparent
            visible={visible}
            onRequestClose={onClose}
        >
            <Pressable style={styles.overlay} onPress={onClose}>
                <Pressable style={styles.container} onPress={() => {}}>
                    <Text style={styles.title}>金鑰來源</Text>
                    <View style={styles.field}>
                        <Text style={styles.label}>網址</Text>
                        <View style={styles.inputBox}>
                            <TextInput
                                value={input}
                                onChangeText={(value) => {
                                    setInput(value);
                                }}
                                onBlur={() => markTouched('url')}
                                placeholder="https://nas.example/holycard/{uid}.json"
                                placeholderTextColor={placeholderColor}
                                autoCapitalize="none"
                                autoCorrect={false}
                                keyboardType="url"
                                accessibilityLabel="網址"
                                style={styles.input}
                            />
                            {input !== '' && (
                                <Pressable
                                    onPress={() => {
                                        setInput('');
                                    }}
                                    hitSlop={10}
                                    accessibilityRole="button"
                                    accessibilityLabel="清除"
                                    style={styles.clearButton}
                                >
                                    <Text style={styles.clearText}>✕</Text>
                                </Pressable>
                            )}
                        </View>
                        {showUrlError ? (
                            <Text style={styles.error}>
                                請輸入 http:// 或 https:// 開頭的網址
                            </Text>
                        ) : missingPlaceholder ? (
                            <Text style={styles.warning}>
                                {'網址裡沒有 {uid}，儲存時會在結尾加上 /{uid}'}
                            </Text>
                        ) : null}
                    </View>
                    <View style={styles.field}>
                        <Text style={styles.label}>認證方式</Text>
                        <View style={styles.segmented}>
                            {AUTH_OPTIONS.map((option) => {
                                const selected = option.type === authType;
                                return (
                                    <Pressable
                                        key={option.type}
                                        onPress={() => {
                                            setAuthType(option.type);
                                            setTouched((prev) => ({
                                                ...prev,
                                                token: false,
                                                username: false,
                                            }));
                                        }}
                                        accessibilityRole="button"
                                        accessibilityState={{ selected }}
                                        style={[
                                            styles.segment,
                                            selected && styles.segmentSelected,
                                        ]}
                                    >
                                        <Text
                                            style={[
                                                styles.segmentText,
                                                selected &&
                                                    styles.segmentTextSelected,
                                            ]}
                                        >
                                            {option.label}
                                        </Text>
                                    </Pressable>
                                );
                            })}
                        </View>
                    </View>
                    {authType === 'bearer' && (
                        <View style={styles.field}>
                            <Text style={styles.label}>Token</Text>
                            <View style={styles.inputBox}>
                                <TextInput
                                    value={token}
                                    onChangeText={setToken}
                                    onBlur={() => markTouched('token')}
                                    placeholder="貼上 token"
                                    placeholderTextColor={placeholderColor}
                                    secureTextEntry={!showToken}
                                    autoCapitalize="none"
                                    autoCorrect={false}
                                    accessibilityLabel="Token"
                                    style={styles.input}
                                />
                                {renderSecretToggle(showToken, () =>
                                    setShowToken((shown) => !shown),
                                )}
                            </View>
                            {showTokenError && (
                                <Text style={styles.error}>請輸入 token</Text>
                            )}
                        </View>
                    )}
                    {authType === 'basic' && (
                        <>
                            <View style={styles.field}>
                                <Text style={styles.label}>帳號</Text>
                                <View style={styles.inputBox}>
                                    <TextInput
                                        value={username}
                                        onChangeText={setUsername}
                                        onBlur={() => markTouched('username')}
                                        placeholder="例如 holycard"
                                        placeholderTextColor={placeholderColor}
                                        autoCapitalize="none"
                                        autoCorrect={false}
                                        accessibilityLabel="帳號"
                                        style={styles.input}
                                    />
                                </View>
                                {showUsernameError && (
                                    <Text style={styles.error}>請輸入帳號</Text>
                                )}
                                {showColonError && (
                                    <Text style={styles.error}>
                                        帳號不可包含冒號
                                    </Text>
                                )}
                            </View>
                            <View style={styles.field}>
                                <Text style={styles.label}>密碼</Text>
                                <View style={styles.inputBox}>
                                    <TextInput
                                        value={password}
                                        onChangeText={setPassword}
                                        placeholder="可留空"
                                        placeholderTextColor={placeholderColor}
                                        secureTextEntry={!showPassword}
                                        autoCapitalize="none"
                                        autoCorrect={false}
                                        accessibilityLabel="密碼"
                                        style={styles.input}
                                    />
                                    {renderSecretToggle(showPassword, () =>
                                        setShowPassword((shown) => !shown),
                                    )}
                                </View>
                            </View>
                        </>
                    )}
                    <View style={styles.actions}>
                        <Pressable
                            onPress={onClose}
                            hitSlop={4}
                            style={styles.cancelButton}
                        >
                            <Text style={styles.cancelText}>取消</Text>
                        </Pressable>
                        <Pressable
                            onPress={handleSave}
                            disabled={saveDisabled}
                            hitSlop={4}
                            style={[
                                styles.saveButton,
                                saveDisabled && styles.saveButtonDisabled,
                            ]}
                        >
                            <Text
                                style={[
                                    styles.saveText,
                                    saveDisabled && styles.saveTextDisabled,
                                ]}
                            >
                                儲存
                            </Text>
                        </Pressable>
                    </View>
                </Pressable>
            </Pressable>
        </Modal>
    );
}

const baseStyles = {
    overlay: {
        flex: 1,
        justifyContent: 'center' as const,
        padding: 24,
        backgroundColor: 'transparent',
    },
    container: {
        width: '100%' as const,
        maxWidth: 480,
        alignSelf: 'center' as const,
        borderRadius: 18,
        padding: 20,
    },
    title: {
        fontSize: 20,
        fontWeight: '600' as const,
    },
    field: {
        marginTop: 16,
    },
    label: {
        fontSize: 13,
        fontWeight: '600' as const,
        marginBottom: 6,
    },
    inputBox: {
        flexDirection: 'row' as const,
        alignItems: 'center' as const,
        borderWidth: 1,
        borderRadius: 8,
        paddingRight: 8,
    },
    input: {
        flex: 1,
        paddingHorizontal: 12,
        paddingVertical: 12,
        fontSize: 16,
    },
    segmented: {
        flexDirection: 'row' as const,
        borderWidth: 1,
        borderRadius: 8,
        overflow: 'hidden' as const,
    },
    segment: {
        flex: 1,
        paddingVertical: 8,
        alignItems: 'center' as const,
    },
    segmentSelected: {},
    segmentText: {
        fontSize: 14,
    },
    segmentTextSelected: {
        fontWeight: '600' as const,
    },
    clearButton: {
        width: 28,
        height: 28,
        alignItems: 'center' as const,
        justifyContent: 'center' as const,
    },
    clearText: {
        fontSize: 16,
    },
    toggleButton: {
        height: 28,
        paddingHorizontal: 4,
        justifyContent: 'center' as const,
    },
    toggleText: {
        fontSize: 13,
    },
    error: {
        color: '#d32f2f',
        fontSize: 13,
        marginTop: 6,
    },
    warning: {
        fontSize: 13,
        marginTop: 6,
    },
    actions: {
        flexDirection: 'row' as const,
        justifyContent: 'flex-end' as const,
        alignItems: 'center' as const,
        gap: 8,
        marginTop: 20,
    },
    cancelButton: {
        height: 40,
        paddingHorizontal: 16,
        justifyContent: 'center' as const,
    },
    cancelText: {
        fontSize: 15,
        fontWeight: '500' as const,
    },
    saveButton: {
        height: 40,
        paddingHorizontal: 20,
        borderRadius: 20,
        justifyContent: 'center' as const,
    },
    saveButtonDisabled: {},
    saveText: {
        fontSize: 15,
        fontWeight: '600' as const,
    },
    saveTextDisabled: {},
};

const lightThemeStyles = StyleSheet.create({
    ...baseStyles,
    container: { ...baseStyles.container, backgroundColor: '#FAFAFA' },
    title: { ...baseStyles.title, color: 'black' },
    label: { ...baseStyles.label, color: '#555' },
    inputBox: {
        ...baseStyles.inputBox,
        backgroundColor: 'white',
        borderColor: '#D8D8D8',
    },
    input: { ...baseStyles.input, color: 'black' },
    segmented: { ...baseStyles.segmented, borderColor: '#D8D8D8' },
    segmentSelected: { backgroundColor: '#1F1F1F' },
    segmentText: { ...baseStyles.segmentText, color: '#555' },
    segmentTextSelected: { ...baseStyles.segmentTextSelected, color: 'white' },
    clearText: { ...baseStyles.clearText, color: '#8A8A8A' },
    toggleText: { ...baseStyles.toggleText, color: '#555' },
    warning: { ...baseStyles.warning, color: '#8A5B00' },
    cancelText: { ...baseStyles.cancelText, color: '#555' },
    saveButton: { ...baseStyles.saveButton, backgroundColor: '#1F1F1F' },
    saveButtonDisabled: { backgroundColor: '#E0E0E0' },
    saveText: { ...baseStyles.saveText, color: 'white' },
    saveTextDisabled: { color: '#999' },
});

const darkThemeStyles = StyleSheet.create({
    ...baseStyles,
    container: { ...baseStyles.container, backgroundColor: '#303030' },
    title: { ...baseStyles.title, color: 'white' },
    label: { ...baseStyles.label, color: '#DDD' },
    inputBox: {
        ...baseStyles.inputBox,
        backgroundColor: '#3A3A3A',
        borderColor: '#4A4A4A',
    },
    input: { ...baseStyles.input, color: 'white' },
    segmented: { ...baseStyles.segmented, borderColor: '#4A4A4A' },
    segmentSelected: { backgroundColor: '#E8E8E8' },
    segmentText: { ...baseStyles.segmentText, color: '#DDD' },
    segmentTextSelected: {
        ...baseStyles.segmentTextSelected,
        color: '#1A1A1A',
    },
    clearText: { ...baseStyles.clearText, color: '#9A9A9A' },
    toggleText: { ...baseStyles.toggleText, color: '#DDD' },
    warning: { ...baseStyles.warning, color: '#FFD27D' },
    cancelText: { ...baseStyles.cancelText, color: '#DDD' },
    saveButton: { ...baseStyles.saveButton, backgroundColor: '#E8E8E8' },
    saveButtonDisabled: { backgroundColor: '#4A4A4A' },
    saveText: { ...baseStyles.saveText, color: '#1A1A1A' },
    saveTextDisabled: { color: '#888' },
});
