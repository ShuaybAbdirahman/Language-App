import type { CefrLevel, RoomChatMessage } from '../types/lingua';

export interface RoomParticipant {
  userId: string;
  userName: string;
  userLevel: CefrLevel;
}

export interface RoomPresenceMeta {
  maxSeats: number | null;
  inviteCode: string | null;
  topic: string | null;
}

export interface RoomSocketCallbacks {
  onStatusChange: (status: 'connecting' | 'connected' | 'disconnected') => void;
  onHistory: (messages: RoomChatMessage[]) => void;
  onMessage: (message: RoomChatMessage) => void;
  onPresence: (participants: RoomParticipant[], count: number, meta?: RoomPresenceMeta) => void;
  onDuoWaiting?: (queueSize: number) => void;
  onDuoMatched?: (info: { roomId: string; partnerName: string; partnerLevel: CefrLevel; topic: string }) => void;
  onDuoCreated?: (info: { roomId: string; inviteCode: string; topic: string }) => void;
  onDuoJoined?: (info: { roomId: string; inviteCode: string; topic: string }) => void;
  onRoomFull?: (message: string) => void;
  onTyping?: (info: { userId: string; userName: string; isTyping: boolean }) => void;
  onError: (error: string) => void;
}

export class RoomSocketClient {
  private ws: WebSocket | null = null;
  private callbacks: RoomSocketCallbacks;

  constructor(callbacks: RoomSocketCallbacks) {
    this.callbacks = callbacks;
  }

  private ensureSocket(onOpenSend: (socket: WebSocket) => void): void {
    if (typeof window === 'undefined') return;

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      onOpenSend(this.ws);
      return;
    }

    this.disconnect();
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws/rooms`;
    this.callbacks.onStatusChange('connecting');

    const socket = new WebSocket(url);
    this.ws = socket;

    socket.onopen = () => {
      this.callbacks.onStatusChange('connected');
      onOpenSend(socket);
    };

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(String(event.data)) as {
          type?: string;
          roomId?: string;
          messages?: RoomChatMessage[];
          message?: RoomChatMessage;
          participants?: RoomParticipant[];
          count?: number;
          maxSeats?: number | null;
          inviteCode?: string | null;
          topic?: string | null;
          queueSize?: number;
          partnerName?: string;
          partnerLevel?: CefrLevel;
          userId?: string;
          userName?: string;
          isTyping?: boolean;
          error?: string;
        };

        if (data.type === 'room:history' && Array.isArray(data.messages)) {
          this.callbacks.onHistory(data.messages);
        } else if (data.type === 'room:message' && data.message) {
          this.callbacks.onMessage(data.message);
        } else if (data.type === 'room:presence' && Array.isArray(data.participants)) {
          this.callbacks.onPresence(data.participants, data.count ?? data.participants.length, {
            maxSeats: data.maxSeats ?? null,
            inviteCode: data.inviteCode ?? null,
            topic: data.topic ?? null,
          });
        } else if (data.type === 'duo:waiting') {
          this.callbacks.onDuoWaiting?.(Number(data.queueSize ?? 1));
        } else if (data.type === 'duo:matched' && data.roomId) {
          this.callbacks.onDuoMatched?.({
            roomId: data.roomId,
            partnerName: data.partnerName ?? 'Partner',
            partnerLevel: data.partnerLevel ?? 'A1',
            topic: data.topic ?? 'Everyday English Talk',
          });
        } else if (data.type === 'duo:created' && data.roomId && data.inviteCode) {
          this.callbacks.onDuoCreated?.({
            roomId: data.roomId,
            inviteCode: data.inviteCode,
            topic: data.topic ?? '1-on-1 Practice With a Friend',
          });
        } else if (data.type === 'duo:joined' && data.roomId && data.inviteCode) {
          this.callbacks.onDuoJoined?.({
            roomId: data.roomId,
            inviteCode: data.inviteCode,
            topic: data.topic ?? '1-on-1 Friend Conversation',
          });
        } else if (data.type === 'room:full') {
          this.callbacks.onRoomFull?.(data.error || 'This 2-person conversation is full.');
        } else if (data.type === 'room:typing' && data.userId) {
          this.callbacks.onTyping?.({
            userId: data.userId,
            userName: data.userName ?? 'Partner',
            isTyping: Boolean(data.isTyping),
          });
        } else if (data.type === 'room:error' && data.error) {
          this.callbacks.onError(data.error);
        }
      } catch {
        // Ignore malformed packets
      }
    };

    socket.onerror = () => {
      this.callbacks.onError('Live conversation WebSocket connection encountered an issue.');
    };

    socket.onclose = () => {
      this.callbacks.onStatusChange('disconnected');
    };
  }

  connect(roomId: string, userId: string, userName: string, userLevel: CefrLevel): void {
    this.ensureSocket((socket) => {
      socket.send(
        JSON.stringify({
          type: 'room:join',
          roomId,
          userId,
          userName,
          userLevel,
        })
      );
    });
  }

  findDuoPartner(userId: string, userName: string, userLevel: CefrLevel, topic: string): void {
    this.ensureSocket((socket) => {
      socket.send(
        JSON.stringify({
          type: 'duo:find',
          userId,
          userName,
          userLevel,
          topic,
        })
      );
    });
  }

  cancelFindDuo(): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'duo:cancel_find' }));
    }
  }

  createDuoRoom(userId: string, userName: string, userLevel: CefrLevel, topic: string): void {
    this.ensureSocket((socket) => {
      socket.send(
        JSON.stringify({
          type: 'duo:create',
          userId,
          userName,
          userLevel,
          topic,
        })
      );
    });
  }

  joinDuoByCode(inviteCode: string, userId: string, userName: string, userLevel: CefrLevel): void {
    this.ensureSocket((socket) => {
      socket.send(
        JSON.stringify({
          type: 'duo:join',
          inviteCode,
          userId,
          userName,
          userLevel,
        })
      );
    });
  }

  sendTyping(isTyping: boolean): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'room:typing', isTyping }));
    }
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
