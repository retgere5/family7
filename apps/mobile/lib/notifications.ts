import Constants from 'expo-constants'
import * as Notifications from 'expo-notifications'
import { Platform } from 'react-native'
import { registerDevice, removeDevice } from './api'
import { colors } from './theme'

let registeredToken: string | null = null

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
})

export async function registerForPush() {
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Family7',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 200, 100, 200],
        lightColor: colors.accent,
      })
    }
    let permission = await Notifications.getPermissionsAsync()
    if (!permission.granted) permission = await Notifications.requestPermissionsAsync()
    if (!permission.granted) return false
    const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)
      ?.eas?.projectId
    const token = (await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : {})).data
    if (token && token !== registeredToken) {
      await registerDevice(token, Platform.OS === 'ios' ? 'ios' : 'android')
      registeredToken = token
    }
    return true
  } catch {
    return false
  }
}

export async function unregisterPush() {
  const token = registeredToken
  registeredToken = null
  if (token) await removeDevice(token).catch(() => null)
}
