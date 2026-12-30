import { createConsumer, type Consumer } from "@rails/actioncable"
import type { RoomTransport } from "./transport"

export type RoomTransportOptions = {
  /** Signed proof of role (TV screen or player), rendered into the page by Rails. */
  token?: string | null
  onConnected?: () => void
  onDisconnected?: () => void
}

export function createActionCableRoomTransport(cableUrl: string, options: RoomTransportOptions = {}): RoomTransport {
  const consumer: Consumer = createConsumer(cableUrl)
  let subscription: ReturnType<Consumer["subscriptions"]["create"]> | null = null

  return {
    sendRoomEvent: (event) => {
      subscription?.send(event)
    },
    subscribe: (roomCode, onMessage) => {
      subscription?.unsubscribe()
      subscription = consumer.subscriptions.create(
        { channel: "RoomSessionChannel", code: roomCode, token: options.token ?? undefined },
        {
          connected: () => options.onConnected?.(),
          disconnected: () => options.onDisconnected?.(),
          received: (data: unknown) => onMessage(data)
        }
      )
      return () => {
        subscription?.unsubscribe()
        subscription = null
      }
    },
    disconnect: () => {
      subscription?.unsubscribe()
      subscription = null
      consumer.disconnect()
    }
  }
}
