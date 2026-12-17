import { toApiError } from '@fieldops/api-client';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import { useAuth } from '../auth/AuthContext';
import { Button, styles } from '../components/ui';
import { colors } from '../theme';

const DEMO_USERS = [
  { label: 'Manager demo', email: 'santosh@fieldops.dev' },
  { label: 'Technician demo', email: 'ravi@fieldops.dev' },
];

export default function LoginScreen() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit() {
    setSubmitting(true);
    setError(null);
    try {
      // No navigate() call: when auth status changes, the navigator swaps its screen set.
      await signIn(email.trim(), password);
    } catch (e) {
      setError(toApiError(e).message);
      setSubmitting(false);
    }
  }

  return (
    // Moves content up so the on-screen keyboard doesn't cover the inputs (no browser to do it for us).
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
        <Text style={styles.h1}>Sign in</Text>
        <TextInput
          style={styles.input}
          placeholder="Email"
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />
        <TextInput
          style={styles.input}
          placeholder="Password"
          placeholderTextColor={colors.muted}
          secureTextEntry
          autoComplete="current-password"
          value={password}
          onChangeText={setPassword}
          onSubmitEditing={() => void handleSubmit()}
        />
        {error && <Text style={styles.errorText}>{error}</Text>}
        <Button title="Sign in" onPress={() => void handleSubmit()} loading={submitting} disabled={!email || !password} />

        <View style={{ marginTop: 16, gap: 8 }}>
          <Text style={[styles.muted, { textAlign: 'center' }]}>Demo accounts (password: password123)</Text>
          {DEMO_USERS.map((demo) => (
            <Button
              key={demo.email}
              title={demo.label}
              variant="outline"
              onPress={() => {
                setEmail(demo.email);
                setPassword('password123');
              }}
            />
          ))}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
