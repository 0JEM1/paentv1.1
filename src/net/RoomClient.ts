export const DEFAULT_ROOM_WS_URL = 'wss://paent-room-server-git-349945323413.europe-west1.run.app';

export interface RoomMessage {
  type: 'create_room' | 'join_room' | 'room_state' | 'turn_action' | 'error';
  code: string;
  playerName: string;
  preset?: string;
  payload?: unknown;
}

export class RoomClient {
  private socket: WebSocket | null = null;
  private url = DEFAULT_ROOM_WS_URL;
  private onMessage?: (msg: RoomMessage) => void;
  private shouldReconnect = false;
  private reconnectTimer: number | null = null;
  private lastJoinMsg: RoomMessage | null = null;
  private pendingQueue: RoomMessage[] = [];

  public connect(onMessage: (msg: RoomMessage) => void, url = DEFAULT_ROOM_WS_URL): void {
    this.url = url;
    this.onMessage = onMessage;
    this.shouldReconnect = true;
    this.openSocket();
  }

  private openSocket(): void {
    if (!this.url) return;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    const ws = new WebSocket(this.url);
    this.socket = ws;

    ws.onopen = () => {
      if (this.lastJoinMsg && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(this.lastJoinMsg));
      }
      while (this.pendingQueue.length > 0 && ws.readyState === WebSocket.OPEN) {
        const queued = this.pendingQueue.shift()!;
        ws.send(JSON.stringify(queued));
      }
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(String(event.data)) as RoomMessage;
        this.onMessage?.(data);
      } catch {
        // Ignore non-JSON frames
      }
    };

    ws.onclose = () => {
      this.socket = null;
      if (this.shouldReconnect) {
        this.reconnectTimer = window.setTimeout(() => this.openSocket(), 2000);
      }
    };

    ws.onerror = () => {
      ws.close();
    };
  }

  public send(msg: RoomMessage): void {
    if (msg.type === 'create_room' || msg.type === 'join_room') {
      this.lastJoinMsg = msg;
    }
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(msg));
    } else if (this.pendingQueue.length < 50) {
      this.pendingQueue.push(msg);
    }
  }

  public disconnect(): void {
    this.shouldReconnect = false;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.socket?.close();
    this.socket = null;
  }
}
