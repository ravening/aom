/**
 * Lockstep networking prototype (Phase 5 groundwork).
 *
 * The simulation is deterministic and every order is a plain ActionEntry, so
 * two peers can play the same match by exchanging *orders*, not state: each
 * peer schedules local orders a few ticks ahead, waits until the matching
 * tick's orders have arrived from every peer, applies them in the same
 * order, and steps the world. Periodic fingerprints catch any desync.
 *
 * Transports are pluggable: an in-memory pair for tests, BroadcastChannel
 * for two tabs on one machine, and WebRTC (manual signalling) for the open
 * internet. A hosted signalling server is a deployment decision, not part of
 * the protocol.
 */
import { applyAction, fingerprint, type ActionEntry } from "../sim/replay";
import type { World } from "../sim/world";

export interface LockstepTransport {
  send(data: string): void;
  onMessage: ((data: string) => void) | null;
  close(): void;
}

type WireMessage =
  | { kind: "hello"; from: number }
  | { kind: "actions"; from: number; tick: number; seq: number; entries: ActionEntry[] }
  | { kind: "checksum"; from: number; tick: number; hash: string }
  | { kind: "bye"; from: number };

interface QueuedEntry {
  origin: number;
  seq: number;
  entry: ActionEntry;
}

export interface LockstepOptions {
  /** This peer's id (the player slot it controls). */
  playerId?: number;
  /** Other peers whose action bundles must arrive before a tick can run. */
  expectedPeers?: readonly number[];
  /** Ticks between issuing an order and it landing in the simulation. */
  inputDelay?: number;
  onDesync?: (tick: number, local: string, remote: string) => void;
}

export class LockstepSession {
  private readonly world: World;
  private readonly transport: LockstepTransport;
  readonly playerId: number;
  private readonly expectedPeers: readonly number[];
  private readonly inputDelay: number;
  private readonly onDesync?: (tick: number, local: string, remote: string) => void;
  private seq = 0;
  /** Actions scheduled/applied per tick, by origin id. */
  private readonly inbox = new Map<number, QueuedEntry[]>();
  private readonly sendersSeen = new Map<number, Set<number>>();
  private readonly localChecksums = new Map<number, string>();
  private readonly remoteChecksums = new Map<number, { from: number; hash: string }[]>();
  private readonly sentBundles = new Set<number>();
  private readonly helloFrom = new Set<number>();
  desynced = false;

  constructor(world: World, transport: LockstepTransport, options: LockstepOptions = {}) {
    this.world = world;
    this.transport = transport;
    this.playerId = options.playerId ?? 0;
    this.expectedPeers = options.expectedPeers ?? [];
    this.inputDelay = Math.max(1, options.inputDelay ?? 3);
    this.onDesync = options.onDesync;
    transport.onMessage = (data) => this.receive(data);
    // Handshake, then announce the opening ticks (no order can land before the input delay).
    this.send({ kind: "hello", from: this.playerId });
    this.announceOpeningBundles();
  }

  /** Sends empty bundles for the ticks before any local order can land. */
  private announceOpeningBundles(force = false): void {
    for (let tick = this.world.currentTick + 1; tick < this.world.currentTick + this.inputDelay; tick++) {
      this.announceBundle(tick, force);
    }
  }

  /** Marks this peer's bundle for a tick as sent (empty announcement). */
  private announceBundle(tick: number, force = false): void {
    if (!force && this.sentBundles.has(tick)) return;
    this.sentBundles.add(tick);
    const seen = this.sendersSeen.get(tick) ?? new Set<number>();
    seen.add(this.playerId);
    this.sendersSeen.set(tick, seen);
    this.send({ kind: "actions", from: this.playerId, tick, seq: this.seq++, entries: [] });
  }

  /** The tick the next step() will run (world ticks are 1-based after tick()). */
  get nextTick(): number {
    return this.world.currentTick + 1;
  }

  /** Queue a local order: it lands inputDelay ticks from now on every peer. */
  submit(entry: ActionEntry): void {
    const tick = this.world.currentTick + this.inputDelay;
    const stamped: ActionEntry = { ...entry, tick };
    this.enqueue(tick, this.playerId, this.seq, stamped);
    this.send({ kind: "actions", from: this.playerId, tick, seq: this.seq, entries: [stamped] });
    this.seq++;
  }

