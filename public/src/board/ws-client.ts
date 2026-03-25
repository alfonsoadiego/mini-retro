type MessageHandler = (data: Record<string, unknown>) => void;

export class WsClient {
  private ws: WebSocket | null = null;
  private boardId: string;
  private token: string;
  private handlers = new Map<string, MessageHandler[]>();
  private reconnectDelay = 1000;
  private maxReconnectDelay = 30000;
  private shouldReconnect = true;

  onStatusChange: ((status: "connected" | "connecting" | "disconnected") => void) | null = null;

  constructor(boardId: string, token: string) {
    this.boardId = boardId;
    this.token = token;
  }

  connect() {
    this.shouldReconnect = true;
    this._connect();
  }

  private _connect() {
    this.onStatusChange?.("connecting");

    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const url = `${proto}//${window.location.host}/ws/${this.boardId}?token=${encodeURIComponent(this.token)}`;

    this.ws = new WebSocket(url);

    this.ws.onopen = () => {
      this.reconnectDelay = 1000;
      this.onStatusChange?.("connected");
    };

    this.ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data as string) as Record<string, unknown>;
        const type = msg.type as string;
        const handlers = this.handlers.get(type) || [];
        for (const h of handlers) h(msg);
      } catch {
        console.error("Failed to parse WS message");
      }
    };

    this.ws.onclose = (event) => {
      this.onStatusChange?.("disconnected");

      if (this.shouldReconnect && event.code !== 4001 && event.code !== 4004) {
        setTimeout(() => {
          this.reconnectDelay = Math.min(
            this.reconnectDelay * 2,
            this.maxReconnectDelay
          );
          this._connect();
        }, this.reconnectDelay);
      }
    };

    this.ws.onerror = () => {
      this.ws?.close();
    };
  }

  on(type: string, handler: MessageHandler) {
    const existing = this.handlers.get(type) || [];
    existing.push(handler);
    this.handlers.set(type, existing);
  }

  send(msg: Record<string, unknown>) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  disconnect() {
    this.shouldReconnect = false;
    this.ws?.close();
  }
}
