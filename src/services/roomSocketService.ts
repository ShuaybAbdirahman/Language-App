import type { CefrLevel, RoomChatMessage } from '../types/lingua';

export interface RoomParticipant {
  userId: string;
  userName: string;
  userLevel: CefrLevel;
}

export interface RoomSocketCallbacks {
  onStatusChange: (status: 'connecting' | 'connected' | 'disconnected') => void;
  onHistory: (messages: RoomChatMessage[]) => void;
  onMessage: (message: RoomChatMessage) => void;
  onPresence: (participants: RoomParticipant[], count: number) => void;
  onError: (error: string) => void;
}

export class RoomSocketClient {
  private ws: WebSocket | null = null;
  private callbacks: RoomSocketCallbacks;

  constructor(callbacks: RoomSocketCallbacks) {
    this.callbacks = callbacks;
  }

  connect(roomId: string, userId: string, userName: string, userLevel: CefrLevel): void {
    this.disconnect();
    if (typeof window === 'undefined') return;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws/rooms`;
    this.callbacks.onStatusChange('connecting');

    const socket = new WebSocket(url);
    this.ws = socket;

    socket.onopen = () => {
      this.callbacks.onStatusChange('connected');
      socket.send(
        JSON.stringify({
          type: 'room:join',
          roomId,
          userId,
          userName,
          userLevel,
        })
      );
    };

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(String(event.data)) as {
          type?: string;
          messages?: RoomChatMessage[];
          message?: RoomChatMessage;
          participants?: RoomParticipant[];
          count?: number;
          error?: string;
        };

        if (data.type === 'room:history' && Array.isArray(data.messages)) {
          this.callbacks.onHistory(data.messages);
        } else if (data.type === 'room:message' && data.message) {
          this.callbacks.onMessage(data.message);
        } else if (data.type === 'room:presence' && Array.isArray(data.participants)) {
          this.callbacks.onPresence(data.participants, data.count ?? data.participants.length);
        } else if (data.type === 'room:error' && data.error) {
          this.callbacks.onError(data.error);
        }
      } catch {
        // Ignore malformed packets
      }
    };

    socket.onerror = () => {
      this.callbacks.onError('Live room WebSocket connection encountered an issue.');
    };

    socket.onclose = () => {
      this.callbacks.onStatusChange('disconnected');
    };
  }

  sendMessage(text: string, isVoiceTranscript = false): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      this.callbacks.onError('Not connected to the live room yet.');
      return;
    }
    const clean = text.trim().slice(0, 1200);
    if (!clean) return;
    this.ws.send(
      JSON.stringify({
        type: 'room:message',
        messageId: `rm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        text: clean,
        isVoiceTranscript,
      })
    );
  }

  disconnect(): void {
    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ type: 'room:leave' }));
        }
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }
}
