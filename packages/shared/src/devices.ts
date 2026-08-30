import { z } from 'zod'

export const devicePlatformSchema = z.enum(['android', 'ios'])

export const registerDeviceSchema = z.object({
  pushToken: z.string().min(10).max(400),
  platform: devicePlatformSchema,
})

export const removeDeviceSchema = z.object({
  pushToken: z.string().min(10).max(400),
})

export type DevicePlatform = z.infer<typeof devicePlatformSchema>
export type RegisterDeviceInput = z.infer<typeof registerDeviceSchema>
