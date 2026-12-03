import React, { useEffect, useRef, useState } from 'react';
import {
    Keyboard,
    Modal,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    useWindowDimensions,
    View,
} from 'react-native';
import {
    hasUidPlaceholder,
    isSameAuth,
    isValidHeaderName,
    isValidHeaderValue,
    KeyServerAuth,
    normalizeKeyServerUrl,
} from '../services/settingsStorage';

const NOT_TOUCHED = {
    url: false,
    token: false,
    username: false,
    headerName: false,
    headerValue: false,
};
const ALL_TOUCHED = {
    url: true,
    token: true,
    username: true,
    headerName: true,
    headerValue: true,
};

const AUTH_OPTIONS: { type: KeyServerAuth['type']; label: string }[] = [
    { type: 'none', label: '無' },
    { type: 'basic', label: 'Basic Auth' },
    { type: 'bearer', label: 'Bearer Token' },
    { type: 'header', label: 'Custom Header' },
];

const MENU_ITEM_HEIGHT = 44;
const MENU_GAP = 4;
const MENU_HEIGHT = AUTH_OPTIONS.length * MENU_ITEM_HEIGHT + 10;

interface MenuAnchor {
    x: number;
    y: number;
    width: number;
    height: number;
}

interface AuthFieldOptions {
    prefix: string;
    label: string;
    value: string;
    onChangeText: (value: string) => void;
    onBlur?: () => void;
    placeholder: string;
    secret?: { shown: boolean; onToggle: () => void };
    error?: string | null;
}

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
    const [headerName, setHeaderName] = useState('');
    const [headerValue, setHeaderValue] = useState('');
    const [showHeaderValue, setShowHeaderValue] = useState(false);
    const [menuAnchor, setMenuAnchor] = useState<MenuAnchor | null>(null);
    const overlayRef = useRef<View>(null);
    const selectRef = useRef<View>(null);
    const { height: windowHeight } = useWindowDimensions();

    useEffect(() => {
        if (visible) {
            setInput(currentUrl ?? '');
            setTouched(NOT_TOUCHED);
            setSubmitAttempted(false);
            setShowToken(false);
            setShowPassword(false);
            setShowHeaderValue(false);
            setMenuAnchor(null);
            setAuthType(currentAuth.type);
            setToken(currentAuth.type === 'bearer' ? currentAuth.token : '');
            setUsername(
                currentAuth.type === 'basic' ? currentAuth.username : '',
            );
            setPassword(
                currentAuth.type === 'basic' ? currentAuth.password : '',
            );
            setHeaderName(
                currentAuth.type === 'header' ? currentAuth.name : '',
            );
            setHeaderValue(
                currentAuth.type === 'header' ? currentAuth.value : '',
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
        : authType === 'header'
        ? {
              type: 'header',
              name: headerName.trim(),
              value: headerValue.trim(),
          }
        : { type: 'none' };
    const tokenError =
        auth.type !== 'bearer'
            ? null
            : auth.token === ''
            ? '請輸入 token'
            : !isValidHeaderValue(auth.token)
            ? 'Token 只能用半形英數字與符號'
            : null;
    const usernameError =
        auth.type !== 'basic'
            ? null
            : auth.username === ''
            ? '請輸入帳號'
            : auth.username.includes(':')
            ? '帳號不可包含冒號'
            : null;
    const headerNameError =
        auth.type !== 'header'
            ? null
            : auth.name === ''
            ? '請輸入標頭名稱'
            : !isValidHeaderName(auth.name)
            ? '標頭名稱只能用英數字與 - _ 等符號，不可有空白'
            : null;
    const headerValueError =
        auth.type !== 'header'
            ? null
            : auth.value === ''
            ? '請輸入標頭的值'
            : !isValidHeaderValue(auth.value)
            ? '標頭的值只能用半形英數字與符號'
            : null;
    const authInvalid =
        tokenError !== null ||
        usernameError !== null ||
        headerNameError !== null ||
        headerValueError !== null;
    const unchanged =
        input.trim() === (currentUrl ?? '') && isSameAuth(auth, currentAuth);
    const saveDisabled = unchanged;
    const missingPlaceholder = !urlEmpty && !hasUidPlaceholder(input);
    const urlInvalid = !urlEmpty && normalizeKeyServerUrl(input) === null;
    const markTouched = (field: keyof typeof NOT_TOUCHED) =>
        setTouched((prev) => ({ ...prev, [field]: true }));
    const showUrlError = urlInvalid && (touched.url || submitAttempted);
    const visibleError = (
        field: keyof typeof NOT_TOUCHED,
        error: string | null,
    ) => (touched[field] || submitAttempted ? error : null);

    const handleSave = () => {
        if (urlEmpty) {
            onSave(null, { type: 'none' });
            return;
        }
        const url = normalizeKeyServerUrl(input);
        if (!url || authInvalid) {
            setSubmitAttempted(true);
            setTouched(ALL_TOUCHED);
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

    const renderAuthField = (field: AuthFieldOptions) => (
        <View style={styles.authField}>
            <View style={styles.inputBox}>
                <View style={styles.prefix}>
                    <Text style={styles.prefixText}>{field.prefix}</Text>
                </View>
                <TextInput
                    value={field.value}
                    onChangeText={field.onChangeText}
                    onBlur={field.onBlur}
                    placeholder={field.placeholder}
                    placeholderTextColor={placeholderColor}
                    secureTextEntry={field.secret && !field.secret.shown}
                    autoCapitalize="none"
                    autoCorrect={false}
                    accessibilityLabel={field.label}
                    style={styles.input}
                />
                {field.secret &&
                    renderSecretToggle(
                        field.secret.shown,
                        field.secret.onToggle,
                    )}
            </View>
            {field.error ? (
                <Text style={styles.error}>{field.error}</Text>
            ) : null}
        </View>
    );

    const measureSelect = () => {
        if (!selectRef.current || !overlayRef.current) {
            return;
        }
        selectRef.current.measureLayout(
            overlayRef.current,
            (x, y, width, height) => setMenuAnchor({ x, y, width, height }),
        );
    };
    const menuBelow = menuAnchor
        ? menuAnchor.y + menuAnchor.height + MENU_GAP
        : 0;
    const menuTop =
        menuAnchor && menuBelow + MENU_HEIGHT > windowHeight - 16
            ? menuAnchor.y - MENU_HEIGHT - MENU_GAP
            : menuBelow;

    const authLabel = AUTH_OPTIONS.find(
        (option) => option.type === authType,
    )?.label;

    return (
        <Modal
            animationType="slide"
            transparent
            visible={visible}
            onRequestClose={onClose}
        >
            <Pressable
                ref={overlayRef}
                style={styles.overlay}
                onPress={onClose}
            >
                <Pressable
                    style={styles.container}
                    onPress={() => {}}
                    onLayout={() => {
                        if (menuAnchor) {
                            measureSelect();
                        }
                    }}
                >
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
                                autoCapitalize="none"
                                autoCorrect={false}
                                keyboardType="url"
                                accessibilityLabel="網址"
                                accessibilityHint="例如 https://example.com/{uid}.json"
                                style={styles.input}
                            />
                            {input === '' && (
                                // Android 的原生 placeholder 放不下時會折行再被裁掉，改用可截斷的 Text 疊上去
                                <Text
                                    numberOfLines={1}
                                    pointerEvents="none"
                                    importantForAccessibility="no"
                                    style={[
                                        styles.urlPlaceholder,
                                        { color: placeholderColor },
                                    ]}
                                >
                                    {'https://example.com/{uid}.json'}
                                </Text>
                            )}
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
                        <Pressable
                            ref={selectRef}
                            onPress={() => {
                                Keyboard.dismiss();
                                measureSelect();
                            }}
                            accessibilityRole="button"
                            accessibilityLabel={`認證方式：${authLabel}`}
                            accessibilityState={{
                                expanded: menuAnchor !== null,
                            }}
                            style={[styles.inputBox, styles.select]}
                        >
                            <Text style={styles.selectText}>{authLabel}</Text>
                            <Text style={styles.chevron}>
                                {menuAnchor ? '▴' : '▾'}
                            </Text>
                        </Pressable>
                        {authType === 'basic' && (
                            <>
                                {renderAuthField({
                                    prefix: '帳號',
                                    label: '帳號',
                                    value: username,
                                    onChangeText: setUsername,
                                    onBlur: () => markTouched('username'),
                                    placeholder: '例如 holycard',
                                    error: visibleError(
                                        'username',
                                        usernameError,
                                    ),
                                })}
                                {renderAuthField({
                                    prefix: '密碼',
                                    label: '密碼',
                                    value: password,
                                    onChangeText: setPassword,
                                    placeholder: '可留空',
                                    secret: {
                                        shown: showPassword,
                                        onToggle: () =>
                                            setShowPassword((shown) => !shown),
                                    },
                                })}
                            </>
                        )}
                        {authType === 'bearer' &&
                            renderAuthField({
                                prefix: 'Bearer',
                                label: 'Token',
                                value: token,
                                onChangeText: setToken,
                                onBlur: () => markTouched('token'),
                                placeholder: '貼上 token',
                                secret: {
                                    shown: showToken,
                                    onToggle: () =>
                                        setShowToken((shown) => !shown),
                                },
                                error: visibleError('token', tokenError),
                            })}
                        {authType === 'header' && (
                            <>
                                {renderAuthField({
                                    prefix: '名稱',
                                    label: '標頭名稱',
                                    value: headerName,
                                    onChangeText: setHeaderName,
                                    onBlur: () => markTouched('headerName'),
                                    placeholder: '例如 X-API-Key',
                                    error: visibleError(
                                        'headerName',
                                        headerNameError,
                                    ),
                                })}
                                {renderAuthField({
                                    prefix: '值',
                                    label: '標頭的值',
                                    value: headerValue,
                                    onChangeText: setHeaderValue,
                                    onBlur: () => markTouched('headerValue'),
                                    placeholder: '貼上金鑰',
                                    secret: {
                                        shown: showHeaderValue,
                                        onToggle: () =>
                                            setShowHeaderValue(
                                                (shown) => !shown,
                                            ),
                                    },
                                    error: visibleError(
                                        'headerValue',
                                        headerValueError,
                                    ),
                                })}
                            </>
                        )}
                    </View>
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
                {menuAnchor && (
                    <>
                        <Pressable
                            style={StyleSheet.absoluteFill}
                            onPress={() => setMenuAnchor(null)}
                            accessibilityLabel="關閉選單"
                        />
                        <View
                            style={[
                                styles.menu,
                                {
                                    left: menuAnchor.x,
                                    top: menuTop,
                                    width: menuAnchor.width,
                                },
                            ]}
                        >
                            {AUTH_OPTIONS.map((option) => {
                                const selected = option.type === authType;
                                return (
                                    <Pressable
                                        key={option.type}
                                        onPress={() => {
                                            setAuthType(option.type);
                                            setMenuAnchor(null);
                                            setSubmitAttempted(false);
                                            setTouched((prev) => ({
                                                ...NOT_TOUCHED,
                                                url: prev.url,
                                            }));
                                        }}
                                        accessibilityRole="button"
                                        accessibilityState={{ selected }}
                                        style={[
                                            styles.menuItem,
                                            selected && styles.menuItemSelected,
                                        ]}
                                    >
                                        <Text style={styles.menuItemText}>
                                            {option.label}
                                        </Text>
                                    </Pressable>
                                );
                            })}
                        </View>
                    </>
                )}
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
    urlPlaceholder: {
        position: 'absolute' as const,
        left: 12,
        right: 12,
        fontSize: 16,
    },
    select: {
        justifyContent: 'space-between' as const,
        paddingLeft: 12,
        paddingRight: 12,
        paddingVertical: 12,
    },
    selectText: {
        fontSize: 16,
    },
    chevron: {
        fontSize: 14,
    },
    menu: {
        position: 'absolute' as const,
        borderWidth: 1,
        borderRadius: 8,
        padding: 4,
        elevation: 8,
        shadowColor: 'black',
        shadowOpacity: 0.25,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
    },
    menuItem: {
        height: MENU_ITEM_HEIGHT,
        paddingHorizontal: 10,
        justifyContent: 'center' as const,
        borderRadius: 6,
    },
    menuItemSelected: {},
    menuItemText: {
        fontSize: 15,
    },
    authField: {
        marginTop: 8,
    },
    prefix: {
        alignSelf: 'stretch' as const,
        minWidth: 64,
        paddingHorizontal: 10,
        alignItems: 'center' as const,
        justifyContent: 'center' as const,
        borderRightWidth: 1,
    },
    prefixText: {
        fontSize: 14,
        fontWeight: '500' as const,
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
    selectText: { ...baseStyles.selectText, color: 'black' },
    chevron: { ...baseStyles.chevron, color: '#8A8A8A' },
    menu: {
        ...baseStyles.menu,
        backgroundColor: 'white',
        borderColor: '#D8D8D8',
    },
    menuItemSelected: { backgroundColor: '#EEEEEE' },
    menuItemText: { ...baseStyles.menuItemText, color: 'black' },
    prefix: { ...baseStyles.prefix, borderColor: '#D8D8D8' },
    prefixText: { ...baseStyles.prefixText, color: '#555' },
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
    selectText: { ...baseStyles.selectText, color: 'white' },
    chevron: { ...baseStyles.chevron, color: '#9A9A9A' },
    menu: {
        ...baseStyles.menu,
        backgroundColor: '#3A3A3A',
        borderColor: '#4A4A4A',
    },
    menuItemSelected: { backgroundColor: '#4D4D4D' },
    menuItemText: { ...baseStyles.menuItemText, color: 'white' },
    prefix: { ...baseStyles.prefix, borderColor: '#4A4A4A' },
    prefixText: { ...baseStyles.prefixText, color: '#DDD' },
    clearText: { ...baseStyles.clearText, color: '#9A9A9A' },
    toggleText: { ...baseStyles.toggleText, color: '#DDD' },
    warning: { ...baseStyles.warning, color: '#FFD27D' },
    cancelText: { ...baseStyles.cancelText, color: '#DDD' },
    saveButton: { ...baseStyles.saveButton, backgroundColor: '#E8E8E8' },
    saveButtonDisabled: { backgroundColor: '#4A4A4A' },
    saveText: { ...baseStyles.saveText, color: '#1A1A1A' },
    saveTextDisabled: { color: '#888' },
});
