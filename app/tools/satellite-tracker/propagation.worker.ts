/// <reference lib="webworker" />
// app/tools/satellite-tracker/propagation.worker.ts
import { initSatelliteRecords, propagateAll, TLESatellite, SatelliteRecord } from './satelliteUtils';

const TICK_MS = 10_000; // 10 seconds

let records: SatelliteRecord[] = [];
let tickTimer: ReturnType<typeof setInterval> | null = null;

function tick(simTime?: number) {
  if (records.length === 0) return;
  const date = simTime ? new Date(simTime) : new Date();
  const positions = propagateAll(records, date);
  const ids = new Int32Array(records.map(r => r.id));
  self.postMessage({ type: 'POSITIONS', positions, ids }, [positions.buffer, ids.buffer]);
}

self.onmessage = (event: MessageEvent) => {
  const { type, satellites, data } = event.data;

  switch (type) {
    case 'INIT': {
      records = initSatelliteRecords(satellites as TLESatellite[]);
      self.postMessage({ type: 'READY', count: records.length });
      tick();
      if (tickTimer) clearInterval(tickTimer);
      tickTimer = setInterval(tick, TICK_MS);
      break;
    }
    case 'STOP': {
      if (tickTimer) clearInterval(tickTimer);
      tickTimer = null;
      records = [];
      break;
    }
    case 'TICK': {
      tick(event.data.simTime);
      break;
    }
    case 'SET_RATE': {
      if (tickTimer) clearInterval(tickTimer);
      tick(event.data.simTime);
      tickTimer = setInterval(() => tick(), event.data.intervalMs);
      break;
    }
  }
};
