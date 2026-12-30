import * as SecureStore from 'expo-secure-store';

const NAME = 'anthropic-api-key';

export const getApiKey = () => SecureStore.getItemAsync(NAME);
export const setApiKey = (key: string) => SecureStore.setItemAsync(NAME, key.trim());