  /**
   * True when every expected peer's bundle for the next tick has arrived.
   * Peers send an (often empty) bundle per tick, so silence is meaningful.
   */
  canStep(): boolean {
    const seen = this.sendersSeen.get(this.nextTick);
    return this.expectedPeers.every((peer) => seen?.has(peer));
  }

  /** Applies the next tick's orders in deterministic order, then steps the world. */
  step(dt: number): boolean {
    const tick = this.nextTick;
    // Announce readiness for the bundle tick at the edge of the delay window.
    this.announceBundle(tick + this.inputDelay - 1);
    if (!this.canStep()) return false;
    const due = (this.inbox.get(tick) ?? []).sort((a, b) => a.origin - b.origin || a.seq - b.seq);
    this.inbox.delete(tick);
    this.sendersSeen.delete(tick);
    for (const queued of due) applyAction(this.world, queued.entry);
    this.world.tick(dt);
    // Fingerprint every 20 ticks; a mismatch means the peers have diverged.
    if (this.world.currentTick % 20 === 0) {
      const hash = fingerprint(this.world);
      this.localChecksums.set(this.world.currentTick, hash);
      this.send({ kind: "checksum", from: this.playerId, tick: this.world.currentTick, hash });
      for (const remote of this.remoteChecksums.get(this.world.currentTick) ?? []) {
        if (remote.hash !== hash) this.flagDesync(this.world.currentTick, hash, remote.hash);
      }
    }
    return true;
  }

  close(): void {
    this.send({ kind: "bye", from: this.playerId });
    this.transport.onMessage = null;
    this.transport.close();
  }

  private enqueue(tick: number, origin: number, seq: number, entry: ActionEntry): void {
    const list = this.inbox.get(tick) ?? [];
    list.push({ origin, seq, entry });
    this.inbox.set(tick, list);
  }

  private receive(data: string): void {
    let message: WireMessage;
    try {
      message = JSON.parse(data) as WireMessage;
    } catch {
      return;
    }
    if (message.kind === "hello") {
      if (!this.helloFrom.has(message.from)) {
        this.helloFrom.add(message.from);
        this.send({ kind: "hello", from: this.playerId });
        this.announceOpeningBundles(true);
      }
    } else if (message.kind === "actions") {
      const seen = this.sendersSeen.get(message.tick) ?? new Set<number>();
      seen.add(message.from);
      this.sendersSeen.set(message.tick, seen);
      for (const entry of message.entries) this.enqueue(message.tick, message.from, message.seq, entry);
    } else if (message.kind === "checksum") {
      const list = this.remoteChecksums.get(message.tick) ?? [];
      list.push({ from: message.from, hash: message.hash });
      this.remoteChecksums.set(message.tick, list);
      const local = this.localChecksums.get(message.tick);
      if (local !== undefined && local !== message.hash) this.flagDesync(message.tick, local, message.hash);
    }
  }

  private flagDesync(tick: number, local: string, remote: string): void {
    if (this.desynced) return;
    this.desynced = true;
    this.onDesync?.(tick, local, remote);
  }

  private send(message: WireMessage): void {
    this.transport.send(JSON.stringify(message));
  }
}

/** Two transports wired straight to each other (tests, hot-seat prototypes). */
export function networkPair(): [LockstepTransport, LockstepTransport] {
  let aHandler: ((data: string) => void) | null = null;
  let bHandler: ((data: string) => void) | null = null;
  const a: LockstepTransport = {
    onMessage: null,
    send: (data) => bHandler?.(data),
    close: () => {},
  };
  const b: LockstepTransport = {
    onMessage: null,
    send: (data) => aHandler?.(data),
    close: () => {},
  };
  Object.defineProperty(a, "onMessage", {
    get: () => aHandler,
    set: (fn) => {
      aHandler = fn;
    },
  });
  Object.defineProperty(b, "onMessage", {
    get: () => bHandler,
    set: (fn) => {
      bHandler = fn;
    },
  });
  return [a, b];
}

/** Same-machine play between two browser tabs (or windows). */
export function broadcastChannelTransport(channelName = "pantheon-clash-lockstep"): LockstepTransport {
  if (typeof BroadcastChannel === "undefined") throw new Error("BroadcastChannel is not available in this browser.");
  const channel = new BroadcastChannel(channelName);
  const transport: LockstepTransport = {
    onMessage: null,
    send: (data) => channel.postMessage(data),
    close: () => channel.close(),
  };
  channel.onmessage = (event) => {
    if (typeof event.data === "string") transport.onMessage?.(event.data);
  };
  return transport;
}
