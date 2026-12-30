import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import Drishti from './modules/drishti-accessibility';
import { getApiKey, setApiKey } from './src/apiKey';
import { useStatus } from './src/status';

type Setup = { microphone: boolean; key: boolean; service: boolean };

export default function App() {
  const [setup, setSetup] = useState<Setup>();

  const refresh = useCallback(async () => {
    const [microphone, key] = await Promise.all([ExpoSpeechRecognitionModule.getPermissionsAsync(), getApiKey()]);
    setSetup({ microphone: microphone.granted, key: !!key, service: Drishti.isEnabled() });
  }, []);

  useEffect(() => {
    void refresh();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  if (!setup) return <View style={styles.background} />;
  const ready = setup.microphone && setup.key && setup.service;
  return (
    <SafeAreaProvider style={styles.background}>
      <StatusBar style="light" />
      <SafeAreaView style={styles.screen}>
        {ready ? (
          <Talk onChangeKey={() => setSetup({ ...setup, key: false })} />
        ) : (
          <SetupSteps setup={setup} refresh={refresh} />
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

function Talk({ onChangeKey }: { onChangeKey: () => void }) {
  const status = useStatus();
  return (
    <>
      <Pressable
        style={styles.talk}
        onPress={() => Drishti.trigger()}
        accessibilityRole="button"
        accessibilityLabel="কথা বলুন"
        accessibilityHint="চাপার পর বলুন কী করতে হবে। কাজ চলার সময় চাপলে কাজ থেমে যাবে।"
      >
        <Text style={styles.talkText}>কথা বলুন</Text>
      </Pressable>
      {/* Not a live region: Drishti already speaks the status, and TalkBack would talk over it. */}
      <Text style={styles.text}>{status}</Text>
      <Text style={styles.text}>অন্য অ্যাপে থাকলে ভলিউম আপ বোতাম চেপে ধরুন।</Text>
      <Button label="API কী বদলান" onPress={onChangeKey} />
    </>
  );
}

function SetupSteps({ setup, refresh }: { setup: Setup; refresh: () => Promise<void> }) {
  const [key, setKey] = useState('');
  return (
    <ScrollView contentContainerStyle={styles.steps} keyboardShouldPersistTaps="handled">
      <Heading>দৃষ্টি চালু করুন</Heading>
      <Text style={styles.text}>
        কমান্ড চলার সময় আপনার স্ক্রিনের লেখা ও ছবি Anthropic-এর Claude AI-তে পাঠানো হয়। এতে ব্যক্তিগত মেসেজও থাকতে
        পারে। দৃষ্টি পাসওয়ার্ডের ঘর পড়ে না।
      </Text>

      {!setup.microphone && (
        <>
          <Heading>মাইক্রোফোন</Heading>
          <Button
            label="মাইক্রোফোনের অনুমতি দিন"
            onPress={async () => {
              await ExpoSpeechRecognitionModule.requestPermissionsAsync();
              await refresh();
            }}
          />
        </>
      )}

      {!setup.key && (
        <>
          <Heading>Claude API কী</Heading>
          <Text style={styles.text}>কী শুধু এই ফোনে সুরক্ষিতভাবে রাখা হয়।</Text>
          <TextInput
            style={styles.input}
            value={key}
            onChangeText={setKey}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel="Claude API কী লিখুন বা পেস্ট করুন"
          />
          <Button
            label="কী সেভ করুন"
            disabled={!key.trim()}
            onPress={async () => {
              await setApiKey(key);
              await refresh();
            }}
          />
        </>
      )}

      {!setup.service && (
        <>
          <Heading>অ্যাক্সেসিবিলিটি</Heading>
          <Text style={styles.text}>সেটিংসে গিয়ে তালিকা থেকে Drishti বেছে নিয়ে চালু করুন, তারপর এখানে ফিরে আসুন।</Text>
          <Button label="অ্যাক্সেসিবিলিটি সেটিংস খুলুন" onPress={() => Drishti.openAccessibilitySettings()} />
        </>
      )}
    </ScrollView>
  );
}

const Heading = ({ children }: { children: string }) => (
  <Text style={styles.heading} accessibilityRole="header">
    {children}
  </Text>
);

const Button = (props: { label: string; onPress: () => void; disabled?: boolean }) => (
  <Pressable
    style={[styles.button, props.disabled && styles.disabled]}
    onPress={props.onPress}
    disabled={props.disabled}
    accessibilityRole="button"
  >
    <Text style={styles.buttonText}>{props.label}</Text>
  </Pressable>
);

const styles = StyleSheet.create({
  background: { flex: 1, backgroundColor: '#0B0B0F' },
  screen: { flex: 1, padding: 20, gap: 16 },
  steps: { gap: 16 },
  heading: { color: '#FFFFFF', fontSize: 26, lineHeight: 40, fontWeight: '700' },
  text: { color: '#FFFFFF', fontSize: 18, lineHeight: 28 },
  input: { minHeight: 56, borderWidth: 2, borderColor: '#FFFFFF', borderRadius: 12, paddingHorizontal: 16, color: '#FFFFFF', fontSize: 18 },
  button: { minHeight: 56, borderRadius: 12, backgroundColor: '#FFD60A', alignItems: 'center', justifyContent: 'center', padding: 12 },
  disabled: { opacity: 0.5 },
  buttonText: { color: '#000000', fontSize: 20, fontWeight: '700' },
  talk: { flex: 1, borderRadius: 24, backgroundColor: '#FFD60A', alignItems: 'center', justifyContent: 'center' },
  talkText: { color: '#000000', fontSize: 56, fontWeight: '800', textAlign: 'center' },
});
