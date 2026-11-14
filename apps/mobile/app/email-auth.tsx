import { LinearGradient } from 'expo-linear-gradient'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { BackIcon } from '../components/icons'
import { ApiError } from '../lib/api'
import { useAuth } from '../lib/auth'
import { colors, fonts, gradients, radii } from '../lib/theme'

type Mode = 'signin' | 'signup'

const PASSWORD_MIN_LENGTH = 8
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function describeError(error: unknown, mode: Mode) {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Wrong email or password.'
    if (error.status === 409) return 'This email is already registered. Try signing in.'
    if (error.status === 429) return 'Too many attempts. Please wait a few minutes.'
    if (error.status === 400) {
      return mode === 'signup'
        ? `Check your details. The password needs at least ${PASSWORD_MIN_LENGTH} characters.`
        : 'Check your email and password.'
    }
    return 'Something went wrong. Please try again.'
  }
  return "Can't reach the server. Check your connection."
}

export default function EmailAuth() {
  const params = useLocalSearchParams<{ mode?: string }>()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { signIn, signUp } = useAuth()
  const [mode, setMode] = useState<Mode>(params.mode === 'signup' ? 'signup' : 'signin')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const signingUp = mode === 'signup'
  const trimmedEmail = email.trim()
  const fieldError =
    signingUp && !name.trim()
      ? 'Name is required.'
      : !EMAIL_PATTERN.test(trimmedEmail)
        ? 'Enter a valid email.'
        : signingUp && password.length < PASSWORD_MIN_LENGTH
          ? `Password needs at least ${PASSWORD_MIN_LENGTH} characters.`
          : !password
            ? 'Enter your password.'
            : null

  function switchMode() {
    setMode(signingUp ? 'signin' : 'signup')
    setError(null)
  }

  async function submit() {
    if (fieldError) {
      setError(fieldError)
      return
    }
    setBusy(true)
    setError(null)
    try {
      if (signingUp) await signUp(name.trim(), trimmedEmail, password)
      else await signIn(trimmedEmail, password)
      router.replace('/home')
    } catch (caught) {
      setError(describeError(caught, mode))
    } finally {
      setBusy(false)
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.fill}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.fill}
        contentContainerStyle={[
          styles.container,
          { paddingTop: insets.top + 18, paddingBottom: insets.bottom + 24 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable style={styles.backButton} onPress={() => router.back()}>
          <BackIcon />
        </Pressable>
        <Text style={styles.title}>{signingUp ? 'Create your account' : 'Welcome back'}</Text>

        <View style={styles.form}>
          {signingUp ? (
            <TextInput
              style={styles.input}
              placeholder="Name"
              placeholderTextColor={colors.faint}
              autoComplete="name"
              textContentType="name"
              value={name}
              onChangeText={setName}
            />
          ) : null}
          <TextInput
            style={styles.input}
            placeholder="Email"
            placeholderTextColor={colors.faint}
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
          />
          <View style={styles.passwordRow}>
            <TextInput
              style={[styles.input, styles.passwordInput]}
              placeholder="Password"
              placeholderTextColor={colors.faint}
              autoCapitalize="none"
              autoComplete={signingUp ? 'new-password' : 'current-password'}
              textContentType={signingUp ? 'newPassword' : 'password'}
              secureTextEntry={!showPassword}
              value={password}
              onChangeText={setPassword}
              onSubmitEditing={submit}
            />
            <Pressable style={styles.showButton} onPress={() => setShowPassword((value) => !value)}>
              <Text style={styles.showText}>{showPassword ? 'Hide' : 'Show'}</Text>
            </Pressable>
          </View>
          {signingUp ? (
            <Text style={styles.hint}>At least {PASSWORD_MIN_LENGTH} characters</Text>
          ) : null}
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Pressable
          style={({ pressed }) => [styles.submitWrap, (pressed || busy) && styles.dim]}
          onPress={submit}
          disabled={busy}
        >
          <LinearGradient
            colors={gradients.primary}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.submit}
          >
            {busy ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.submitText}>{signingUp ? 'Create account' : 'Sign in'}</Text>
            )}
          </LinearGradient>
        </Pressable>

        <Pressable style={styles.switchButton} onPress={switchMode}>
          <Text style={styles.switchText}>
            {signingUp ? 'Already have an account? ' : 'New to family7? '}
            <Text style={styles.switchLink}>{signingUp ? 'Sign in' : 'Create an account'}</Text>
          </Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
    backgroundColor: colors.background,
  },
  container: {
    paddingHorizontal: 24,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    marginTop: 22,
    fontFamily: fonts.extraBold,
    fontSize: 26,
    letterSpacing: -0.5,
    color: colors.text,
  },
  form: {
    marginTop: 22,
    gap: 10,
  },
  input: {
    height: 52,
    borderRadius: radii.button,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: 15,
    paddingHorizontal: 14,
  },
  passwordRow: {
    justifyContent: 'center',
  },
  passwordInput: {
    paddingRight: 68,
  },
  showButton: {
    position: 'absolute',
    right: 6,
    height: 40,
    paddingHorizontal: 10,
    justifyContent: 'center',
  },
  showText: {
    fontFamily: fonts.extraBold,
    fontSize: 12.5,
    color: colors.accentSoft,
  },
  hint: {
    fontFamily: fonts.semiBold,
    fontSize: 12,
    color: colors.muted,
  },
  error: {
    marginTop: 14,
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.dangerSoft,
  },
  submitWrap: {
    marginTop: 18,
  },
  submit: {
    height: 54,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitText: {
    fontFamily: fonts.extraBold,
    fontSize: 15.5,
    color: '#FFFFFF',
  },
  switchButton: {
    marginTop: 18,
    alignItems: 'center',
    paddingVertical: 6,
  },
  switchText: {
    fontFamily: fonts.semiBold,
    fontSize: 13.5,
    color: colors.muted,
  },
  switchLink: {
    fontFamily: fonts.extraBold,
    color: colors.accentSoft,
  },
  dim: {
    opacity: 0.7,
  },
})
