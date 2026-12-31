// 화면이 멈추지 않도록 계산을 따로 돌린다.
import { runJob, type Job } from './engine.ts';

self.onmessage = (e: MessageEvent<{ id: number; job: Job }>) => {
  const { id, job } = e.data;
  try {
    self.postMessage({ id, result: runJob(job) });
  } catch (error) {
    self.postMessage({ id, error: String(error) });
  }
};
