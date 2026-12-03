import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { FONTS, SIZES } from '../../constants/theme';
import { useTheme } from '../../context/ThemeContext';
import { Button } from '../../components/shared';
import { useToast } from '../../components/shared/Toast';
import { api } from '../../services/api';
import useAuthStore from '../../store/authStore';
import { entryRoute } from '../../services/tour';

const CODE_LENGTH = 6;

// Sign in with a one-time code: enter email, get a code by email, type the code.
export default function CodeLoginScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { showToast } = useToast();
  const loginWithCode = useAuthStore((s) => s.loginWithCode);
  const styles = createStyles(colors);

  const [step, setStep] = useState('email'); // 'email' | 'code'
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const sendCode = async () => {
    const address = email.trim().toLowerCase();
    if (!/\S+@\S+\.\S+/.test(address)) {
      setError('Enter a valid email address');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await api.requestLoginCode(address);
      setEmail(address);
      setStep('code');
      showToast('info', 'If an account exists for this email, a code is on its way.');
    } catch (err) {
      setError(err.message || 'Could not send the code. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const signIn = async () => {
    if (code.length !== CODE_LENGTH) {
      setError(`Enter the ${CODE_LENGTH}-digit code`);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const user = await loginWithCode(email, code);
      const { onboardingCompleted } = useAuthStore.getState();
      if (user?.role === 'admin' || user?.role === 'super_admin') {
        router.replace('/(admin)/dashboard');
      } else if (onboardingCompleted) {
        router.replace(await entryRoute(useAuthStore.getState().user?.id));
      } else {
        router.replace('/(auth)/onboarding');
      }
    } catch (err) {
      setError(err.message || 'That code is not valid.');
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <TouchableOpacity onPress={() => (step === 'code' ? setStep('email') : router.back())} style={styles.back}>
          <Feather name="arrow-left" size={22} color={colors.text.primary} />
        </TouchableOpacity>

        <Text style={styles.title}>{step === 'email' ? 'Sign in with a code' : 'Enter your code'}</Text>
        <Text style={styles.subtitle}>
          {step === 'email'
            ? "We'll email you a one-time code. No password needed."
            : `Type the ${CODE_LENGTH}-digit code sent to ${email}. It expires in 10 minutes and works once.`}
        </Text>

        {step === 'email' ? (
          <TextInput
            style={styles.input}
            placeholder="Email address"
            placeholderTextColor={colors.text.muted}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            autoFocus
          />
        ) : (
          <TextInput
            style={[styles.input, styles.codeInput]}
            placeholder="000000"
            placeholderTextColor={colors.text.muted}
            value={code}
            onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, CODE_LENGTH))}
            keyboardType="number-pad"
            maxLength={CODE_LENGTH}
            autoFocus
          />
        )}

        {!!error && <Text style={styles.error}>{error}</Text>}

        <Button
          title={step === 'email' ? 'Send code' : 'Sign in'}
          onPress={step === 'email' ? sendCode : signIn}
          loading={busy}
        />

        {step === 'code' && (
          <TouchableOpacity onPress={sendCode} disabled={busy} style={styles.resend}>
            <Text style={styles.resendText}>Send a new code</Text>
          </TouchableOpacity>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (c) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.background.primary },
  container: { flex: 1, padding: SIZES.padding * 1.5, gap: 14 },
  back: { width: 40, height: 40, justifyContent: 'center', marginBottom: 8 },
  title: { fontSize: SIZES.xl, color: c.text.primary, ...FONTS.bold },
  subtitle: { fontSize: SIZES.sm, color: c.text.secondary, lineHeight: 20, ...FONTS.regular, marginBottom: 8 },
  input: {
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: SIZES.radius,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: SIZES.base,
    color: c.text.primary,
    backgroundColor: c.background.secondary,
  },
  codeInput: { fontSize: SIZES.xl, letterSpacing: 8, textAlign: 'center' },
  error: { fontSize: SIZES.sm, color: c.brand.error, ...FONTS.regular },
  resend: { alignSelf: 'center', padding: 8 },
  resendText: { fontSize: SIZES.sm, color: c.brand.primary, ...FONTS.medium },
});
