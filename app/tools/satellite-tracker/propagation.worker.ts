/// <reference lib="webworker" />
// app/tools/satellite-tracker/propagation.worker.ts
import { initSatelliteRecords, propagateAll, TLESatellite, SatelliteRecord } from './satelliteUtils';

const TICK_MS = 10_000; // 10 seconds

let records: SatelliteRecord[] = [];
let tickTimer: ReturnType<typeof setInterval> | null = null;

let workerSimTime: number | undefined = undefined;
let workerSimRate = 1;
let workerIntervalMs = TICK_MS;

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
      workerSimTime = event.data.simTime ?? workerSimTime;
      tick(workerSimTime);
      break;
    }
    case 'SET_RATE': {
      const { intervalMs, simTime: st, simRate: sr } = event.data;
      workerIntervalMs = intervalMs;
      workerSimRate = sr ?? 1;
      workerSimTime = st;
      if (tickTimer) clearInterval(tickTimer);
      tick(workerSimTime);
      tickTimer = setInterval(() => {
        if (workerSimTime !== undefined && workerSimRate > 0 && workerIntervalMs < 999_999_990) {
          workerSimTime += workerSimRate * workerIntervalMs;
        }
        tick(workerSimTime);
      }, workerIntervalMs);
      break;
    }
  }
};
